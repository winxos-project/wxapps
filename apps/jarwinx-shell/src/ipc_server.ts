// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * JarWinXIpcServer — JSON-RPC 2.0 server on /run/winx/jarwinx.sock (ADR-0057).
 *
 * jarwinx-shell is the *backend orchestrator* of the JarWinX system: it owns
 * the STT → LLM → TTS lifecycle and exposes it to UI clients (notably
 * `intelligence.wxapp`) over a Unix-domain socket. Clients connect via the AKI
 * tool `ipc.connect`; the wire format is the same newline-delimited JSON-RPC
 * 2.0 dialect already used by AkiClient and VoiceBridge.
 *
 * Methods:
 *   session.create   { systemPrompt? }            -> { sessionId }
 *   session.close    { sessionId }                -> { closed }
 *   llm.stream       { sessionId?, messages?,     -> streams `llm.delta`
 *                      prompt? }                      notifications, then
 *                                                     result { content, done }
 *   stt.transcribe   { durationMs? }              -> { text, confidence, latencyMs }
 *   tts.speak        { text }                     -> { ok }
 *
 * Streaming is expressed as JSON-RPC *notifications* (`llm.delta`) carrying the
 * originating request id, followed by the final response. The latency target
 * for a local loopback round-trip is < 1 ms (ADR-0057).
 *
 * Dependencies (LLM streamer, optional voice bridge) are injected so the server
 * is unit-testable without a running Ollama or winx-speechd.
 */

import * as net from "node:net";
import { existsSync, unlinkSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { listModes, modeSystemPrompt } from "./modes.ts";
import { setPresence, isPaused, setPendingApprovals } from "./presence.ts";
import type { OllamaMessage } from "./ollama_client.ts";

/** Minimal LLM contract the server needs — satisfied by OllamaClient. */
export interface LlmStreamer {
  chatStream(
    messages: OllamaMessage[]
  ): AsyncGenerator<{ message: { content: string }; done: boolean }>;
}

/** STT/TTS contract — satisfied by VoiceBridge (optional). */
export interface VoiceLike {
  recordUtterance(
    durationMs?: number
  ): Promise<{ text: string; confidence: number; latencyMs: number }>;
  speak(text: string): Promise<void>;
}

/**
 * AIML layer contract (jarwinx-aiml) — optional deterministic pre-LLM route.
 * Structural match of `AimlLayer` (aiml_layer.ts); the tool handler answers
 * `jarwinx.aiml_match` queries dispatched through this IPC surface
 * (Tier-3 dynamic tool dispatch via jarwinx-shell — ROADMAP §6.4b).
 */
export interface AimlLike {
  tryRoute(userText: string): Promise<string | null>;
  aimlTool: {
    /** Nombre MCP de la tool (default: "jarwinx.aiml_match"). */
    name?: string;
    description?: string;
    inputSchema?: Record<string, unknown>;
    handler(args: Record<string, unknown>): Promise<unknown>;
  };
  /** Targeting (opcional): frases sin cubrir por AIML, candidatas a categoría. */
  targetingCandidates?(opts?: { limit?: number; minCount?: number }): Array<{
    norm: string; count: number; samples: string[]; lastTs: number;
  }>;
  targetingClear?(): void;
  /** Aprendizaje en caliente (opcional): añade una categoría AIML. */
  learn?(pattern: string, template: string): { ok: boolean; error?: string };
}

/**
 * Memoria conversacional local (memory.ts) — opcional. Subconjunto estructural
 * de `ConversationMemory`: persiste y recupera lo conversado y el perfil de la
 * persona, accesible por el resto de herramientas vía la superficie IPC.
 */
export interface MemoryRecallHit {
  turn: { ts: number; speaker: string; role: string; text: string };
  score: number;
}
export interface MemoryLike {
  setSpeaker(name: string): void;
  appendTurn(
    role: "user" | "assistant",
    text: string,
    opts?: { speaker?: string; channel?: "text" | "voice" },
  ): unknown;
  recall(query: string, opts?: { limit?: number; speaker?: string }): MemoryRecallHit[];
  recent(n?: number, speaker?: string): Array<{ ts: number; speaker: string; role: string; text: string }>;
  remember(speaker: string, key: string, value: string): unknown;
  profile(speaker?: string): Record<string, string>;
  buildContext(query: string, opts?: { limit?: number; speaker?: string }): string;
  buildContextSemantic(query: string, opts?: { limit?: number; speaker?: string }): Promise<string>;
  semantic: boolean;
  forget(): void;
}

/** Conocimiento del sistema (knowledge.ts): RAG del WINXOS SDK + docs (ADR-0092). */
export interface KnowledgeHitLike {
  chunk: { path: string; title: string; text: string; source: string };
  score: number;
}
export interface KnowledgeLike {
  recall(query: string, opts?: { limit?: number; source?: string }): KnowledgeHitLike[];
  recallSemantic?(query: string, opts?: { limit?: number; source?: string }): Promise<KnowledgeHitLike[]>;
  semantic: boolean;
  size: number;
}

/** Borrador de categoría (drafter.ts) — propuesta de <template> en revisión. */
export interface CategoryDraftLike {
  id: string; pattern: string; template: string; norm: string;
  count: number; samples: string[]; sources: string[];
  status: "pending" | "approved" | "rejected"; ts: number;
}
export interface DrafterLike {
  available: boolean;
  draftBatch(cands: Array<{ norm: string; count: number; samples: string[] }>): Promise<CategoryDraftLike[]>;
  list(status?: CategoryDraftLike["status"]): CategoryDraftLike[];
  get(id: string): CategoryDraftLike | null;
  approve(id: string): CategoryDraftLike | null;
  reject(id: string): boolean;
  edit(id: string, template: string): CategoryDraftLike | null;
}

/** Orquestador de build autónomo (orchestrator.ts, Fase 4 §8.3). */
export interface BuildTargetLike {
  id: string; name: string; tier: string; cwd: string; command: string[]; paths?: string[];
}
export interface OrchestratorLike {
  plan(target: BuildTargetLike): unknown;
  build(target: BuildTargetLike): Promise<{ id: string; ok: boolean; status: string; reason?: string; logs: string; durationMs: number; rolledBack?: boolean }>;
  queue(): Array<{ id: string; name: string; tier: string; reason: string; ts: number }>;
}
export interface ComponentLike { name: string; tier: string; cwd: string; command: string[]; paths?: string[]; ts: number }
export interface ComponentsLike {
  register(c: { name: string; tier: string; cwd: string; command: string[]; paths?: string[] }): ComponentLike;
  list(): ComponentLike[];
  remove(name: string): boolean;
  get(name: string): ComponentLike | null;
  toTarget(name: string): BuildTargetLike | null;
}
export interface BuildAuditLike { list(limit?: number): Array<Record<string, unknown>>; verify(): boolean }

export interface IpcServerOptions {
  /** Socket path. Default: /run/winx/jarwinx.sock */
  socketPath?: string;
  /** LLM streamer (required for llm.stream). */
  llm: LlmStreamer;
  /** Voice bridge (required for stt.transcribe / tts.speak). */
  voice?: VoiceLike | null;
  /** AIML deterministic layer (required for aiml.match; used by jarwinx.chat). */
  aiml?: AimlLike | null;
  /** Memoria conversacional local (opcional): recuerda lo hablado y a la persona. */
  memory?: MemoryLike | null;
  /** Conocimiento del sistema (RAG del WINXOS SDK + docs), opcional. */
  knowledge?: KnowledgeLike | null;
  /** Reindexa el conocimiento del sistema bajo demanda (opcional). */
  reindex?: (() => unknown) | null;
  /** Señal de actividad por turno (p.ej. para pausar el aprendizaje en reposo). */
  onActivity?: (() => void) | null;
  /** Borrador asistido de categorías (Fase 3): propone <template> en revisión. */
  drafter?: DrafterLike | null;
  /** Orquestador de build autónomo (Fase 4 §8.3), opcional. */
  orchestrator?: OrchestratorLike | null;
  /** Registro de componentes gestionables (Fase 4). */
  components?: ComponentsLike | null;
  /** Auditoría de builds (cadena de hash). */
  buildAudit?: BuildAuditLike | null;
  /**
   * Turno ReAct completo del shell (Conversation.ask): AIML → LLM →
   * ejecución de tools AKI. Cuando está presente, `jarwinx.chat` lo usa por
   * defecto (la respuesta puede incluir el resultado de tools del sistema).
   */
  react?: ((text: string) => Promise<string>) | null;
  /** Default system prompt seeded into each new session. */
  systemPrompt?: string;
  /** Cap on concurrent sessions to bound memory. Default: 64. */
  maxSessions?: number;
  /** Per-session history cap (message pairs). Default: 40. */
  maxHistory?: number;
}

interface Session {
  id: string;
  history: OllamaMessage[];
  createdAt: number;
}

// JSON-RPC 2.0 error codes (subset; -32000..-32099 reserved for impl-defined).
const ERR_PARSE = -32700;
const ERR_INVALID_REQUEST = -32600;
const ERR_METHOD_NOT_FOUND = -32601;
const ERR_INVALID_PARAMS = -32602;
const ERR_INTERNAL = -32603;
const ERR_NO_VOICE = -32001;
const ERR_NO_SESSION = -32002;
const ERR_NO_AIML = -32003;
const ERR_NO_MEMORY = -32004;
const ERR_NO_KNOWLEDGE = -32005;
const ERR_NO_DRAFTER = -32006;
const ERR_NO_BUILD = -32007;

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: number | string | null;
  method: string;
  params?: Record<string, unknown>;
}

export class JarWinXIpcServer {
  private readonly socketPath: string;
  private readonly llm: LlmStreamer;
  private readonly voice: VoiceLike | null;
  private readonly aiml: AimlLike | null;
  private readonly memory: MemoryLike | null;
  private readonly knowledge: KnowledgeLike | null;
  private readonly reindex: (() => unknown) | null;
  private readonly onActivity: (() => void) | null;
  private readonly drafter: DrafterLike | null;
  private readonly orchestrator: OrchestratorLike | null;
  private readonly components: ComponentsLike | null;
  private readonly buildAudit: BuildAuditLike | null;
  private readonly react: ((text: string) => Promise<string>) | null;
  private readonly systemPrompt: string;
  private readonly maxSessions: number;
  private readonly maxHistory: number;

  private server: net.Server | null = null;
  private readonly sessions = new Map<string, Session>();
  private readonly conns = new Set<net.Socket>();

  constructor(opts: IpcServerOptions) {
    this.socketPath = opts.socketPath ?? "/run/winx/jarwinx.sock";
    this.llm = opts.llm;
    this.voice = opts.voice ?? null;
    this.aiml = opts.aiml ?? null;
    this.memory = opts.memory ?? null;
    this.knowledge = opts.knowledge ?? null;
    this.reindex = opts.reindex ?? null;
    this.onActivity = opts.onActivity ?? null;
    this.drafter = opts.drafter ?? null;
    this.orchestrator = opts.orchestrator ?? null;
    this.components = opts.components ?? null;
    this.buildAudit = opts.buildAudit ?? null;
    this.react = opts.react ?? null;
    this.systemPrompt = opts.systemPrompt ?? "";
    this.maxSessions = opts.maxSessions ?? 64;
    this.maxHistory = opts.maxHistory ?? 40;
  }

  /** Start listening. Removes a stale socket file if present. */
  async listen(): Promise<void> {
    // Clean up a leftover socket from a previous crash (EADDRINUSE guard).
    if (existsSync(this.socketPath)) {
      try {
        unlinkSync(this.socketPath);
      } catch {
        /* best effort — listen() will surface a real error below */
      }
    }

    const server = net.createServer((sock) => this._onConnection(sock));
    this.server = server;

    return new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(this.socketPath, () => {
        server.removeListener("error", reject);
        resolve();
      });
    });
  }

  /** Stop the server, drop all sessions and close every live connection. */
  async close(): Promise<void> {
    for (const sock of this.conns) sock.destroy();
    this.conns.clear();
    this.sessions.clear();
    const server = this.server;
    this.server = null;
    if (!server) return;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  /** Number of currently open sessions (exposed for tests / introspection). */
  get sessionCount(): number {
    return this.sessions.size;
  }

  // -------------------------------------------------------------------------
  // Connection handling
  // -------------------------------------------------------------------------

  private _onConnection(sock: net.Socket): void {
    this.conns.add(sock);
    sock.setEncoding("utf-8");
    let buf = "";

    sock.on("data", (chunk: string) => {
      buf += chunk;
      let nl: number;
      while ((nl = buf.indexOf("\n")) !== -1) {
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 1);
        if (line.trim()) void this._dispatchLine(sock, line);
      }
    });
    const cleanup = (): void => {
      this.conns.delete(sock);
    };
    sock.on("close", cleanup);
    sock.on("error", cleanup);
  }

  private async _dispatchLine(sock: net.Socket, line: string): Promise<void> {
    let req: JsonRpcRequest;
    try {
      req = JSON.parse(line) as JsonRpcRequest;
    } catch {
      this._sendError(sock, null, ERR_PARSE, "Parse error");
      return;
    }
    if (!req || req.jsonrpc !== "2.0" || typeof req.method !== "string") {
      this._sendError(sock, req?.id ?? null, ERR_INVALID_REQUEST, "Invalid request");
      return;
    }

    const id = req.id ?? null;
    const params = req.params ?? {};

    // Presencia para el Orbe (ADR-0057): los métodos de "trabajo" publican el
    // estado que anima el orbe del panel y respetan la pausa del usuario.
    const isWork = req.method === "jarwinx.chat" || req.method === "llm.stream" || req.method === "aiml.match";
    const isVoiceIn = req.method === "stt.transcribe";
    const isVoiceOut = req.method === "tts.speak";
    if (isWork || isVoiceIn || isVoiceOut) {
      if (isPaused() && (req.method === "jarwinx.chat" || req.method === "llm.stream")) {
        this._send(sock, id, { paused: true, text: "JarWinX está en pausa." });
        return;
      }
      setPresence(isVoiceIn ? "perceiving" : isVoiceOut ? "communicating" : "thinking");
    }
    const _finishPresence = (): void => {
      if (isWork || isVoiceIn || isVoiceOut) setPresence("idle");
    };

    try {
      switch (req.method) {
        case "session.create":
          this._send(sock, id, this._sessionCreate(params));
          return;
        case "session.close":
          this._send(sock, id, this._sessionClose(params));
          return;
        case "llm.stream":
          this._send(sock, id, await this._llmStream(sock, id, params));
          return;
        case "stt.transcribe":
          this._send(sock, id, await this._sttTranscribe(params));
          return;
        case "tts.speak":
          this._send(sock, id, await this._ttsSpeak(params));
          return;
        case "shell.ping":
          // Sonda de vida + benchmark de latencia loopback (ADR-0057).
          this._send(sock, id, { pong: true, t: Date.now() });
          return;
        case "modes.list":
          // Modos de trabajo de JarWinX (multi-modo, ADR-0075).
          this._send(sock, id, { modes: listModes() });
          return;
        case "aiml.match":
          this._send(sock, id, await this._aimlMatch(params));
          return;
        case "aiml.targeting":
          this._send(sock, id, this._aimlTargeting(params));
          return;
        case "aiml.targeting_clear":
          this._send(sock, id, this._aimlTargetingClear());
          return;
        case "aiml.learn":
          this._send(sock, id, this._aimlLearn(params));
          return;
        case "aiml.draft_generate":
          this._send(sock, id, await this._draftGenerate(params));
          return;
        case "aiml.drafts":
          this._send(sock, id, this._drafts(params));
          return;
        case "aiml.draft_edit":
          this._send(sock, id, this._draftEdit(params));
          return;
        case "aiml.draft_approve":
          this._send(sock, id, this._draftApprove(params));
          return;
        case "aiml.draft_reject":
          this._send(sock, id, this._draftReject(params));
          return;
        case "component.register":
          this._send(sock, id, this._componentRegister(params));
          return;
        case "component.list":
          this._send(sock, id, this._componentList());
          return;
        case "component.remove":
          this._send(sock, id, this._componentRemove(params));
          return;
        case "build.plan":
          this._send(sock, id, this._buildPlan(params));
          return;
        case "build.run":
          this._send(sock, id, await this._buildRun(params));
          return;
        case "build.queue":
          this._send(sock, id, this._buildQueue());
          return;
        case "build.audit":
          this._send(sock, id, this._buildAuditList(params));
          return;
        case "tools.list":
          this._send(sock, id, this._toolsList());
          return;
        case "tools.call":
          this._send(sock, id, await this._toolsCall(params));
          return;
        case "memory.append":
          this._send(sock, id, this._memAppend(params));
          return;
        case "memory.recall":
          this._send(sock, id, this._memRecall(params));
          return;
        case "memory.recent":
          this._send(sock, id, this._memRecent(params));
          return;
        case "memory.remember":
          this._send(sock, id, this._memRemember(params));
          return;
        case "memory.profile":
          this._send(sock, id, this._memProfile(params));
          return;
        case "memory.forget":
          this._send(sock, id, this._memForget());
          return;
        case "knowledge.recall":
          this._send(sock, id, await this._knowledgeRecall(params));
          return;
        case "knowledge.reindex":
          this._send(sock, id, this._knowledgeReindex());
          return;
        case "jarwinx.chat":
          this._send(sock, id, await this._chat(params));
          return;
        default:
          this._sendError(sock, id, ERR_METHOD_NOT_FOUND, `Method not found: ${req.method}`);
      }
    } catch (err) {
      const code =
        err instanceof RpcError ? err.code : ERR_INTERNAL;
      this._sendError(sock, id, code, err instanceof Error ? err.message : String(err));
    } finally {
      // Vuelta a idle tras un método de trabajo (el orbe deja de animar).
      _finishPresence();
    }
  }

  // -------------------------------------------------------------------------
  // Methods
  // -------------------------------------------------------------------------

  private _sessionCreate(params: Record<string, unknown>): { sessionId: string } {
    if (this.sessions.size >= this.maxSessions) {
      throw new RpcError(ERR_INTERNAL, `Session limit reached (${this.maxSessions})`);
    }
    // Prioridad: systemPrompt explícito > prompt del `mode` (multi-modo, ADR-0075)
    // > prompt por defecto del servidor.
    const modePrompt =
      typeof params.mode === "string" ? modeSystemPrompt(params.mode) : undefined;
    const systemPrompt =
      typeof params.systemPrompt === "string"
        ? params.systemPrompt
        : (modePrompt ?? this.systemPrompt);
    const id = randomUUID();
    const history: OllamaMessage[] = systemPrompt
      ? [{ role: "system", content: systemPrompt }]
      : [];
    this.sessions.set(id, { id, history, createdAt: Date.now() });
    return { sessionId: id };
  }

  private _sessionClose(params: Record<string, unknown>): { closed: boolean } {
    const sessionId = this._requireString(params, "sessionId");
    return { closed: this.sessions.delete(sessionId) };
  }

  /**
   * Stream an LLM completion. If `sessionId` is given, the session history is
   * extended with the user prompt and the assistant reply (stateful chat). If
   * omitted, the call is stateless and `messages` must be supplied.
   *
   * Emits `llm.delta` notifications { id, delta } per token, then returns the
   * full assistant content as the JSON-RPC result.
   */
  private async _llmStream(
    sock: net.Socket,
    reqId: number | string | null,
    params: Record<string, unknown>
  ): Promise<{ content: string; done: boolean }> {
    const messages = this._buildMessages(params);
    const sessionId =
      typeof params.sessionId === "string" ? params.sessionId : null;

    let content = "";
    for await (const chunk of this.llm.chatStream(messages)) {
      const delta = chunk.message?.content ?? "";
      if (delta) {
        content += delta;
        this._notify(sock, "llm.delta", { id: reqId, delta });
      }
      if (chunk.done) break;
    }

    // Persist the turn into the session, if any. Build a fresh array rather
    // than mutating `messages` — it was already handed to the LLM streamer.
    if (sessionId) {
      const session = this.sessions.get(sessionId);
      if (!session) throw new RpcError(ERR_NO_SESSION, `Unknown session: ${sessionId}`);
      session.history = [...messages, { role: "assistant", content }];
      this._trimHistory(session);
    }

    return { content, done: true };
  }

  private async _sttTranscribe(
    params: Record<string, unknown>
  ): Promise<{ text: string; confidence: number; latencyMs: number }> {
    if (!this.voice) throw new RpcError(ERR_NO_VOICE, "Voice bridge not available");
    const durationMs =
      typeof params.durationMs === "number" ? params.durationMs : undefined;
    return this.voice.recordUtterance(durationMs);
  }

  private async _ttsSpeak(params: Record<string, unknown>): Promise<{ ok: true }> {
    if (!this.voice) throw new RpcError(ERR_NO_VOICE, "Voice bridge not available");
    const text = this._requireString(params, "text");
    await this.voice.speak(text);
    return { ok: true };
  }

  /**
   * `aiml.match` — direct query against the deterministic AIML knowledge
   * bases. This is the IPC dispatch surface for the MCP tool
   * `jarwinx.aiml_match` (the frozen AKI v1.2 catalog has no Tier-3 dynamic
   * registration, so clients reach it through `ipc.connect` → here).
   */
  private async _aimlMatch(params: Record<string, unknown>): Promise<unknown> {
    if (!this.aiml) throw new RpcError(ERR_NO_AIML, "AIML layer not loaded");
    const text = this._requireString(params, "text");
    return this.aiml.aimlTool.handler({ text });
  }

  /** `aiml.targeting` — frases que el AIML no resolvió (candidatas a categoría). */
  private _aimlTargeting(params: Record<string, unknown>): { candidates: unknown[] } {
    if (!this.aiml?.targetingCandidates) throw new RpcError(ERR_NO_AIML, "Targeting no disponible");
    const limit = typeof params["limit"] === "number" ? (params["limit"] as number) : undefined;
    const minCount = typeof params["minCount"] === "number" ? (params["minCount"] as number) : undefined;
    return { candidates: this.aiml.targetingCandidates({ limit, minCount }) };
  }

  private _aimlTargetingClear(): { ok: true } {
    if (!this.aiml?.targetingClear) throw new RpcError(ERR_NO_AIML, "Targeting no disponible");
    this.aiml.targetingClear();
    return { ok: true };
  }

  /** `aiml.learn` — añade una categoría AIML en caliente (y la persiste local). */
  private _aimlLearn(params: Record<string, unknown>): { ok: boolean; error?: string } {
    if (!this.aiml?.learn) throw new RpcError(ERR_NO_AIML, "Aprendizaje no disponible");
    const pattern = this._requireString(params, "pattern");
    const template = this._requireString(params, "template");
    return this.aiml.learn(pattern, template);
  }

  private _requireDrafter(): DrafterLike {
    if (!this.drafter) throw new RpcError(ERR_NO_DRAFTER, "Drafter no disponible");
    return this.drafter;
  }

  /** `aiml.draft_generate` — propone <template> (LLM local + RAG) a los top candidatos. */
  /** Publica el nº de borradores pendientes en el estado compartido → badge del
   *  topbar del panel (orbe). Se llama tras cada cambio o consulta de drafts. */
  private _publishPending(): void {
    try { setPendingApprovals(this.drafter?.list("pending").length ?? 0); } catch { /* no-op */ }
  }

  private async _draftGenerate(params: Record<string, unknown>): Promise<{ drafts: CategoryDraftLike[] }> {
    const drafter = this._requireDrafter();
    if (!this.aiml?.targetingCandidates) throw new RpcError(ERR_NO_AIML, "Targeting no disponible");
    const limit = typeof params["limit"] === "number" ? (params["limit"] as number) : 5;
    const minCount = typeof params["minCount"] === "number" ? (params["minCount"] as number) : 2;
    const cands = this.aiml.targetingCandidates({ limit, minCount });
    const drafts = await drafter.draftBatch(cands);
    this._publishPending();
    return { drafts };
  }

  private _drafts(params: Record<string, unknown>): { drafts: CategoryDraftLike[] } {
    const drafter = this._requireDrafter();
    const status = params["status"] as CategoryDraftLike["status"] | undefined;
    this._publishPending();
    return { drafts: drafter.list(status) };
  }

  private _draftEdit(params: Record<string, unknown>): { draft: CategoryDraftLike | null } {
    const drafter = this._requireDrafter();
    const id = this._requireString(params, "id");
    const template = this._requireString(params, "template");
    return { draft: drafter.edit(id, template) };
  }

  /** `aiml.draft_approve` — aprueba un borrador y lo APLICA vía aiml.learn. */
  private _draftApprove(params: Record<string, unknown>): { ok: boolean; pattern?: string; error?: string } {
    const drafter = this._requireDrafter();
    const id = this._requireString(params, "id");
    const d = drafter.approve(id);
    if (!d) return { ok: false, error: "borrador no encontrado" };
    if (!d.template) return { ok: false, pattern: d.pattern, error: "el borrador no tiene template (edítalo antes)" };
    this._publishPending();
    if (this.aiml?.learn) {
      const r = this.aiml.learn(d.pattern, d.template);
      return { ok: r.ok, pattern: d.pattern, error: r.error };
    }
    return { ok: true, pattern: d.pattern };
  }

  private _draftReject(params: Record<string, unknown>): { ok: boolean } {
    const drafter = this._requireDrafter();
    const id = this._requireString(params, "id");
    const ok = drafter.reject(id);
    this._publishPending();
    return { ok };
  }

  // --- Fase 4: componentes + build autónomo (§8.3) ---
  private _requireComponents(): ComponentsLike {
    if (!this.components) throw new RpcError(ERR_NO_BUILD, "Registro de componentes no disponible");
    return this.components;
  }
  private _requireOrchestrator(): OrchestratorLike {
    if (!this.orchestrator) throw new RpcError(ERR_NO_BUILD, "Orquestador de build no disponible");
    return this.orchestrator;
  }

  private _componentRegister(params: Record<string, unknown>): { ok: true; component: ComponentLike } {
    const reg = this._requireComponents();
    const name = this._requireString(params, "name");
    const tier = this._requireString(params, "tier");
    const cwd = this._requireString(params, "cwd");
    const command = Array.isArray(params["command"]) ? (params["command"] as unknown[]).map(String) : [];
    if (command.length === 0) throw new RpcError(ERR_INVALID_PARAMS, "command (array) requerido");
    const paths = Array.isArray(params["paths"]) ? (params["paths"] as unknown[]).map(String) : undefined;
    const component = reg.register({ name, tier, cwd, command, ...(paths ? { paths } : {}) });
    return { ok: true, component };
  }
  private _componentList(): { components: ComponentLike[] } {
    return { components: this._requireComponents().list() };
  }
  private _componentRemove(params: Record<string, unknown>): { ok: boolean } {
    return { ok: this._requireComponents().remove(this._requireString(params, "name")) };
  }

  private _resolveTarget(params: Record<string, unknown>): BuildTargetLike {
    const reg = this._requireComponents();
    const name = this._requireString(params, "name");
    const target = reg.toTarget(name);
    if (!target) throw new RpcError(ERR_INVALID_PARAMS, `componente no registrado: ${name}`);
    return target;
  }
  private _buildPlan(params: Record<string, unknown>): { plan: unknown } {
    const orch = this._requireOrchestrator();
    return { plan: orch.plan(this._resolveTarget(params)) };
  }
  private async _buildRun(params: Record<string, unknown>): Promise<{ result: unknown }> {
    const orch = this._requireOrchestrator();
    return { result: await orch.build(this._resolveTarget(params)) };
  }
  private _buildQueue(): { blocked: unknown[] } {
    return { blocked: this._requireOrchestrator().queue() };
  }
  private _buildAuditList(params: Record<string, unknown>): { entries: unknown[]; valid: boolean } {
    if (!this.buildAudit) throw new RpcError(ERR_NO_BUILD, "Auditoría de build no disponible");
    const limit = typeof params["limit"] === "number" ? (params["limit"] as number) : undefined;
    return { entries: this.buildAudit.list(limit), valid: this.buildAudit.verify() };
  }

  /** Nombre canónico de la tool AIML (con fallback si el mock no lo declara). */
  private _aimlToolName(): string {
    return this.aiml?.aimlTool.name ?? "jarwinx.aiml_match";
  }

  /**
   * `tools.list` — Manifiesto de las tools dinámicas registradas en el shell
   * (Tier 3), FUERA del catálogo AKI v1.2 congelado (8.3, ADR-0037). Permite a
   * los clientes (jarwinx-flow, intelligence.wxapp, el LLM en tool-use) descubrir
   * `jarwinx.aiml_match` por su esquema, sin tocar el AKI. Forma MCP `tools/list`.
   */
  private _toolsList(): {
    tools: Array<{ name: string; description: string; inputSchema: Record<string, unknown> }>;
  } {
    const tools: Array<{ name: string; description: string; inputSchema: Record<string, unknown> }> = [];
    if (this.aiml) {
      const t = this.aiml.aimlTool;
      tools.push({
        name: t.name ?? "jarwinx.aiml_match",
        description:
          t.description ??
          "Consulta la base de conocimiento AIML de JarWinX (comandos, identidad, FAQ, small talk). matched=false → usar el LLM.",
        inputSchema:
          t.inputSchema ?? {
            type: "object",
            properties: { text: { type: "string", description: "Texto del usuario a resolver." } },
            required: ["text"],
          },
      });
    }
    if (this.memory) {
      tools.push({
        name: "jarwinx.memory_recall",
        description:
          "Recupera de la memoria LOCAL de JarWinX los fragmentos de conversaciones previas más relevantes para una consulta (RAG; todo en el equipo, nada sale fuera).",
        inputSchema: {
          type: "object",
          properties: {
            query: { type: "string", description: "Consulta a recordar." },
            limit: { type: "number", description: "Máximo de fragmentos (default 5)." },
            speaker: { type: "string", description: "Restringe a una persona." },
          },
          required: ["query"],
        },
      });
    }
    if (this.knowledge) {
      tools.push({
        name: "jarwinx.sdk_recall",
        description:
          "Recupera del RAG del SISTEMA (WINXOS SDK + docs, scope canónico @winxos/*) los fragmentos más relevantes para una consulta. Todo local.",
        inputSchema: {
          type: "object",
          properties: {
            query: { type: "string", description: "Consulta sobre el SDK/sistema." },
            limit: { type: "number" },
            source: { type: "string", description: "Filtra por origen (sdk|docs|code)." },
          },
          required: ["query"],
        },
      });
    }
    return { tools };
  }

  /**
   * `tools.call` { name, arguments } — Invoca por nombre una tool registrada
   * (forma MCP `tools/call`). Hoy enruta `jarwinx.aiml_match` a la capa AIML.
   * Es una consulta sin efectos: devuelve el match y sus `intents`, que el
   * llamante despacha aparte (no ejecuta tools del sistema aquí).
   */
  private async _toolsCall(params: Record<string, unknown>): Promise<unknown> {
    const name = this._requireString(params, "name");
    const rawArgs = params["arguments"];
    const args =
      rawArgs && typeof rawArgs === "object" ? (rawArgs as Record<string, unknown>) : {};
    if (this.aiml && name === this._aimlToolName()) {
      return this.aiml.aimlTool.handler(args);
    }
    if (this.memory && name === "jarwinx.memory_recall") {
      const query = this._requireString(args, "query");
      const limit = typeof args["limit"] === "number" ? (args["limit"] as number) : undefined;
      const speaker = typeof args["speaker"] === "string" ? (args["speaker"] as string) : undefined;
      const hits = this.memory.recall(query, { limit, speaker });
      return { hits: hits.map((h) => ({ ...h.turn, score: h.score })) };
    }
    if (this.knowledge && name === "jarwinx.sdk_recall") {
      return this._knowledgeRecall(args);
    }
    throw new RpcError(ERR_METHOD_NOT_FOUND, `Unknown tool: ${name}`);
  }

  // -------------------------------------------------------------------------
  // Memoria conversacional local (memory.* + inyección RAG en jarwinx.chat)
  // -------------------------------------------------------------------------

  private _requireMemory(): MemoryLike {
    if (!this.memory) throw new RpcError(ERR_NO_MEMORY, "Memory layer not available");
    return this.memory;
  }

  private _memAppend(params: Record<string, unknown>): { ok: true } {
    const mem = this._requireMemory();
    const role = this._requireString(params, "role");
    if (role !== "user" && role !== "assistant") {
      throw new RpcError(ERR_INVALID_PARAMS, "role debe ser 'user' o 'assistant'");
    }
    const text = this._requireString(params, "text");
    const speaker = typeof params["speaker"] === "string" ? (params["speaker"] as string) : undefined;
    const channel =
      params["channel"] === "voice" ? "voice" : params["channel"] === "text" ? "text" : undefined;
    mem.appendTurn(role, text, { speaker, channel });
    return { ok: true };
  }

  private _memRecall(params: Record<string, unknown>): { hits: unknown[] } {
    const mem = this._requireMemory();
    const query = this._requireString(params, "query");
    const limit = typeof params["limit"] === "number" ? (params["limit"] as number) : undefined;
    const speaker = typeof params["speaker"] === "string" ? (params["speaker"] as string) : undefined;
    const hits = mem.recall(query, { limit, speaker });
    return { hits: hits.map((h) => ({ ...h.turn, score: h.score })) };
  }

  private _memRecent(params: Record<string, unknown>): { turns: unknown[] } {
    const mem = this._requireMemory();
    const limit = typeof params["limit"] === "number" ? (params["limit"] as number) : 10;
    const speaker = typeof params["speaker"] === "string" ? (params["speaker"] as string) : undefined;
    return { turns: mem.recent(limit, speaker) };
  }

  private _memRemember(params: Record<string, unknown>): { ok: true } {
    const mem = this._requireMemory();
    const key = this._requireString(params, "key");
    const value = this._requireString(params, "value");
    const speaker = typeof params["speaker"] === "string" ? (params["speaker"] as string) : "";
    mem.remember(speaker, key, value);
    return { ok: true };
  }

  private _memProfile(params: Record<string, unknown>): { profile: Record<string, string> } {
    const mem = this._requireMemory();
    const speaker = typeof params["speaker"] === "string" ? (params["speaker"] as string) : undefined;
    return { profile: mem.profile(speaker) };
  }

  private _memForget(): { ok: true } {
    this._requireMemory().forget();
    return { ok: true };
  }

  /** `knowledge.recall` — RAG del sistema (SDK + docs). Semántico si hay embedder. */
  private async _knowledgeRecall(params: Record<string, unknown>): Promise<{ hits: unknown[] }> {
    if (!this.knowledge) throw new RpcError(ERR_NO_KNOWLEDGE, "Conocimiento del sistema no disponible");
    const query = this._requireString(params, "query");
    const limit = typeof params["limit"] === "number" ? (params["limit"] as number) : undefined;
    const source = typeof params["source"] === "string" ? (params["source"] as string) : undefined;
    const hits = this.knowledge.semantic && this.knowledge.recallSemantic
      ? await this.knowledge.recallSemantic(query, { limit, source })
      : this.knowledge.recall(query, { limit, source });
    return { hits: hits.map((h) => ({ path: h.chunk.path, title: h.chunk.title, source: h.chunk.source, text: h.chunk.text, score: h.score })) };
  }

  private _knowledgeReindex(): { ok: boolean } {
    if (!this.reindex) throw new RpcError(ERR_NO_KNOWLEDGE, "Reindexado no disponible");
    this.reindex();
    return { ok: true };
  }

  /** Nota de contexto (perfil + fragmentos recordados) para inyectar al LLM.
   *  Usa recall SEMÁNTICO si la memoria tiene embedder; si no, léxico. */
  private async _memoryNote(text: string, speaker?: string): Promise<string> {
    // El conocimiento del sistema (SDK) se inyecta AUNQUE no haya memoria.
    let ctx = "";
    let profStr = "";
    if (this.memory) {
      ctx = this.memory.semantic
        ? await this.memory.buildContextSemantic(text, { limit: 5, speaker })
        : this.memory.buildContext(text, { limit: 5, speaker });
      const prof = this.memory.profile(speaker);
      profStr = Object.keys(prof).length
        ? "Datos recordados de la persona: " +
          Object.entries(prof).map(([k, v]) => `${k}=${v}`).join(", ") + "."
        : "";
    }
    let know = "";
    if (this.knowledge) {
      try {
        const hits = this.knowledge.semantic && this.knowledge.recallSemantic
          ? await this.knowledge.recallSemantic(text, { limit: 3 })
          : this.knowledge.recall(text, { limit: 3 });
        if (hits.length > 0) {
          know = "Conocimiento del sistema (WINXOS SDK/docs):\n" +
            hits.map((h) => `[${h.chunk.path}] ${h.chunk.text}`).join("\n---\n");
        }
      } catch { /* best-effort */ }
    }
    if (!ctx && !profStr && !know) return "";
    return [
      "[Memoria local de JarWinX]",
      profStr,
      ctx ? "Fragmentos relevantes de conversaciones previas:\n" + ctx : "",
      know,
    ].filter(Boolean).join("\n");
  }

  /**
   * `jarwinx.chat` (ADR-0034) — one-shot question → answer for clients that
   * do not want to manage streaming (Voice Bridge, JarWinX Meet).
   *
   * Routing: AIML deterministic layer first (instant, offline); on miss the
   * LLM completes over the (implicitly created) session history. The reply is
   * aggregated — no `llm.delta` notifications — so a single `ipc.connect`
   * round-trip carries the full exchange.
   */
  private async _chat(
    params: Record<string, unknown>
  ): Promise<{ reply: string; sessionId: string; source: "aiml" | "llm" | "react" }> {
    const text = this._requireString(params, "text");
    if (this.onActivity) this.onActivity();

    // Memoria: identifica a la persona y registra su turno (texto o voz).
    const speaker =
      typeof params["speaker"] === "string" && params["speaker"] ? (params["speaker"] as string) : undefined;
    const channel: "text" | "voice" = params["channel"] === "voice" ? "voice" : "text";
    if (this.memory && speaker) this.memory.setSpeaker(speaker);
    if (this.memory) this.memory.appendTurn("user", text, { speaker, channel });

    // Ruta preferente: turno ReAct completo del shell (Conversation.ask):
    // AIML → LLM → ejecución de tools AKI con la conversación principal.
    // `react:false` en params fuerza la ruta de sesión aislada (abajo).
    if (this.react && params.react !== false) {
      const reply = await this.react(text);
      const sessionId =
        typeof params.sessionId === "string" ? params.sessionId : "shell-main";
      if (this.memory) this.memory.appendTurn("assistant", reply, { speaker, channel });
      return { reply, sessionId, source: "react" };
    }

    let sessionId =
      typeof params.sessionId === "string" ? params.sessionId : null;
    if (sessionId && !this.sessions.has(sessionId)) {
      throw new RpcError(ERR_NO_SESSION, `Unknown session: ${sessionId}`);
    }
    if (!sessionId) {
      sessionId = this._sessionCreate(params).sessionId;
    }

    // 1) Ruta determinista AIML (comandos, identidad, FAQ, small talk).
    if (this.aiml) {
      const routed = await this.aiml.tryRoute(text);
      if (routed !== null) {
        if (this.memory) this.memory.appendTurn("assistant", routed, { speaker, channel });
        return { reply: routed, sessionId, source: "aiml" };
      }
    }

    // 2) LLM con historial de sesión, agregado en una sola respuesta.
    const session = this.sessions.get(sessionId);
    if (!session) throw new RpcError(ERR_NO_SESSION, `Unknown session: ${sessionId}`);
    const userMsg = { role: "user" as const, content: text };
    // Inyecta memoria recordada SOLO en la llamada al LLM (no se persiste en el
    // historial de sesión, para no acumularla turno a turno).
    const memNote = await this._memoryNote(text, speaker);
    const llmMessages = [
      ...session.history,
      ...(memNote ? [{ role: "system" as const, content: memNote }] : []),
      userMsg,
    ];

    let reply = "";
    for await (const chunk of this.llm.chatStream(llmMessages)) {
      reply += chunk.message?.content ?? "";
      if (chunk.done) break;
    }

    session.history = [...session.history, userMsg, { role: "assistant", content: reply }];
    this._trimHistory(session);
    if (this.memory) this.memory.appendTurn("assistant", reply, { speaker, channel });

    return { reply, sessionId, source: "llm" };
  }

  // -------------------------------------------------------------------------
  // Helpers
  // -------------------------------------------------------------------------

  /**
   * Resolve the message list for an llm.stream call. With a session, the
   * provided `prompt` is appended to the stored history; without one, the
   * caller must pass an explicit `messages` array.
   */
  private _buildMessages(params: Record<string, unknown>): OllamaMessage[] {
    const sessionId =
      typeof params.sessionId === "string" ? params.sessionId : null;

    if (sessionId) {
      const session = this.sessions.get(sessionId);
      if (!session) throw new RpcError(ERR_NO_SESSION, `Unknown session: ${sessionId}`);
      const prompt = this._requireString(params, "prompt");
      return [...session.history, { role: "user", content: prompt }];
    }

    const raw = params.messages;
    if (!Array.isArray(raw) || raw.length === 0) {
      throw new RpcError(
        ERR_INVALID_PARAMS,
        "llm.stream requires either `sessionId`+`prompt` or a non-empty `messages` array"
      );
    }
    return raw as OllamaMessage[];
  }

  private _trimHistory(session: Session): void {
    const hasSystem = session.history[0]?.role === "system";
    const cap = this.maxHistory + (hasSystem ? 1 : 0);
    if (session.history.length <= cap) return;
    session.history = hasSystem
      ? [session.history[0]!, ...session.history.slice(-this.maxHistory)]
      : session.history.slice(-this.maxHistory);
  }

  private _requireString(params: Record<string, unknown>, key: string): string {
    const v = params[key];
    if (typeof v !== "string" || v.length === 0) {
      throw new RpcError(ERR_INVALID_PARAMS, `Missing or invalid string param: ${key}`);
    }
    return v;
  }

  // -------------------------------------------------------------------------
  // Wire helpers
  // -------------------------------------------------------------------------

  private _send(sock: net.Socket, id: number | string | null, result: unknown): void {
    if (id === null) return; // notification request — no response expected
    this._write(sock, { jsonrpc: "2.0", id, result });
  }

  private _sendError(
    sock: net.Socket,
    id: number | string | null,
    code: number,
    message: string
  ): void {
    this._write(sock, { jsonrpc: "2.0", id, error: { code, message } });
  }

  private _notify(sock: net.Socket, method: string, params: unknown): void {
    this._write(sock, { jsonrpc: "2.0", method, params });
  }

  private _write(sock: net.Socket, obj: unknown): void {
    if (sock.destroyed) return;
    sock.write(`${JSON.stringify(obj)}\n`);
  }
}

/** Internal error carrying a JSON-RPC error code. */
class RpcError extends Error {
  constructor(
    readonly code: number,
    message: string
  ) {
    super(message);
    this.name = "RpcError";
  }
}
