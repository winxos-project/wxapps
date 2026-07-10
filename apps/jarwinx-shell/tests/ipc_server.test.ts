// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { afterEach, describe, expect, test } from "bun:test";
import * as net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  JarWinXIpcServer,
  type LlmStreamer,
  type VoiceLike,
} from "../src/ipc_server.ts";
import type { OllamaMessage } from "../src/ollama_client.ts";

// ---------------------------------------------------------------------------
// Test doubles
// ---------------------------------------------------------------------------

/** Streams a fixed token list; records the message arrays it was called with. */
class MockLlm implements LlmStreamer {
  readonly received: OllamaMessage[][] = [];
  constructor(private readonly tokens: string[]) {}
  async *chatStream(messages: OllamaMessage[]) {
    this.received.push(messages);
    for (const t of this.tokens) yield { message: { content: t }, done: false };
    yield { message: { content: "" }, done: true };
  }
}

class MockVoice implements VoiceLike {
  readonly spoken: string[] = [];
  async recordUtterance(durationMs?: number) {
    return { text: "hola jarwinx", confidence: 0.92, latencyMs: durationMs ? 7 : 5 };
  }
  async speak(text: string) {
    this.spoken.push(text);
  }
}

// ---------------------------------------------------------------------------
// Minimal JSON-RPC test client (newline-delimited, collects llm.delta)
// ---------------------------------------------------------------------------

interface CallResult {
  result?: unknown;
  error?: { code: number; message: string };
  deltas: string[];
}

class RpcTestClient {
  private sock!: net.Socket;
  private buf = "";
  private nextId = 1;
  private readonly pending = new Map<
    number,
    { resolve: (r: CallResult) => void; deltas: string[] }
  >();

  async connect(path: string): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.sock = net.createConnection({ path }, resolve);
      this.sock.setEncoding("utf-8");
      this.sock.on("error", reject);
      this.sock.on("data", (c: string) => this._onData(c));
    });
  }

  call(method: string, params: Record<string, unknown> = {}): Promise<CallResult> {
    const id = this.nextId++;
    return new Promise<CallResult>((resolve) => {
      this.pending.set(id, { resolve, deltas: [] });
      this.sock.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    });
  }

  /** Send a raw line (for malformed-input tests) and resolve on the next frame. */
  raw(line: string): Promise<CallResult> {
    return new Promise<CallResult>((resolve) => {
      // id 0 is never used by call(); park the resolver there.
      this.pending.set(0, { resolve, deltas: [] });
      this.sock.write(`${line}\n`);
    });
  }

  private _onData(chunk: string): void {
    this.buf += chunk;
    let nl: number;
    while ((nl = this.buf.indexOf("\n")) !== -1) {
      const line = this.buf.slice(0, nl);
      this.buf = this.buf.slice(nl + 1);
      if (!line.trim()) continue;
      const msg = JSON.parse(line) as {
        id?: number | null;
        method?: string;
        params?: { id?: number; delta?: string };
        result?: unknown;
        error?: { code: number; message: string };
      };
      if (msg.method === "llm.delta") {
        const owner = this.pending.get(msg.params?.id ?? -1);
        if (owner && msg.params?.delta) owner.deltas.push(msg.params.delta);
        continue;
      }
      const id = msg.id ?? 0;
      const p = this.pending.get(id);
      if (!p) continue;
      this.pending.delete(id);
      p.resolve({ result: msg.result, error: msg.error, deltas: p.deltas });
    }
  }

  close(): void {
    this.sock.destroy();
  }
}

// ---------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------

function sockPath(): string {
  const rand = `${process.pid}-${Math.random().toString(36).slice(2)}`;
  return process.platform === "win32"
    ? `\\\\.\\pipe\\jarwinx-ipc-${rand}`
    : join(tmpdir(), `jarwinx-ipc-${rand}.sock`);
}

let server: JarWinXIpcServer;
let client: RpcTestClient;
let path: string;
let llm: MockLlm;
let voice: MockVoice;

async function startServer(opts: { withVoice?: boolean; tokens?: string[] } = {}): Promise<void> {
  path = sockPath();
  llm = new MockLlm(opts.tokens ?? ["Hola", ", ", "mundo"]);
  voice = new MockVoice();
  server = new JarWinXIpcServer({
    socketPath: path,
    llm,
    voice: opts.withVoice === false ? null : voice,
    systemPrompt: "SYS",
  });
  await server.listen();
  client = new RpcTestClient();
  await client.connect(path);
}

afterEach(async () => {
  client?.close();
  await server?.close();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe("JarWinXIpcServer", () => {
  test("session.create / session.close manage session lifecycle", async () => {
    await startServer();
    const created = await client.call("session.create", {});
    const sessionId = (created.result as { sessionId: string }).sessionId;
    expect(typeof sessionId).toBe("string");
    expect(server.sessionCount).toBe(1);

    const closed = await client.call("session.close", { sessionId });
    expect((closed.result as { closed: boolean }).closed).toBe(true);
    expect(server.sessionCount).toBe(0);

    // Closing an unknown session reports closed=false, not an error.
    const again = await client.call("session.close", { sessionId });
    expect((again.result as { closed: boolean }).closed).toBe(false);
  });

  test("modes.list + session.create con mode (multi-modo, ADR-0075)", async () => {
    await startServer();
    const list = await client.call("modes.list", {});
    const modes = (list.result as { modes: Array<{ id: string }> }).modes;
    expect(modes.map((m) => m.id)).toContain("coder");
    // Crear una sesión en un modo concreto resuelve su system prompt sin error.
    const created = await client.call("session.create", { mode: "debugger" });
    expect(typeof (created.result as { sessionId: string }).sessionId).toBe("string");
    expect(server.sessionCount).toBe(1);
  });

  test("llm.stream (stateless) emits deltas and returns full content", async () => {
    await startServer({ tokens: ["foo", "bar", "baz"] });
    const r = await client.call("llm.stream", {
      messages: [{ role: "user", content: "hi" }],
    });
    expect(r.deltas).toEqual(["foo", "bar", "baz"]);
    expect((r.result as { content: string; done: boolean })).toEqual({
      content: "foobarbaz",
      done: true,
    });
  });

  test("llm.stream (session) persists turns into history", async () => {
    await startServer({ tokens: ["A"] });
    const sessionId = (
      (await client.call("session.create", {})).result as { sessionId: string }
    ).sessionId;

    await client.call("llm.stream", { sessionId, prompt: "first" });
    await client.call("llm.stream", { sessionId, prompt: "second" });

    // Second turn must carry the system prompt + first turn + first reply.
    const secondTurnMessages = llm.received[1]!;
    expect(secondTurnMessages.map((m) => `${m.role}:${m.content}`)).toEqual([
      "system:SYS",
      "user:first",
      "assistant:A",
      "user:second",
    ]);
  });

  test("stt.transcribe returns the STT result", async () => {
    await startServer();
    const r = await client.call("stt.transcribe", { durationMs: 3000 });
    expect(r.result).toEqual({ text: "hola jarwinx", confidence: 0.92, latencyMs: 7 });
  });

  test("tts.speak forwards text to the voice bridge", async () => {
    await startServer();
    const r = await client.call("tts.speak", { text: "buenas" });
    expect((r.result as { ok: boolean }).ok).toBe(true);
    expect(voice.spoken).toEqual(["buenas"]);
  });

  test("voice methods error cleanly when no voice bridge is attached", async () => {
    await startServer({ withVoice: false });
    const r = await client.call("stt.transcribe", {});
    expect(r.error?.code).toBe(-32001);
    expect(r.error?.message).toContain("Voice bridge not available");
  });

  test("unknown method returns method-not-found", async () => {
    await startServer();
    const r = await client.call("does.not.exist", {});
    expect(r.error?.code).toBe(-32601);
  });

  test("llm.stream without messages or session is an invalid-params error", async () => {
    await startServer();
    const r = await client.call("llm.stream", {});
    expect(r.error?.code).toBe(-32602);
  });

  test("malformed JSON yields a parse error", async () => {
    await startServer();
    const r = await client.raw("{ this is not json");
    expect(r.error?.code).toBe(-32700);
  });
});
