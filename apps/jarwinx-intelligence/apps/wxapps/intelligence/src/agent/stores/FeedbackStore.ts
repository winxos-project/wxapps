// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * FeedbackStore — Persistencia de valoraciones del usuario por respuesta.
 *
 * Cada entrada de feedback se añade como línea JSON a:
 *   ~/Documents/intelligence/feedback.jsonl
 *
 * El formato JSONL permite añadir entradas de forma atómica sin leer
 * el fichero completo. Al listar, se carga y parsea línea a línea.
 */

export interface FeedbackEntry {
  id: string;
  messageId: string;
  /** Valoración del usuario. */
  rating: "up" | "down";
  /** Contenido breve de la respuesta valorada (primeros 120 chars). */
  contentSnippet: string;
  createdAt: string; // ISO 8601
}

const FEEDBACK_PATH = "~/Documents/intelligence/feedback.jsonl";

export class FeedbackStore {
  private memory: FeedbackEntry[] = [];
  private aki: { invoke: (tool: string, args: Record<string, unknown>) => Promise<unknown> } | null;

  constructor(
    aki: { invoke: (tool: string, args: Record<string, unknown>) => Promise<unknown> } | null = null
  ) {
    this.aki = aki;
  }

  /**
   * Registra una valoración del usuario.
   * Si no hay AKI disponible, la guarda solo en memoria.
   */
  async submit(
    messageId: string,
    rating: "up" | "down",
    contentSnippet: string
  ): Promise<FeedbackEntry> {
    const entry: FeedbackEntry = {
      id: `fb-${Date.now()}-${Math.floor(Math.random() * 1e5)}`,
      messageId,
      rating,
      contentSnippet: contentSnippet.slice(0, 120),
      createdAt: new Date().toISOString(),
    };

    this.memory.push(entry);

    if (this.aki) {
      try {
        // Leer el fichero actual + añadir la nueva línea
        let existing = "";
        try {
          const result = await this.aki.invoke("fs.read", {
            path: FEEDBACK_PATH,
            encoding: "utf-8",
          }) as { content: string };
          existing = result.content;
        } catch {
          // El fichero no existe todavía — se crea
        }

        const newLine = JSON.stringify(entry);
        const updated = existing ? `${existing}\n${newLine}` : newLine;

        await this.aki.invoke("fs.write", {
          path: FEEDBACK_PATH,
          content: updated,
          encoding: "utf-8",
        });
      } catch {
        // Best-effort — el fallo no impide registrar el feedback en memoria
      }
    }

    return entry;
  }

  /**
   * Carga todas las entradas de feedback desde disco.
   * Combina las entradas en disco con las que están solo en memoria.
   */
  async list(): Promise<FeedbackEntry[]> {
    if (!this.aki) return [...this.memory];

    const diskEntries: FeedbackEntry[] = [];
    try {
      const result = await this.aki.invoke("fs.read", {
        path: FEEDBACK_PATH,
        encoding: "utf-8",
      }) as { content: string };

      for (const line of result.content.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          diskEntries.push(JSON.parse(trimmed) as FeedbackEntry);
        } catch {
          // Línea malformada — ignorar
        }
      }
    } catch {
      // Fichero no existe aún
    }

    // Merge: disco + los que están en memoria pero no en disco
    const diskIds = new Set(diskEntries.map((e) => e.id));
    const memOnly = this.memory.filter((e) => !diskIds.has(e.id));
    return [...diskEntries, ...memOnly].sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt)
    );
  }

  get count(): number {
    return this.memory.length;
  }
}
