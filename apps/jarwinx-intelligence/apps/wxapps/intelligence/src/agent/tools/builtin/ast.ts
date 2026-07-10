// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Tools de análisis de código (M4.7): `ast.outline`, `ast.definition` y
 * `ast.references`. Operan sobre un `AstIndex` inyectado. Si el fichero no está
 * indexado y se proporciona `readFile`, se indexa al vuelo (lectura L1).
 */

import type { ToolDefinition } from "../Tool";
import type { AstIndex } from "../../context/AstIndex";

export interface AstToolDeps {
  astIndex: AstIndex;
  /** Lectura de fichero (L1) para indexar al vuelo si no está en el índice. */
  readFile?: (path: string) => Promise<string>;
}

async function ensureIndexed(deps: AstToolDeps, path: string): Promise<void> {
  if (deps.astIndex.definitions(path).length > 0) return;
  if (deps.astIndex.indexedPaths().includes(path)) return;
  if (deps.readFile) {
    const code = await deps.readFile(path);
    deps.astIndex.index(path, code);
  }
}

export function createAstOutlineTool(deps: AstToolDeps): ToolDefinition {
  return {
    id: "ast.outline",
    description:
      "Devuelve el esquema (símbolos top-level ordenados) de un fichero de código. Parámetro: path (string).",
    trust: "L1",
    cLevel: "C0",
    requiresConfirmation: false,
    modes: ["explore", "agent", "task_planner", "task_agent"],
    schema: {
      type: "object",
      properties: { path: { type: "string", description: "Ruta del fichero." } },
      required: ["path"],
    },
    async run(args) {
      const path = String(args["path"] ?? "");
      await ensureIndexed(deps, path);
      return deps.astIndex.outline(path);
    },
  };
}

export function createAstDefinitionTool(deps: AstToolDeps): ToolDefinition {
  return {
    id: "ast.definition",
    description:
      "Lista las definiciones de símbolos (funciones, clases, tipos…) de un fichero. Parámetro: path (string).",
    trust: "L1",
    cLevel: "C0",
    requiresConfirmation: false,
    modes: ["explore", "agent", "task_planner", "task_agent"],
    schema: {
      type: "object",
      properties: { path: { type: "string", description: "Ruta del fichero." } },
      required: ["path"],
    },
    async run(args) {
      const path = String(args["path"] ?? "");
      await ensureIndexed(deps, path);
      return deps.astIndex.definitions(path);
    },
  };
}

export function createAstReferencesTool(deps: AstToolDeps): ToolDefinition {
  return {
    id: "ast.references",
    description:
      "Busca las referencias a un símbolo en todos los ficheros indexados. Parámetro: symbol (string).",
    trust: "L1",
    cLevel: "C0",
    requiresConfirmation: false,
    modes: ["explore", "agent", "task_planner", "task_agent"],
    schema: {
      type: "object",
      properties: { symbol: { type: "string", description: "Nombre del símbolo." } },
      required: ["symbol"],
    },
    async run(args) {
      const symbol = String(args["symbol"] ?? "");
      if (!symbol) throw new Error("Se requiere 'symbol'.");
      return deps.astIndex.references(symbol);
    },
  };
}

export function createAstTools(deps: AstToolDeps): ToolDefinition[] {
  return [
    createAstOutlineTool(deps),
    createAstDefinitionTool(deps),
    createAstReferencesTool(deps),
  ];
}
