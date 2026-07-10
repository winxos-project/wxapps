// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import type { AkiBridge, AkiResult } from "@winx/aki";
import { LlmClientError, type LlmClient, type LlmCompletionOptions } from "./LlmClient";

/**
 * Cliente LLM que delega en **jarwinx-shell** (backend orquestador Tier 3,
 * ADR-0057) a través del puente AKI `ipc.connect`.
 *
 * Arquitectura (ADR-0057):
 *   intelligence.wxapp (cliente UI)
 *        │  aki.invoke("ipc.connect", { socket:"jarwinx", method, params })
 *        ▼
 *   AKI broker (L1, allowlist de sockets)
 *        │  /run/winx/jarwinx.sock  (JSON-RPC 2.0)
 *        ▼
 *   jarwinx-shell  →  session.create / llm.stream / stt.transcribe / tts.speak
 *
 * El `ipc.connect` es request/response: devuelve el `result` final del método
 * del shell. El streaming incremental (`llm.delta`) vive en el socket del
 * shell y no se propaga por este puente; `stream()` emite el contenido final
 * como un único chunk. Si el shell no está activo (o el proxy AKI aún no está
 * implementado), las llamadas fallan y la factory cae a Mock/HTTP — preservando
 * el "modo autónomo" de intelligence.
 */
export class JarWinXShellClient implements LlmClient {
  readonly modelId: string;

  /** Alias de socket permitido por el allowlist del AKI (ADR-0057). */
  private static readonly SOCKET = "jarwinx";

  constructor(
    private readonly aki: AkiBridge,
    modelId?: string
  ) {
    this.modelId = modelId ?? "jarwinx-shell";
  }

  async complete(options: LlmCompletionOptions): Promise<string> {
    const res = await this.bridge("llm.stream", {
      messages: options.messages,
      temperature: options.temperature ?? 0.3,
      max_tokens: options.maxTokens ?? 1024,
    });
    const content = res["content"];
    if (typeof content !== "string" || content.length === 0) {
      throw new LlmClientError("jarwinx-shell devolvió una respuesta vacía.");
    }
    return content;
  }

  async *stream(options: LlmCompletionOptions): AsyncIterable<string> {
    // Puente request/response: no expone los deltas del shell. Emitimos el
    // contenido final como un único chunk (streaming incremental → AKI v2).
    yield await this.complete(options);
  }

  /**
   * Health-check: crea y cierra una sesión efímera en el shell. Devuelve
   * `{ ok:false, reason }` si el shell/puente no responde, para que la factory
   * pueda caer a Mock sin propagar la excepción.
   */
  async healthCheck(): Promise<{ ok: boolean; reason?: string }> {
    try {
      const res = await this.bridge("session.create", {});
      const sessionId = res["sessionId"];
      if (typeof sessionId !== "string") {
        return { ok: false, reason: "session.create no devolvió sessionId" };
      }
      // Cierre best-effort: no invalida el health-check si falla.
      await this.bridge("session.close", { sessionId }).catch(() => undefined);
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: (err as Error).message };
    }
  }

  /**
   * Lista los MODOS DE TRABAJO de JarWinX (architect/coder/debugger/reviewer/
   * chat, ADR-0075) que expone el shell vía `modes.list`. Devuelve `[]` si el
   * shell no responde o no soporta multi-modo (degradación limpia).
   */
  async listModes(): Promise<Array<{ id: string; label: string; description: string }>> {
    try {
      const res = await this.bridge("modes.list", {});
      const modes = res["modes"];
      return Array.isArray(modes)
        ? (modes as Array<{ id: string; label: string; description: string }>)
        : [];
    } catch {
      return [];
    }
  }

  /**
   * Consulta la base de conocimiento AIML del shell (M1/AIML).
   *
   * Llama a `aiml.match` en jarwinx-shell vía `ipc.connect`. Si el shell
   * responde con `matched=true` y `score >= threshold`, el caller puede
   * cortocircuitar el flujo LLM y emitir la respuesta directamente.
   *
   * Devuelve `null` si el shell no tiene AIML activo o la consulta falla
   * (degradación silenciosa — el flujo LLM continúa normalmente).
   */
  async aimlMatch(
    text: string,
    threshold = 0.6
  ): Promise<{ text: string; intents: unknown[]; score: number } | null> {
    try {
      const res = await this.bridge("aiml.match", { text });
      const matched = res["matched"];
      const score = typeof res["score"] === "number" ? res["score"] : 0;
      if (matched === true && score >= threshold) {
        return {
          text: String(res["text"] ?? ""),
          intents: Array.isArray(res["intents"]) ? res["intents"] : [],
          score,
        };
      }
      return null;
    } catch {
      // El shell puede no tener AIML activo; no propagar el error.
      return null;
    }
  }

  /**
   * Invoca un método del shell a través de `ipc.connect`. Normaliza los dos
   * modos de fallo: excepción del AKI (tool no permitida / sin conexión) y
   * respuesta `{ error }` del propio tool (socket no permitido / ENOSYS).
   */
  private async bridge(method: string, params: Record<string, unknown>): Promise<AkiResult> {
    let res: AkiResult;
    try {
      res = await this.aki.invoke("ipc.connect", {
        socket: JarWinXShellClient.SOCKET,
        method,
        params,
      });
    } catch (err) {
      throw new LlmClientError(
        `No se pudo contactar jarwinx-shell vía AKI ipc.connect (${method}).`,
        err
      );
    }
    if (typeof res["error"] === "string") {
      throw new LlmClientError(`jarwinx-shell ipc.connect (${method}): ${res["error"]}`);
    }
    return res;
  }
}
