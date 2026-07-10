// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * memory.ts — Memoria conversacional local de JarWinX (ADR-0003: todo local).
 *
 * JarWinX necesita recordar lo conversado y a la persona con la que habla
 * (por texto o por voz). Este módulo persiste la conversación en un fichero
 * JSONL LOCAL del propio equipo (el sistema es cerrado: nada sale fuera) y la
 * expone como memoria consultable estilo RAG para que el resto de herramientas
 * del sistema (el propio shell, intelligence.wxapp, jarwinx-flow) la usen.
 *
 * Diseño:
 *  - Persistencia: JSONL append-only (una línea por registro). Sin BD externa.
 *  - Recuerdo (RAG): recuperación léxica por solapamiento de términos + recencia,
 *    SIN depender de un modelo (funciona offline y con poca RAM). Se puede
 *    enchufar un embedder (interfaz Embedder) para recuperación vectorial.
 *  - Interlocutor: cada turno lleva `speaker`; además se guardan "hechos"
 *    (perfil) por persona (nombre, preferencias…) que el bot va aprendiendo.
 *  - Inyección de dependencias (fs, reloj) para que sea testeable sin disco real.
 *
 * Privacidad (ADR-0003): el fichero vive en el equipo del usuario; el módulo no
 * abre red ni envía nada. Borrar la memoria = borrar el fichero (o memory.forget).
 */

/** Operaciones de fichero mínimas (inyectables para test). */
export interface MemoryFs {
  readText(path: string): string | null;   // null si no existe
  appendLine(path: string, line: string): void;
  writeText(path: string, text: string): void;
  ensureDir(path: string): void;
}

/** Embedder síncrono opcional para recall vectorial (si falta, recall es léxico). */
export interface Embedder {
  embed(text: string): number[];
}

/**
 * Embedder ASÍNCRONO (p.ej. Ollama local). Habilita el recall SEMÁNTICO: los
 * turnos se vectorizan al guardarse y la consulta se compara por coseno. Todo
 * local (ADR-0003). Si no se inyecta, el recall sigue siendo léxico.
 */
export interface AsyncEmbedder {
  embed(text: string): Promise<number[]>;
}

/** Un turno de conversación persistido. */
export interface MemoryTurn {
  kind: "turn";
  ts: number;
  speaker: string;            // identidad del interlocutor (texto o voz)
  role: "user" | "assistant";
  text: string;
  channel?: "text" | "voice";
}

/** Un hecho aprendido sobre una persona (perfil). */
export interface MemoryFact {
  kind: "fact";
  ts: number;
  speaker: string;
  key: string;                // p.ej. "name", "ciudad", "prefiere"
  value: string;
}

type MemoryRecord = MemoryTurn | MemoryFact;

export interface MemoryOptions {
  /** Ruta del JSONL. Default: JARWINX_MEMORY_PATH o estado del usuario. */
  path?: string;
  fs?: MemoryFs;
  now?: () => number;
  /** Máximo de turnos en RAM para el recall (el fichero conserva todo). */
  maxTurns?: number;
  embedder?: Embedder | null;
  /** Embedder asíncrono local para recall semántico (opcional). */
  asyncEmbedder?: AsyncEmbedder | null;
}

export interface RecallOptions {
  limit?: number;
  speaker?: string;           // restringe a una persona
  minScore?: number;
}

export interface RecallHit {
  turn: MemoryTurn;
  score: number;
}

// Palabras vacías mínimas (es) para no puntuar relleno.
const STOP = new Set([
  "el","la","los","las","un","una","unos","unas","de","del","a","ante","con","sin",
  "por","para","y","o","u","e","que","se","su","sus","me","te","le","lo","mi","tu",
  "es","son","soy","estoy","esta","este","esto","en","al","como","mas","muy","ya",
  "no","si","me","yo","tu","el","ella","nos","os","les","hay","he","ha","han",
]);

/** Normaliza para indexar/consultar: minúsculas, sin acentos ni puntuación. */
export function memNormalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(new RegExp("[\\u0300-\\u036f]", "g"), "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(s: string): string[] {
  return memNormalize(s).split(" ").filter((t) => t.length > 1 && !STOP.has(t));
}

function dot(a: number[], b: number[]): number {
  let s = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) s += a[i]! * b[i]!;
  return s;
}
function norm(a: number[]): number {
  return Math.sqrt(dot(a, a)) || 1;
}

export class ConversationMemory {
  private readonly path: string;
  private readonly fs: MemoryFs;
  private readonly now: () => number;
  private readonly maxTurns: number;
  private readonly embedder: Embedder | null;
  private readonly asyncEmbedder: AsyncEmbedder | null;

  private turns: MemoryTurn[] = [];
  private tokenCache = new WeakMap<MemoryTurn, string[]>();
  private vecCache = new WeakMap<MemoryTurn, number[]>();
  private avecCache = new WeakMap<MemoryTurn, number[]>(); // vectores asíncronos
  private facts = new Map<string, Map<string, string>>(); // speaker -> key -> value
  private current = "usuario";

  constructor(opts: MemoryOptions = {}) {
    this.fs = opts.fs ?? nodeFs();
    this.path = opts.path ?? defaultPath();
    this.now = opts.now ?? (() => Date.now());
    this.maxTurns = opts.maxTurns ?? 5000;
    this.embedder = opts.embedder ?? null;
    this.asyncEmbedder = opts.asyncEmbedder ?? null;
    this.load();
  }

  /** Carga el JSONL existente a memoria (acotado a maxTurns para el recall). */
  load(): void {
    this.turns = [];
    this.facts = new Map();
    const raw = this.fs.readText(this.path);
    if (!raw) return;
    for (const line of raw.split("\n")) {
      const t = line.trim();
      if (!t) continue;
      let rec: MemoryRecord;
      try { rec = JSON.parse(t) as MemoryRecord; } catch { continue; }
      if (rec.kind === "turn") this.turns.push(rec);
      else if (rec.kind === "fact") this._indexFact(rec);
    }
    if (this.turns.length > this.maxTurns) {
      this.turns = this.turns.slice(this.turns.length - this.maxTurns);
    }
  }

  /** Interlocutor actual (la persona con la que se habla). */
  get speaker(): string { return this.current; }
  setSpeaker(name: string): void {
    const s = name.trim();
    if (s) this.current = s;
  }

  /** Persiste un turno de conversación. */
  appendTurn(
    role: "user" | "assistant",
    text: string,
    opts: { speaker?: string; channel?: "text" | "voice" } = {},
  ): MemoryTurn {
    const turn: MemoryTurn = {
      kind: "turn",
      ts: this.now(),
      speaker: (opts.speaker ?? this.current).trim() || "usuario",
      role,
      text,
      ...(opts.channel ? { channel: opts.channel } : {}),
    };
    this.turns.push(turn);
    if (this.turns.length > this.maxTurns) this.turns.shift();
    this._persist(turn);
    if (this.asyncEmbedder) void this._embedAsync(turn);
    return turn;
  }

  /** Aprende un hecho sobre una persona (perfil). */
  remember(speaker: string, key: string, value: string): MemoryFact {
    const fact: MemoryFact = {
      kind: "fact",
      ts: this.now(),
      speaker: speaker.trim() || this.current,
      key: key.trim(),
      value: value.trim(),
    };
    this._indexFact(fact);
    this._persist(fact);
    return fact;
  }

  /** Devuelve el perfil acumulado de una persona (último valor por clave). */
  profile(speaker?: string): Record<string, string> {
    const m = this.facts.get((speaker ?? this.current).trim());
    return m ? Object.fromEntries(m) : {};
  }

  /** Últimos N turnos (opcionalmente de una persona), del más viejo al más nuevo. */
  recent(n = 10, speaker?: string): MemoryTurn[] {
    const src = speaker
      ? this.turns.filter((t) => t.speaker === speaker)
      : this.turns;
    return src.slice(Math.max(0, src.length - n));
  }

  /**
   * recall — Recuperación estilo RAG: devuelve los turnos pasados más
   * relevantes para `query`. Con embedder → coseno; sin él → solapamiento
   * léxico de términos. En ambos casos se añade un pequeño sesgo de recencia.
   */
  recall(query: string, opts: RecallOptions = {}): RecallHit[] {
    const limit = opts.limit ?? 5;
    const minScore = opts.minScore ?? (this.embedder ? 0.05 : 1);
    const pool = opts.speaker
      ? this.turns.filter((t) => t.speaker === opts.speaker)
      : this.turns;
    if (pool.length === 0) return [];

    const hits: RecallHit[] = [];
    if (this.embedder) {
      const q = this.embedder.embed(memNormalize(query));
      const qn = norm(q);
      for (let i = 0; i < pool.length; i++) {
        const turn = pool[i]!;
        const v = this._vec(turn);
        const sim = dot(q, v) / (qn * norm(v));
        const score = sim + 0.0005 * (i / pool.length); // recencia
        if (sim >= minScore) hits.push({ turn, score });
      }
    } else {
      const qset = new Set(tokenize(query));
      if (qset.size === 0) return [];
      for (let i = 0; i < pool.length; i++) {
        const turn = pool[i]!;
        const toks = this._tokens(turn);
        let overlap = 0;
        for (const t of toks) if (qset.has(t)) overlap++;
        const score = overlap + 0.001 * (i / pool.length); // recencia
        if (overlap >= minScore) hits.push({ turn, score });
      }
    }
    hits.sort((a, b) => b.score - a.score);
    return hits.slice(0, limit);
  }

  /** Resumen breve para inyectar como contexto del LLM. */
  buildContext(query: string, opts: RecallOptions = {}): string {
    const hits = this.recall(query, opts);
    if (hits.length === 0) return "";
    const lines = hits
      .slice()
      .sort((a, b) => a.turn.ts - b.turn.ts)
      .map((h) => `${h.turn.role === "user" ? h.turn.speaker : "JarWinX"}: ${h.turn.text}`);
    return lines.join("\n");
  }

  /** Borra TODA la memoria (turnos + perfiles) en RAM y en disco. */
  forget(): void {
    this.turns = [];
    this.facts = new Map();
    this.fs.writeText(this.path, "");
  }

  get size(): number { return this.turns.length; }

  /** ¿Hay recall semántico disponible (embedder asíncrono inyectado)? */
  get semantic(): boolean { return this.asyncEmbedder !== null; }

  /**
   * recallSemantic — Recuperación RAG por similitud vectorial (coseno) usando
   * el embedder asíncrono local. Vectoriza bajo demanda los turnos del pool que
   * aún no tengan vector (acotado). Si no hay embedder asíncrono, cae al recall
   * léxico síncrono.
   */
  async recallSemantic(query: string, opts: RecallOptions = {}): Promise<RecallHit[]> {
    if (!this.asyncEmbedder) return this.recall(query, opts);
    const limit = opts.limit ?? 5;
    const minScore = opts.minScore ?? 0.2;
    let pool = opts.speaker
      ? this.turns.filter((t) => t.speaker === opts.speaker)
      : this.turns;
    if (pool.length === 0) return [];
    // Acota el pool a los más recientes para limitar el coste de vectorizar.
    if (pool.length > 256) pool = pool.slice(pool.length - 256);
    await this._ensureVectors(pool);
    let q: number[];
    try { q = await this.asyncEmbedder.embed(memNormalize(query)); } catch { return this.recall(query, opts); }
    const qn = norm(q);
    const hits: RecallHit[] = [];
    for (let i = 0; i < pool.length; i++) {
      const turn = pool[i]!;
      const v = this.avecCache.get(turn);
      if (!v) continue;
      const sim = dot(q, v) / (qn * norm(v));
      const score = sim + 0.0005 * (i / pool.length);
      if (sim >= minScore) hits.push({ turn, score });
    }
    hits.sort((a, b) => b.score - a.score);
    return hits.slice(0, limit);
  }

  /** Igual que buildContext pero usando recall semántico si está disponible. */
  async buildContextSemantic(query: string, opts: RecallOptions = {}): Promise<string> {
    const hits = this.asyncEmbedder
      ? await this.recallSemantic(query, opts)
      : this.recall(query, opts);
    if (hits.length === 0) return "";
    return hits
      .slice()
      .sort((a, b) => a.turn.ts - b.turn.ts)
      .map((h) => `${h.turn.role === "user" ? h.turn.speaker : "JarWinX"}: ${h.turn.text}`)
      .join("\n");
  }

  // --- internos ---
  private async _embedAsync(turn: MemoryTurn): Promise<void> {
    if (!this.asyncEmbedder || this.avecCache.has(turn)) return;
    try {
      const v = await this.asyncEmbedder.embed(memNormalize(turn.text));
      this.avecCache.set(turn, v);
    } catch {
      /* best-effort: si el embedder falla, ese turno queda sin vector */
    }
  }

  private async _ensureVectors(pool: MemoryTurn[]): Promise<void> {
    const missing = pool.filter((t) => !this.avecCache.has(t));
    if (missing.length === 0) return;
    await Promise.all(missing.map((t) => this._embedAsync(t)));
  }
  private _tokens(t: MemoryTurn): string[] {
    let c = this.tokenCache.get(t);
    if (!c) { c = tokenize(t.text); this.tokenCache.set(t, c); }
    return c;
  }
  private _vec(t: MemoryTurn): number[] {
    let v = this.vecCache.get(t);
    if (!v) { v = this.embedder!.embed(memNormalize(t.text)); this.vecCache.set(t, v); }
    return v;
  }
  private _indexFact(f: MemoryFact): void {
    let m = this.facts.get(f.speaker);
    if (!m) { m = new Map(); this.facts.set(f.speaker, m); }
    m.set(f.key, f.value);
  }
  private _persist(rec: MemoryRecord): void {
    try {
      this.fs.ensureDir(this.path);
      this.fs.appendLine(this.path, JSON.stringify(rec));
    } catch {
      /* memoria best-effort: nunca rompe el turno por un fallo de disco */
    }
  }
}

// --- fs por defecto (node) y ruta por defecto ---
function nodeFs(): MemoryFs {
  // import perezoso para no acoplar el módulo a node en entornos de test.
  const fs = require("node:fs") as typeof import("node:fs");
  const path = require("node:path") as typeof import("node:path");
  return {
    readText(p) { try { return fs.readFileSync(p, "utf8"); } catch { return null; } },
    appendLine(p, line) { fs.appendFileSync(p, line + "\n"); },
    writeText(p, text) { fs.writeFileSync(p, text); },
    ensureDir(p) { fs.mkdirSync(path.dirname(p), { recursive: true }); },
  };
}

function defaultPath(): string {
  const env = process.env["JARWINX_MEMORY_PATH"];
  if (env) return env;
  const state = process.env["JARWINX_STATE_DIR"] ?? "/var/lib/winx/jarwinx";
  return `${state}/memory.jsonl`;
}
