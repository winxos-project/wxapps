// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// ALIA Provider Layer (APL) — daemon de ciclo de vida de modelos ALIA
// (ROADMAP-JUNIO §6.4, ADR-0042). Gestiona carga/descarga, "keep-warm" y
// evicción LRU de los modelos ALIA servidos por un backend local
// (Ollama / llama.cpp). La selección por hardware ya existe en
// ALIALlmClient.selectAliaModel (intelligence); aquí se inyecta para no
// duplicarla. La DESCARGA de GGUF queda fuera (requiere red/VPS): si el modelo
// no está presente, load() devuelve { ok:false, reason:"not-present" } y el
// operador debe `ollama pull` (ADR-0003: cero egress automático).
//
// Privacidad (ADR-0003): backend SIEMPRE localhost; el runner lo verifica.
// Lógica del daemon pura y testeable vía un ModelRunner inyectado (Mock).

// ── Tipos de catálogo y hardware (espejo mínimo; canónico en intelligence) ──

export interface AliaModelSpec {
  modelId: string;
  label: string;
  parametersB: number;
  quantization: string;
}

export type Accelerator = "none" | "gpu" | "npu";

export interface HardwareProfile {
  ramGB: number;
  accelerator: Accelerator;
  vramGB: number;
}

/** Catálogo ALIA por defecto (ids del servidor OpenAI-compatible). */
export const ALIA_CATALOG: Readonly<Record<string, AliaModelSpec>> = {
  "alia-40b-instruct-q4_k_m": { modelId: "alia-40b-instruct-q4_k_m", label: "ALIA 40B", parametersB: 40, quantization: "Q4_K_M" },
  "alia-7b-instruct-q8_0":    { modelId: "alia-7b-instruct-q8_0",    label: "ALIA 7B (Q8)", parametersB: 7, quantization: "Q8_0" },
  "alia-7b-instruct-q4_k_m":  { modelId: "alia-7b-instruct-q4_k_m",  label: "ALIA 7B (CPU)", parametersB: 7, quantization: "Q4_K_M" },
  "alia-3b-instruct-q8_0":    { modelId: "alia-3b-instruct-q8_0",    label: "ALIA 3B (NPU)", parametersB: 3, quantization: "Q8_0" },
};

/**
 * Selector por defecto (tabla §6.4). El canónico es
 * ALIALlmClient.selectAliaModel; se acepta inyectado en ensureForProfile().
 */
export function defaultSelect(profile: HardwareProfile): string {
  if (profile.accelerator === "npu") return "alia-3b-instruct-q8_0";
  if (profile.accelerator === "gpu" && profile.vramGB >= 4) return "alia-40b-instruct-q4_k_m";
  if (profile.ramGB >= 16) return "alia-7b-instruct-q8_0";
  return "alia-7b-instruct-q4_k_m";
}

// ── Runner de modelos (DI): aísla el backend del daemon ─────────────────────

export interface LoadResult {
  ok: boolean;
  /** "not-present" si el modelo no está descargado (sin pull automático). */
  reason?: "not-present" | "backend-down" | "error";
  error?: string;
}

export interface ModelRunner {
  /** Carga/calienta un modelo YA presente. No descarga. */
  load(modelId: string): Promise<LoadResult>;
  /** Descarga de memoria (keep_alive=0). */
  unload(modelId: string): Promise<void>;
  /** ¿Está residente/cargado ahora mismo? */
  isLoaded(modelId: string): Promise<boolean>;
  /** Latencia de ping al backend en ms, o null si no responde. */
  ping(): Promise<number | null>;
}

// ── Estado y daemon ─────────────────────────────────────────────────────────

export type ModelState = "unloaded" | "loading" | "ready" | "error";

export interface ModelStatus {
  modelId: string;
  state: ModelState;
  lastUsedTs: number;
  error?: string;
}

export interface AplOptions {
  /** Nº máximo de modelos residentes a la vez (presupuesto VRAM/RAM). */
  maxResident?: number;
  now?: () => number;
  catalog?: Readonly<Record<string, AliaModelSpec>>;
}

export interface AplHealth {
  backendUp: boolean;
  pingMs: number | null;
  resident: number;
  maxResident: number;
  telemetryOff: true;
}

export class AliaProviderLayer {
  private readonly states = new Map<string, ModelStatus>();
  private readonly inflight = new Map<string, Promise<ModelStatus>>();
  private readonly maxResident: number;
  private readonly now: () => number;
  private readonly catalog: Readonly<Record<string, AliaModelSpec>>;

  constructor(
    private readonly runner: ModelRunner,
    opts: AplOptions = {},
  ) {
    this.maxResident = Math.max(1, opts.maxResident ?? 1);
    this.now = opts.now ?? (() => Date.now());
    this.catalog = opts.catalog ?? ALIA_CATALOG;
  }

  /** Garantiza que un modelo está cargado (idempotente, serializa concurrencia). */
  ensure(modelId: string): Promise<ModelStatus> {
    const existing = this.states.get(modelId);
    if (existing?.state === "ready") {
      existing.lastUsedTs = this.now();
      return Promise.resolve(existing);
    }
    const pending = this.inflight.get(modelId);
    if (pending) return pending;

    const p = this.doEnsure(modelId).finally(() => this.inflight.delete(modelId));
    this.inflight.set(modelId, p);
    return p;
  }

  private async doEnsure(modelId: string): Promise<ModelStatus> {
    this.set(modelId, "loading");
    await this.evictIfNeeded(modelId);
    const r = await this.runner.load(modelId);
    if (!r.ok) {
      return this.set(modelId, "error", r.error ?? r.reason ?? "error");
    }
    return this.set(modelId, "ready");
  }

  /** Descarga un modelo de memoria. */
  async release(modelId: string): Promise<void> {
    await this.runner.unload(modelId);
    this.set(modelId, "unloaded");
  }

  /** Selecciona por hardware (selector inyectable) y lo deja listo. */
  ensureForProfile(
    profile: HardwareProfile,
    select: (p: HardwareProfile) => string = defaultSelect,
  ): Promise<ModelStatus> {
    return this.ensure(select(profile));
  }

  status(): ModelStatus[] {
    return [...this.states.values()].map((s) => ({ ...s }));
  }

  residentCount(): number {
    let n = 0;
    for (const s of this.states.values()) if (s.state === "ready") n++;
    return n;
  }

  async health(): Promise<AplHealth> {
    const pingMs = await this.runner.ping();
    return {
      backendUp: pingMs !== null,
      pingMs,
      resident: this.residentCount(),
      maxResident: this.maxResident,
      telemetryOff: true,
    };
  }

  /** Descriptores MCP del daemon (registrables en jarwinx-shell vía ipc.connect). */
  describeTools(): Array<{ name: string; description: string; inputSchema: unknown }> {
    return [
      { name: "alia.model.ensure", description: "Carga/calienta un modelo ALIA presente (no descarga).", inputSchema: { type: "object", properties: { modelId: { type: "string" } }, required: ["modelId"] } },
      { name: "alia.model.release", description: "Descarga un modelo ALIA de memoria.", inputSchema: { type: "object", properties: { modelId: { type: "string" } }, required: ["modelId"] } },
      { name: "alia.model.status", description: "Estado de los modelos ALIA gestionados por el APL.", inputSchema: { type: "object", properties: {} } },
    ];
  }

  // ── interno ───────────────────────────────────────────────────────────────

  private set(modelId: string, state: ModelState, error?: string): ModelStatus {
    const st: ModelStatus = { modelId, state, lastUsedTs: this.now(), error };
    this.states.set(modelId, st);
    return st;
  }

  /** Evicción LRU si cargar `incoming` superaría el presupuesto de residentes. */
  private async evictIfNeeded(incoming: string): Promise<void> {
    while (this.residentReady(incoming).length >= this.maxResident) {
      const victim = this.residentReady(incoming)
        .sort((a, b) => a.lastUsedTs - b.lastUsedTs)[0];
      if (!victim) break;
      await this.release(victim.modelId);
    }
  }

  private residentReady(exclude: string): ModelStatus[] {
    return [...this.states.values()].filter(
      (s) => s.state === "ready" && s.modelId !== exclude,
    );
  }
}

// ── Runner Ollama real (sin descarga; ADR-0003 localhost-only) ──────────────

export interface OllamaRunnerConfig {
  baseUrl: string;
  /** keep_alive para mantener el modelo caliente (formato Ollama, p. ej. "30m"). */
  keepAlive: string;
  timeoutMs: number;
}

export const DEFAULT_OLLAMA_RUNNER: OllamaRunnerConfig = {
  baseUrl: "http://localhost:11434",
  keepAlive: "30m",
  timeoutMs: 60_000,
};

function assertLoopback(baseUrl: string): void {
  const h = new URL(baseUrl).hostname;
  if (h !== "localhost" && h !== "127.0.0.1" && h !== "::1" && h !== "[::1]") {
    throw new Error(`[APL] ADR-0003: backend debe ser local; rechazado: ${h}`);
  }
}

export class OllamaModelRunner implements ModelRunner {
  private readonly cfg: OllamaRunnerConfig;

  constructor(cfg: Partial<OllamaRunnerConfig> = {}) {
    this.cfg = { ...DEFAULT_OLLAMA_RUNNER, ...cfg };
    assertLoopback(this.cfg.baseUrl);
  }

  private async present(modelId: string): Promise<boolean> {
    try {
      const res = await fetch(`${this.cfg.baseUrl}/api/tags`, { signal: AbortSignal.timeout(3_000) });
      if (!res.ok) return false;
      const data = (await res.json()) as { models?: Array<{ name: string }> };
      return (data.models ?? []).some((m) => m.name.toLowerCase().includes(modelId.toLowerCase()));
    } catch {
      return false;
    }
  }

  async load(modelId: string): Promise<LoadResult> {
    if ((await this.ping()) === null) return { ok: false, reason: "backend-down" };
    if (!(await this.present(modelId))) return { ok: false, reason: "not-present" };
    try {
      // Warm-up: generación vacía con keep_alive → carga el modelo en memoria.
      const res = await fetch(`${this.cfg.baseUrl}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: modelId, prompt: "", keep_alive: this.cfg.keepAlive }),
        signal: AbortSignal.timeout(this.cfg.timeoutMs),
      });
      return res.ok ? { ok: true } : { ok: false, reason: "error", error: `HTTP ${res.status}` };
    } catch (e) {
      return { ok: false, reason: "error", error: e instanceof Error ? e.message : String(e) };
    }
  }

  async unload(modelId: string): Promise<void> {
    try {
      await fetch(`${this.cfg.baseUrl}/api/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: modelId, prompt: "", keep_alive: 0 }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      /* best-effort */
    }
  }

  async isLoaded(modelId: string): Promise<boolean> {
    try {
      const res = await fetch(`${this.cfg.baseUrl}/api/ps`, { signal: AbortSignal.timeout(3_000) });
      if (!res.ok) return false;
      const data = (await res.json()) as { models?: Array<{ name: string }> };
      return (data.models ?? []).some((m) => m.name.toLowerCase().includes(modelId.toLowerCase()));
    } catch {
      return false;
    }
  }

  async ping(): Promise<number | null> {
    try {
      const t0 = Date.now();
      const res = await fetch(`${this.cfg.baseUrl}/api/tags`, { signal: AbortSignal.timeout(3_000) });
      return res.ok ? Date.now() - t0 : null;
    } catch {
      return null;
    }
  }
}
