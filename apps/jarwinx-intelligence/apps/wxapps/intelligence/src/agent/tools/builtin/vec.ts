// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Tools de búsqueda semántica (M4.12): `vec.search` (L1/lectura) y `vec.index`
 * (L2/escritura controlada). Delegan en una `VecDB` inyectada. `vec.index`
 * trocea el texto y respeta los filtros de privacidad (M4.14).
 */

import type { ToolDefinition } from "../Tool";
import type { VecDB } from "../../context/VecDB";
import { shouldSkipPath } from "../../context/EmbeddingProvider";

export interface VecToolDeps {
  vecdb: VecDB;
  /** Tamaño de chunk en caracteres. Default 500. */
  chunkSize?: number;
}

/** Trocea un texto en fragmentos de ~chunkSize caracteres por límite de línea. */
export function chunkText(text: string, chunkSize = 500): string[] {
  const chunks: string[] = [];
  let current = "";
  for (const line of text.split("\n")) {
    if (current.length + line.length + 1 > chunkSize && current.length > 0) {
      chunks.push(current.trim());
      current = "";
    }
    current += line + "\n";
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

export function createVecSearchTool(deps: VecToolDeps): ToolDefinition {
  return {
    id: "vec.search",
    description:
      "Búsqueda semántica sobre el índice vectorial. Parámetros: query (string), k (number, default 5).",
    trust: "L1",
    cLevel: "C0",
    requiresConfirmation: false,
    modes: ["explore", "agent", "task_planner", "task_agent"],
    schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Texto de consulta." },
        k: { type: "number", description: "Número de resultados (default 5)." },
      },
      required: ["query"],
    },
    async run(args) {
      const query = String(args["query"] ?? "");
      if (!query) throw new Error("Se requiere 'query'.");
      const k = typeof args["k"] === "number" ? (args["k"] as number) : 5;
      const results = await deps.vecdb.search(query, k);
      return results.map((r) => ({ text: r.chunk.text, score: r.score, documentId: r.chunk.documentId }));
    },
  };
}

export function createVecIndexTool(deps: VecToolDeps): ToolDefinition {
  return {
    id: "vec.index",
    description:
      "Indexa texto en el índice vectorial para búsqueda semántica. " +
      "Parámetros: documentId (string), text (string), path (string opcional para filtros de privacidad).",
    trust: "L2",
    cLevel: "C1",
    requiresConfirmation: "first_time",
    modes: ["agent", "task_agent"],
    schema: {
      type: "object",
      properties: {
        documentId: { type: "string", description: "Identificador del documento." },
        text: { type: "string", description: "Texto a indexar." },
        path: { type: "string", description: "Ruta de origen (para filtros de privacidad)." },
      },
      required: ["documentId", "text"],
    },
    async run(args) {
      const documentId = String(args["documentId"] ?? "");
      const text = String(args["text"] ?? "");
      const path = args["path"] ? String(args["path"]) : undefined;
      if (!documentId || !text) throw new Error("Se requieren 'documentId' y 'text'.");
      if (path && shouldSkipPath(path)) {
        return { indexed: 0, skipped: true, reason: "ruta excluida por privacidad (M4.14)" };
      }
      const chunks = chunkText(text, deps.chunkSize);
      const items = chunks.map((c, i) => ({ id: `${documentId}#${i}`, documentId, text: c }));
      const result = await deps.vecdb.indexBatch(items);
      return { indexed: result.length, documentId };
    },
  };
}

export function createVecTools(deps: VecToolDeps): ToolDefinition[] {
  return [createVecSearchTool(deps), createVecIndexTool(deps)];
}
