// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * VoiceBridge — IPC client for winx-speech (/run/winx/speech.sock).
 *
 * Used by the conversation loop when JARWINX_VOICE=1.  Handles:
 *  - Wake-word detection ("JarWinX")
 *  - STT: record utterance → transcribed text
 *  - TTS: text → audio playback
 *
 * Protocol: newline-delimited JSON over a Unix socket (same conventions as
 * the AKI client).  Message types defined in apps/winx-speech/tools/.
 */

import * as net from "node:net";

export interface VoiceBridgeOptions {
  socketPath: string;
  /**
   * Reconnect automatically if winx-speechd restarts (§6.1).
   * In-flight requests are rejected (the daemon lost them anyway);
   * subsequent requests transparently re-dial the socket. Default: true.
   */
  autoReconnect?: boolean;
  /** Max reconnect attempts per request. Default: 5. */
  maxReconnectAttempts?: number;
  /** Initial reconnect delay in ms (doubled each attempt, cap 5000). Default: 200. */
  reconnectDelayMs?: number;
}

export interface SttResult {
  text: string;
  confidence: number;
  /** Actual STT processing time in milliseconds. */
  latencyMs: number;
}

/** Emitted when STT latency exceeds the warning threshold. */
export interface SttLatencyWarning {
  latencyMs: number;
  threshold: number;
  text: string;
}

/** Default STT latency threshold: 2000 ms (§6.1). */
const STT_LATENCY_THRESHOLD_MS = 2000;

export class VoiceBridge {
  private readonly socketPath: string;
  private readonly autoReconnect: boolean;
  private readonly maxReconnectAttempts: number;
  private readonly reconnectDelayMs: number;
  private socket: net.Socket | null = null;
  private nextId = 1;
  private pending = new Map<
    number,
    { resolve: (v: unknown) => void; reject: (e: Error) => void }
  >();
  private buf = "";
  /** Set by disconnect() so an intentional close does not trigger re-dial. */
  private closedByUser = false;

  /** Called when STT latency exceeds STT_LATENCY_THRESHOLD_MS. Override to handle. */
  onSttLatencyWarning?: (w: SttLatencyWarning) => void;

  constructor(opts: VoiceBridgeOptions) {
    this.socketPath = opts.socketPath;
    this.autoReconnect = opts.autoReconnect ?? true;
    this.maxReconnectAttempts = opts.maxReconnectAttempts ?? 5;
    this.reconnectDelayMs = opts.reconnectDelayMs ?? 200;
  }

  async connect(): Promise<void> {
    this.closedByUser = false;
    return new Promise((resolve, reject) => {
      const sock = net.createConnection({ path: this.socketPath }, () => {
        this.socket = sock;
        resolve();
      });
      sock.setEncoding("utf-8");
      sock.on("data", (chunk: string) => this._onData(chunk));
      sock.on("error", (err) => {
        if (!this.socket) reject(err);
      });
      // Daemon restart / crash: drop the socket and fail in-flight requests.
      // The next _request() re-dials transparently when autoReconnect is on.
      sock.on("close", () => {
        if (this.socket !== sock) return;
        this.socket = null;
        this.buf = "";
        const lost = new Error(
          "VoiceBridge: connection to winx-speechd lost (daemon restarted?)"
        );
        for (const [, p] of this.pending) p.reject(lost);
        this.pending.clear();
      });
    });
  }

  /** Re-dial the daemon socket with exponential back-off (§6.1). */
  private async _reconnect(): Promise<void> {
    let delay = this.reconnectDelayMs;
    let lastErr: unknown;
    for (let attempt = 1; attempt <= this.maxReconnectAttempts; attempt++) {
      try {
        await this.connect();
        return;
      } catch (err) {
        lastErr = err;
        if (attempt < this.maxReconnectAttempts) {
          await new Promise((r) => setTimeout(r, Math.min(delay, 5000)));
          delay *= 2;
        }
      }
    }
    throw new Error(
      `VoiceBridge: winx-speechd unreachable after ${this.maxReconnectAttempts} attempts: ${String(lastErr)}`
    );
  }

  /**
   * Block until the wake-word is detected by winx-speech.
   * winx-speechd uses whisper.cpp on 2 s audio chunks and matches the
   * keyword case-insensitively (see daemon/src/main.cpp handler).
   */
  async waitForWakeWord(keyword: string = "JarWinX"): Promise<void> {
    await this._request("speech.wakeword", { keyword });
  }

  /**
   * Record a single utterance and return the STT transcript.
   * Measures actual STT latency; fires `onSttLatencyWarning` if > 2 s.
   * @param durationMs  Maximum recording window in milliseconds (default 5000).
   */
  async recordUtterance(durationMs: number = 5000): Promise<SttResult> {
    const t0 = Date.now();
    const raw = await this._request("speech.stt", { duration_ms: durationMs });
    const latencyMs = Date.now() - t0;

    const result = { ...(raw as Omit<SttResult, "latencyMs">), latencyMs };

    if (latencyMs > STT_LATENCY_THRESHOLD_MS) {
      const warning: SttLatencyWarning = {
        latencyMs,
        threshold: STT_LATENCY_THRESHOLD_MS,
        text: result.text,
      };
      this.onSttLatencyWarning?.(warning);
      // Always log to stderr so it surfaces in journald / winx-speechd logs.
      process.stderr.write(
        `[voice_bridge] STT latency ${latencyMs} ms exceeds ${STT_LATENCY_THRESHOLD_MS} ms threshold\n`
      );
    }

    return result;
  }

  /** Synthesise text to audio via piper TTS and play it back via PipeWire. */
  async speak(text: string): Promise<void> {
    await this._request("speech.tts", { text });
  }

  /**
   * Send a JSON-RPC 2.0 request to winx-speechd and await the result.
   * Requests that block for a long time (e.g. speech.wakeword) will hold
   * the Promise until the daemon responds.
   */
  private async _request(
    method: string,
    params: Record<string, unknown>
  ): Promise<unknown> {
    if (!this.socket) {
      if (!this.autoReconnect || this.closedByUser) {
        throw new Error("VoiceBridge: not connected");
      }
      await this._reconnect();
    }
    const id = this.nextId++;
    const msg = JSON.stringify({ jsonrpc: "2.0", id, method, params });
    return new Promise<unknown>((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket!.write(msg + "\n");
    });
  }

  private _onData(chunk: string): void {
    this.buf += chunk;
    let nl: number;
    while ((nl = this.buf.indexOf("\n")) !== -1) {
      const line = this.buf.slice(0, nl);
      this.buf = this.buf.slice(nl + 1);
      try {
        const msg = JSON.parse(line) as {
          id: number;
          result?: unknown;
          error?: { message: string };
        };
        const p = this.pending.get(msg.id);
        if (!p) continue;
        this.pending.delete(msg.id);
        if (msg.error) {
          p.reject(new Error(msg.error.message));
        } else {
          p.resolve(msg.result);
        }
      } catch {
        // Malformed — skip
      }
    }
  }

  disconnect(): void {
    this.closedByUser = true;
    const sock = this.socket;
    this.socket = null; // before destroy() so the close handler no-ops
    sock?.destroy();
  }
}
