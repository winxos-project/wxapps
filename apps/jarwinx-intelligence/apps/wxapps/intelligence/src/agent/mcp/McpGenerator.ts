// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import type { LlmClient, LlmMessage } from "../providers/LlmClient";
import { LlmClientError } from "../providers/LlmClient";

// ── Tipos públicos ────────────────────────────────────────────────────────────

export interface ToolSchema {
  /** Identificador único en formato "dynamic.<nombre>". */
  id: string;
  /** Descripción de lo que hace la tool. */
  description: string;
  /** Parámetros que acepta la tool. */
  parameters: Record<string, { type: string; description: string; required?: boolean }>;
  /**
   * Descripción en lenguaje natural de la lógica que debe implementar.
   * El LLM genera el código TypeScript a partir de este campo.
   */
  logicDescription: string;
}

export interface GeneratedTool {
  schema: ToolSchema;
  /** Código TypeScript generado (listo para validar en WorkerSandbox). */
  sourceCode: string;
  generatedAt: Date;
}

// ── Prompt del sistema ────────────────────────────────────────────────────────

const SYSTEM_PROMPT = `\
Eres un generador de código TypeScript para el ecosistema WinX OS JR.
Tu tarea es implementar una herramienta MCP (Model Context Protocol) compatible con WinX OS JR.

El módulo DEBE exportar exactamente estas dos funciones:

\`\`\`typescript
export function listTools(): {
  id: string;
  description: string;
  dynamic: boolean;
  schema: { type: "object"; properties: Record<string, { type: string; description?: string }>; required?: string[] };
}[] { ... }

export async function invokeTool(
  id: string,
  args: Record<string, unknown>
): Promise<unknown> { ... }
\`\`\`

RESTRICCIONES DE SEGURIDAD (obligatorias — el código será rechazado si las infringe):
- NO usar fetch(), XMLHttpRequest, WebSocket ni ningún acceso a red.
- NO usar process.exit(), process.kill(), Deno.exit() ni similares.
- NO usar eval(), new Function() ni ejecución dinámica de código.
- NO acceder a /etc/, /proc/, /sys/, /root/, /run/winx/.
- Solo computación pura o manipulación de strings/arrays.

Responde ÚNICAMENTE con el bloque de código TypeScript. Usa \`\`\`typescript ... \`\`\`.`;

// ── McpGenerator ─────────────────────────────────────────────────────────────

/**
 * Genera código TypeScript de herramientas MCP usando el LLM local.
 *
 * Flujo:
 *   ToolSchema → [prompt al LLM] → bloque de código → validación estática → GeneratedTool
 *
 * En modo mock (WINX_DEV_MOCK=1 o modelId="mock-react-v1"):
 *   Genera código directamente desde el schema sin invocar el LLM.
 */
export class McpGenerator {
  constructor(private readonly llm: LlmClient) {}

  async generate(schema: ToolSchema): Promise<GeneratedTool> {
    let sourceCode: string;

    if (this.isMockMode()) {
      sourceCode = generateMockCode(schema);
    } else {
      sourceCode = await this.generateViaLlm(schema);
    }

    validateCodeSafety(sourceCode, schema.id);

    return { schema, sourceCode, generatedAt: new Date() };
  }

  // ── Privados ───────────────────────────────────────────────────────────────

  private isMockMode(): boolean {
    return (
      this.llm.modelId === "mock-react-v1" ||
      (typeof process !== "undefined" && process.env?.["WINX_DEV_MOCK"] === "1")
    );
  }

  private async generateViaLlm(schema: ToolSchema): Promise<string> {
    const messages: LlmMessage[] = [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: buildUserPrompt(schema) },
    ];

    let raw: string;
    try {
      raw = await this.llm.complete({ messages });
    } catch (err) {
      throw new LlmClientError(
        `McpGenerator: fallo al generar código para '${schema.id}'`,
        err
      );
    }

    const code = extractCodeBlock(raw);
    if (!code) {
      throw new LlmClientError(
        `McpGenerator: el LLM no devolvió un bloque de código para '${schema.id}'`
      );
    }
    return code;
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function buildUserPrompt(schema: ToolSchema): string {
  const params = Object.entries(schema.parameters)
    .map(
      ([name, p]) =>
        `  - ${name} (${p.type}${p.required ? ", requerido" : ", opcional"}): ${p.description}`
    )
    .join("\n");

  return `Implementa la siguiente herramienta MCP:

ID: ${schema.id}
Descripción: ${schema.description}
Parámetros:
${params || "  (ninguno)"}
Lógica: ${schema.logicDescription}`;
}

/** Extrae el primer bloque \`\`\`typescript ... \`\`\` o \`\`\` ... \`\`\` del texto. */
function extractCodeBlock(text: string): string | null {
  const ts = text.match(/```typescript\s*([\s\S]+?)```/);
  const tsCode = ts?.[1];
  if (tsCode !== undefined) return tsCode.trim();
  const any = text.match(/```\s*([\s\S]+?)```/);
  const anyCode = any?.[1];
  if (anyCode !== undefined) return anyCode.trim();
  return null;
}

/**
 * Validación estática de seguridad. No reemplaza al sandbox, pero filtra
 * patrones obviamente peligrosos antes de llegar a WorkerSandbox.
 */
function validateCodeSafety(code: string, toolId: string): void {
  const BLOCKED: Array<[RegExp, string]> = [
    [/\beval\s*\(/g, "eval()"],
    [/new\s+Function\s*\(/g, "new Function()"],
    [/process\.(exit|kill)\s*\(/g, "process.exit/kill"],
    [/\bDeno\.(exit|run)\s*\(/g, "Deno.exit/run"],
    [/\/etc\/|\/proc\/|\/sys\/|\/root\/|\/run\/winx\//g, "ruta de sistema bloqueada"],
    [/\brequire\s*\(\s*['"][/\\]/g, "require con ruta absoluta"],
    [/\bnew\s+WebSocket\s*\(/g, "WebSocket (sin acceso a red)"],
    [/\bXMLHttpRequest\b/g, "XMLHttpRequest (sin acceso a red)"],
    [/\bfetch\s*\(/g, "fetch() (sin acceso a red)"],
  ];

  for (const [pattern, label] of BLOCKED) {
    if (pattern.test(code)) {
      throw new Error(
        `McpGenerator: código generado para '${toolId}' contiene patrón inseguro: ${label}`
      );
    }
  }
}

/**
 * Genera código TypeScript directamente desde el schema, sin invocar el LLM.
 * Se usa en modo mock o test para garantizar código válido y predecible.
 */
function generateMockCode(schema: ToolSchema): string {
  const propsList = Object.entries(schema.parameters)
    .map(([k, v]) => `        ${k}: { type: "${v.type}", description: "${v.description}" }`)
    .join(",\n");

  const required = Object.entries(schema.parameters)
    .filter(([, v]) => v.required)
    .map(([k]) => `"${k}"`);

  const requiredStr =
    required.length > 0 ? `, required: [${required.join(", ")}]` : "";

  const argDestructure = Object.keys(schema.parameters)
    .map((k) => `const ${k} = args["${k}"];`)
    .join("\n    ");

  return `\
// Auto-generado por McpGenerator (modo mock)
// Tool: ${schema.id}

export function listTools() {
  return [
    {
      id: "${schema.id}",
      description: "${schema.description}",
      dynamic: true,
      schema: {
        type: "object",
        properties: {
${propsList}
        }${requiredStr}
      },
    },
  ];
}

export async function invokeTool(
  id: string,
  args: Record<string, unknown>
): Promise<unknown> {
  if (id !== "${schema.id}") throw new Error(\`Tool desconocida: \${id}\`);
  ${argDestructure}
  // Lógica: ${schema.logicDescription}
  return {
    tool: "${schema.id}",
    args,
    result: \`[mock] Ejecutado: ${schema.description}\`,
    timestamp: new Date().toISOString(),
  };
}
`;
}
