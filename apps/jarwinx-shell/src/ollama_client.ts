// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * OllamaClient — thin HTTP client for the Ollama REST API.
 *
 * Only the subset needed by jarwinx-shell is implemented here.
 * Ollama MUST be running locally (no remote calls); enforced by
 * WINX_TELEMETRY=OFF and the firewall deny-all egress policy.
 */

export interface OllamaOptions {
  /** Base URL of the local Ollama server. Default: http://127.0.0.1:11434 */
  baseUrl: string;
  /** Model identifier. Default: jarwinx:7b */
  model: string;
}

export interface OllamaMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface OllamaChatResponse {
  model: string;
  message: OllamaMessage;
  done: boolean;
}

export interface OllamaRetryPolicy {
  /** Max attempts before giving up. Default: 5 */
  maxAttempts: number;
  /** Initial delay in ms (doubled each attempt). Default: 200 */
  initialDelayMs: number;
  /** Maximum delay cap in ms. Default: 5000 */
  maxDelayMs: number;
}

const DEFAULT_RETRY: OllamaRetryPolicy = {
  maxAttempts: 5,
  initialDelayMs: 200,
  maxDelayMs: 5000,
};

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export class OllamaClient {
  private readonly baseUrl: string;
  private readonly model: string;
  private readonly retry: OllamaRetryPolicy;

  constructor(opts: OllamaOptions, retry: Partial<OllamaRetryPolicy> = {}) {
    // Validate that the URL is loopback — no remote LLM calls allowed.
    const parsed = new URL(opts.baseUrl);
    if (
      parsed.hostname !== "127.0.0.1" &&
      parsed.hostname !== "localhost" &&
      parsed.hostname !== "::1"
    ) {
      throw new Error(
        `OllamaClient: remote URLs are not permitted (got ${parsed.hostname}). ` +
        "LLM inference must be 100% local per WinX privacy policy."
      );
    }
    this.baseUrl = opts.baseUrl.replace(/\/$/, "");
    this.model = opts.model;
    this.retry = { ...DEFAULT_RETRY, ...retry };
  }

  /**
   * Wait until Ollama is reachable, retrying with exponential back-off.
   * Returns `true` once healthy; throws after all attempts are exhausted.
   */
  async waitUntilReady(): Promise<void> {
    let delay = this.retry.initialDelayMs;
    for (let attempt = 1; attempt <= this.retry.maxAttempts; attempt++) {
      if (await this.healthCheck()) return;
      if (attempt === this.retry.maxAttempts) {
        throw new Error(
          `OllamaClient: Ollama not reachable after ${this.retry.maxAttempts} attempts`
        );
      }
      await sleep(Math.min(delay, this.retry.maxDelayMs));
      delay *= 2;
    }
  }

  /**
   * Execute `fn`, retrying on network/5xx errors with exponential back-off.
   */
  private async withRetry<T>(fn: () => Promise<T>): Promise<T> {
    let delay = this.retry.initialDelayMs;
    let lastErr: unknown;
    for (let attempt = 1; attempt <= this.retry.maxAttempts; attempt++) {
      try {
        return await fn();
      } catch (err) {
        lastErr = err;
        if (attempt < this.retry.maxAttempts) {
          await sleep(Math.min(delay, this.retry.maxDelayMs));
          delay *= 2;
        }
      }
    }
    throw lastErr;
  }

  /** Send a chat completion request and return the full response. Retries on failure. */
  async chat(messages: OllamaMessage[]): Promise<OllamaChatResponse> {
    return this.withRetry(async () => {
      const resp = await fetch(`${this.baseUrl}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: this.model, messages, stream: false }),
      });
      if (!resp.ok) {
        throw new Error(`Ollama chat error: ${resp.status} ${resp.statusText}`);
      }
      return resp.json() as Promise<OllamaChatResponse>;
    });
  }

  /** Verify Ollama is running.  Returns false on network error or non-2xx. */
  async healthCheck(): Promise<boolean> {
    try {
      const resp = await fetch(`${this.baseUrl}/api/tags`);
      return resp.ok;
    } catch {
      return false;
    }
  }

  /**
   * Stream a chat completion. Yields incremental message deltas as they are
   * produced by the model. The final yielded value has `done === true`.
   * Caller can early-return from the async iterator to abort.
   *
   * Resilience (§6.1): failures BEFORE the first chunk (e.g. Ollama is
   * restarting) are retried with the client's back-off policy. Once output
   * has started, errors propagate — re-running mid-stream would duplicate
   * tokens already delivered to the caller.
   */
  async *chatStream(messages: OllamaMessage[]): AsyncGenerator<OllamaChatResponse> {
    let delay = this.retry.initialDelayMs;
    for (let attempt = 1; attempt <= this.retry.maxAttempts; attempt++) {
      let yieldedAny = false;
      try {
        for await (const chunk of this._chatStreamOnce(messages)) {
          yieldedAny = true;
          yield chunk;
          if (chunk.done) return;
        }
        return;
      } catch (err) {
        // Mid-stream failure or final attempt: propagate.
        if (yieldedAny || attempt === this.retry.maxAttempts) throw err;
        await sleep(Math.min(delay, this.retry.maxDelayMs));
        delay *= 2;
      }
    }
  }

  private async *_chatStreamOnce(messages: OllamaMessage[]): AsyncGenerator<OllamaChatResponse> {
    const resp = await fetch(`${this.baseUrl}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: this.model, messages, stream: true }),
    });
    if (!resp.ok || !resp.body) {
      throw new Error(`Ollama chat error: ${resp.status} ${resp.statusText}`);
    }

    const reader = resp.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buf = "";
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        // Ollama emits one JSON object per line in stream mode.
        let nl: number;
        while ((nl = buf.indexOf("\n")) !== -1) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const chunk = JSON.parse(line) as OllamaChatResponse;
          yield chunk;
          if (chunk.done) return;
        }
      }
    } finally {
      await reader.cancel().catch(() => undefined);
    }
  }

  /**
   * Ensure the configured model is available locally. If the model is not
   * present, pulls it via `/api/pull` (which streams progress). Throws on
   * network failure or unrecognised model.
   *
   * No-ops if Ollama is unreachable to avoid blocking jarwinx-shell startup;
   * callers that need a hard guarantee should pair this with healthCheck().
   */
  async ensureModelAvailable(): Promise<boolean> {
    if (!(await this.healthCheck())) return false;

    const tagsResp = await fetch(`${this.baseUrl}/api/tags`);
    if (!tagsResp.ok) return false;
    const tags = (await tagsResp.json()) as { models?: { name: string }[] };
    const present = tags.models?.some((m) => m.name === this.model || m.name.startsWith(`${this.model}:`));
    if (present) return true;

    const pullResp = await fetch(`${this.baseUrl}/api/pull`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: this.model, stream: false }),
    });
    if (!pullResp.ok) {
      throw new Error(`Ollama pull error for '${this.model}': ${pullResp.status}`);
    }
    return true;
  }
}
