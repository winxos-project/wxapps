// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * Store<T> — Abstracción de persistencia genérica con backend pluggable (M0.2).
 *
 * Permite que ConversationStore, FeedbackStore, KnowledgeStore y futuros
 * stores compartan un único modelo de persistencia sin reescribir consumidores:
 *
 *     const store = new MemoryStore<Conversation>();
 *     // o
 *     const store = new FsStore<Conversation>({ aki, basePath: "~/Documents/intelligence/conversations" });
 *
 *     await store.set("session-1", { ... });
 *     const all = await store.list();
 *
 * En M1 cada Store concreto envolverá una instancia de `Store<T>` decidiendo
 * el backend según `WINX_DEV_MOCK` o disponibilidad de AKI. Hasta entonces,
 * los stores existentes siguen funcionando idénticos; esta API es aditiva.
 */

/** Backend pluggable: contrato mínimo CRUD basado en clave. */
export interface Store<T> {
  /** Devuelve el valor asociado a `key` o `null` si no existe. */
  get(key: string): Promise<T | null>;
  /** Persiste (sobrescribe) el valor para `key`. */
  set(key: string, value: T): Promise<void>;
  /** Elimina la entrada `key`. No falla si no existe. */
  delete(key: string): Promise<void>;
  /** Lista todas las claves persistidas. */
  keys(): Promise<string[]>;
  /** Lista todos los valores persistidos. */
  list(): Promise<T[]>;
}

// ── Backend en memoria ────────────────────────────────────────────────────────

/** Implementación in-memory (modo mock, tests). */
export class MemoryStore<T> implements Store<T> {
  private readonly data: Map<string, T> = new Map();

  async get(key: string): Promise<T | null> {
    return this.data.get(key) ?? null;
  }
  async set(key: string, value: T): Promise<void> {
    this.data.set(key, value);
  }
  async delete(key: string): Promise<void> {
    this.data.delete(key);
  }
  async keys(): Promise<string[]> {
    return Array.from(this.data.keys());
  }
  async list(): Promise<T[]> {
    return Array.from(this.data.values());
  }
}

// ── Backend FS via AKI ────────────────────────────────────────────────────────

interface AkiLike {
  invoke(tool: string, args: Record<string, unknown>): Promise<unknown>;
}

export interface FsStoreOptions {
  /** Cliente AKI con permisos `fs.read`, `fs.write`, `fs.list`. */
  aki: AkiLike;
  /** Directorio base (ej: "~/Documents/intelligence/conversations"). */
  basePath: string;
  /** Sufijo de fichero. Default: ".json". */
  extension?: string;
}

/**
 * Backend respaldado por FS via AKI. Cada entrada se serializa como un fichero
 * `<basePath>/<key>.json` (escritura "best-effort", no falla si AKI rechaza).
 * Mantiene caché en memoria como verdad operativa.
 */
export class FsStore<T> implements Store<T> {
  private readonly cache: Map<string, T> = new Map();
  private readonly aki: AkiLike;
  private readonly basePath: string;
  private readonly ext: string;

  constructor(opts: FsStoreOptions) {
    this.aki = opts.aki;
    this.basePath = opts.basePath.replace(/\/+$/, "");
    this.ext = opts.extension ?? ".json";
  }

  private pathFor(key: string): string {
    // sanitiza claves: solo [a-zA-Z0-9._-]
    const safe = key.replace(/[^a-zA-Z0-9._-]/g, "_");
    return `${this.basePath}/${safe}${this.ext}`;
  }

  async get(key: string): Promise<T | null> {
    const cached = this.cache.get(key);
    if (cached !== undefined) return cached;
    try {
      const raw = (await this.aki.invoke("fs.read", {
        path: this.pathFor(key),
        encoding: "utf-8",
      })) as { content?: string } | string;
      const content = typeof raw === "string" ? raw : raw.content;
      if (content === undefined) return null;
      const value = JSON.parse(content) as T;
      this.cache.set(key, value);
      return value;
    } catch {
      return null;
    }
  }

  async set(key: string, value: T): Promise<void> {
    this.cache.set(key, value);
    try {
      await this.aki.invoke("fs.write", {
        path: this.pathFor(key),
        content: JSON.stringify(value, null, 2),
        encoding: "utf-8",
      });
    } catch {
      // best-effort
    }
  }

  async delete(key: string): Promise<void> {
    this.cache.delete(key);
    try {
      await this.aki.invoke("fs.delete_file", { path: this.pathFor(key) });
    } catch {
      // best-effort
    }
  }

  async keys(): Promise<string[]> {
    try {
      const result = (await this.aki.invoke("fs.list", {
        path: this.basePath,
      })) as { entries?: Array<{ name: string; type: string }> };
      const entries = result.entries ?? [];
      return entries
        .filter((e) => e.type === "file" && e.name.endsWith(this.ext))
        .map((e) => e.name.slice(0, -this.ext.length));
    } catch {
      return Array.from(this.cache.keys());
    }
  }

  async list(): Promise<T[]> {
    const ks = await this.keys();
    const out: T[] = [];
    for (const k of ks) {
      const v = await this.get(k);
      if (v !== null) out.push(v);
    }
    return out;
  }
}
