// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import type { AkiToolId, AkiToolMeta } from "@winx/aki";
import type { GeneratedTool } from "./McpGenerator";

// ── Tipos públicos ────────────────────────────────────────────────────────────

export type DynamicHandler = (args: Record<string, unknown>) => Promise<unknown>;

export interface SandboxedTool {
  meta: AkiToolMeta;
  handler: DynamicHandler;
}

export interface SandboxResult {
  success: boolean;
  tools: SandboxedTool[];
  error?: string;
}

// ── WorkerSandbox ─────────────────────────────────────────────────────────────

/**
 * WorkerSandbox — ejecuta y valida código MCP generado en un entorno aislado.
 *
 * Modo nativo (WinX OS JR): lanza un Bun Worker thread con el código TypeScript;
 * el Worker corre en un namespace separado con seccomp aplicado.
 *
 * Modo mock / web / test: analiza el schema estáticamente y genera handlers
 * en proceso sin ejecutar el código generado (seguro para CI y desarrollo).
 */
export class WorkerSandbox {
  /**
   * Valida el código generado y extrae las tools que expone.
   * En modo nativo real ejecuta el código en un Worker para obtener los metadatos.
   * En modo mock construye los metadatos directamente desde el ToolSchema.
   */
  async validate(generated: GeneratedTool): Promise<SandboxResult> {
    if (isNativeRuntime()) {
      return this.validateNative(generated);
    }
    return this.validateMock(generated);
  }

  /**
   * Crea el handler de ejecución para una tool ya validada.
   * En modo nativo, cada invocación lanza un Worker efímero.
   * En modo mock, devuelve datos simulados coherentes con el schema.
   */
  createHandler(generated: GeneratedTool, toolId: string): DynamicHandler {
    if (isNativeRuntime()) {
      return this.buildNativeHandler(generated, toolId);
    }
    return this.buildMockHandler(generated, toolId);
  }

  // ── Modo nativo (WinX OS JR / Bun Workers) ──────────────────────────────────

  private async validateNative(generated: GeneratedTool): Promise<SandboxResult> {
    // M1: AST validation before executing any generated code
    const astCheck = await astValidate(generated.sourceCode);
    if (!astCheck.ok) {
      return { success: false, tools: [], error: `AST validation failed: ${astCheck.reason}` };
    }

    try {
      const blob = new Blob([generated.sourceCode], { type: "text/typescript" });
      const url = URL.createObjectURL(blob);
      const worker = new Worker(url, { type: "module" });

      const rawTools = await raceWithTimeout<AkiToolMeta[]>(
        (resolve, reject) => {
          worker.postMessage({ action: "listTools" });
          worker.onmessage = (e: MessageEvent<{ tools?: AkiToolMeta[]; error?: string }>) => {
            if (e.data.error) reject(new Error(e.data.error));
            else resolve(e.data.tools ?? []);
          };
          worker.onerror = (e: ErrorEvent) => reject(new Error(e.message));
        },
        5_000,
        "Timeout al inspeccionar tools en el sandbox"
      );

      worker.terminate();
      URL.revokeObjectURL(url);

      const tools: SandboxedTool[] = rawTools.map((meta) => ({
        meta,
        handler: this.buildNativeHandler(generated, meta.id as string),
      }));

      return { success: true, tools };
    } catch (err) {
      return { success: false, tools: [], error: String(err) };
    }
  }

  private buildNativeHandler(generated: GeneratedTool, toolId: string): DynamicHandler {
    return async (args: Record<string, unknown>): Promise<unknown> => {
      const blob = new Blob([generated.sourceCode], { type: "text/typescript" });
      const url = URL.createObjectURL(blob);
      const worker = new Worker(url, { type: "module" });

      try {
        return await raceWithTimeout<unknown>(
          (resolve, reject) => {
            worker.postMessage({ action: "invokeTool", toolId, args });
            worker.onmessage = (e: MessageEvent<{ result?: unknown; error?: string }>) => {
              if (e.data.error) reject(new Error(e.data.error));
              else resolve(e.data.result);
            };
            worker.onerror = (e: ErrorEvent) => reject(new Error(e.message));
          },
          10_000,
          `Timeout ejecutando tool '${toolId}'`
        );
      } finally {
        worker.terminate();
        URL.revokeObjectURL(url);
      }
    };
  }

  // ── Modo mock (dev / test / web) ─────────────────────────────────────────

  private validateMock(generated: GeneratedTool): SandboxResult {
    const { schema } = generated;

    const meta: AkiToolMeta = {
      id: schema.id as AkiToolId,
      description: schema.description,
      dynamic: true,
      schema: {
        type: "object",
        properties: Object.fromEntries(
          Object.entries(schema.parameters).map(([k, v]) => [
            k,
            { type: v.type, description: v.description },
          ])
        ),
        required: Object.entries(schema.parameters)
          .filter(([, v]) => v.required)
          .map(([k]) => k),
      },
    };

    return {
      success: true,
      tools: [{ meta, handler: this.buildMockHandler(generated, schema.id) }],
    };
  }

  private buildMockHandler(generated: GeneratedTool, toolId: string): DynamicHandler {
    const { schema } = generated;
    return async (args: Record<string, unknown>): Promise<unknown> => ({
      tool: toolId,
      args,
      result: `[mock] ${schema.description}`,
      timestamp: new Date().toISOString(),
    });
  }
}

// ── AST Validation (M1) ───────────────────────────────────────────────────────

/** Callees always forbidden in generated L3 code. */
const AST_BLACKLIST = [
  "eval",
  "Function",
  "require",
  "importScripts",
  "__import__",
  "execSync",
  "spawnSync",
  "execFileSync",
];

interface AstCheckResult {
  ok: boolean;
  reason?: string;
}

/**
 * Valida el código TypeScript generado antes de ejecutarlo en el Worker.
 *
 * Estrategia (sin dependencia obligatoria):
 * 1. Intenta parsear con `acorn` (MIT) si está disponible.
 * 2. Fallback: análisis léxico con regex (menos preciso pero siempre disponible).
 *
 * Detecta llamadas a callees prohibidos (eval, Function, require, ...).
 */
async function astValidate(sourceCode: string): Promise<AstCheckResult> {
  // Try acorn (MIT) if available. Specifier en variable: dep OPCIONAL (no en
  // node_modules del workspace) → tsc NO debe resolverla estáticamente (§11);
  // en runtime import() la carga si existe, si no cae al regex de abajo.
  try {
    const acornSpecifier = "acorn";
    // biome-ignore lint/suspicious/noExplicitAny: optional dynamic import
    const acorn = await import(/* @vite-ignore */ acornSpecifier) as any;
    const ast = acorn.parse(sourceCode, {
      ecmaVersion: 2022,
      sourceType: "module",
    });
    const issues = walkAstForBlacklist(ast);
    if (issues.length > 0) {
      return { ok: false, reason: `Forbidden call(s): ${issues.join(", ")}` };
    }
    return { ok: true };
  } catch {
    // acorn unavailable or parse error — fall through to regex check
  }

  // Regex-based heuristic fallback
  for (const callee of AST_BLACKLIST) {
    // Match callee( or callee ` to catch tagged template
    const re = new RegExp(`\\b${callee}\\s*(?:\\(|\`)`, "g");
    if (re.test(sourceCode)) {
      return { ok: false, reason: `Forbidden identifier: ${callee}` };
    }
  }

  // Reject dynamic import of non-whitelisted modules
  const dynImport = /import\s*\(\s*(?!["']@winx\/|["']\.\/|["']\.\.\/)/.test(sourceCode);
  if (dynImport) {
    return { ok: false, reason: "Dynamic import of external module not allowed in L3 code" };
  }

  return { ok: true };
}

function walkAstForBlacklist(node: Record<string, unknown>): string[] {
  const violations: string[] = [];
  if (!node || typeof node !== "object") return violations;

  if (node["type"] === "CallExpression") {
    const callee = node["callee"] as Record<string, unknown> | undefined;
    const name =
      callee?.["type"] === "Identifier"
        ? (callee["name"] as string)
        : callee?.["type"] === "MemberExpression"
        ? String((callee["property"] as Record<string, unknown>)?.["name"] ?? "")
        : "";
    if (name && AST_BLACKLIST.includes(name)) {
      violations.push(name);
    }
  }

  for (const val of Object.values(node)) {
    if (Array.isArray(val)) {
      for (const child of val) violations.push(...walkAstForBlacklist(child as Record<string, unknown>));
    } else if (val && typeof val === "object") {
      violations.push(...walkAstForBlacklist(val as Record<string, unknown>));
    }
  }

  return violations;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function isNativeRuntime(): boolean {
  return (
    typeof process !== "undefined" &&
    "winxRuntime" in process &&
    process.env?.["WINX_DEV_MOCK"] !== "1"
  );
}

function raceWithTimeout<T>(
  executor: (resolve: (v: T) => void, reject: (e: Error) => void) => void,
  ms: number,
  timeoutMsg: string
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(timeoutMsg)), ms);
    executor(
      (v) => { clearTimeout(timer); resolve(v); },
      (e) => { clearTimeout(timer); reject(e); }
    );
  });
}
