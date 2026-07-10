// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * ToolEvaluator — Pipeline de evaluación estática de tools MCP generadas.
 *
 * Realiza análisis estático del código fuente TypeScript de una tool antes
 * de permitir su aprobación, produciendo:
 *   - Una puntuación 0–100
 *   - Una lista de problemas encontrados
 *   - Un booleano `passed` (score ≥ 60 y sin bloqueantes de seguridad)
 *
 * No se ejecuta código; es 100% estático (regex + heurísticas).
 */

export interface ToolEvaluationChecks {
  /** No contiene patrones peligrosos (eval, Function, exec...). */
  hasSecurity: boolean;
  /** Exporta `listTools()` con la firma correcta. */
  hasListTools: boolean;
  /** Exporta `invokeTool()` con la firma correcta. */
  hasInvokeTool: boolean;
  /** Maneja errores con try/catch o Promise.catch. */
  hasErrorHandling: boolean;
  /** Tiene comentarios JSDoc o de bloque. */
  hasDocstring: boolean;
  /** Tiene typing de parámetros (no usa `any` en signature). */
  hasTypedParams: boolean;
  /** Tamaño razonable: entre 10 y 500 líneas. */
  hasReasonableSize: boolean;
}

export interface ToolEvaluationResult {
  toolId: string;
  /** Puntuación 0–100 basada en el peso de cada check. */
  score: number;
  checks: ToolEvaluationChecks;
  /** Lista de advertencias/problemas no bloqueantes. */
  warnings: string[];
  /** Lista de errores bloqueantes (siempre marcan `passed = false`). */
  errors: string[];
  /**
   * True si la tool pasa la evaluación mínima:
   *   - score ≥ 60
   *   - sin errores bloqueantes
   */
  passed: boolean;
}

// ── Pesos de cada check para el cálculo de la puntuación ────────────────────

const WEIGHTS: Record<keyof ToolEvaluationChecks, number> = {
  hasSecurity: 30,      // bloqueante si falla
  hasListTools: 20,     // bloqueante si falla
  hasInvokeTool: 20,    // bloqueante si falla
  hasErrorHandling: 10,
  hasDocstring: 5,
  hasTypedParams: 10,
  hasReasonableSize: 5,
};

// ── Patrones de seguridad prohibidos ─────────────────────────────────────────

const FORBIDDEN_PATTERNS: { pattern: RegExp; description: string }[] = [
  { pattern: /\beval\s*\(/, description: "Uso de eval()" },
  { pattern: /new\s+Function\s*\(/, description: "Uso de new Function()" },
  { pattern: /\bexec\s*\(/, description: "Uso de exec()" },
  { pattern: /child_process/, description: "Importación de child_process" },
  { pattern: /require\s*\(\s*['"]child_process['"]/, description: "require('child_process')" },
  { pattern: /\bprocess\.exit\b/, description: "Uso de process.exit()" },
  { pattern: /fs\.unlinkSync|fs\.rmSync|fs\.rmdirSync/, description: "Operaciones de borrado sincrónicas" },
  { pattern: /\b__proto__\b/, description: "Acceso a __proto__" },
  { pattern: /constructor\s*\[\s*['"]prototype['"]\s*\]/, description: "Prototype pollution" },
];

// ── ToolEvaluator ─────────────────────────────────────────────────────────────

export class ToolEvaluator {
  /**
   * Evalúa el código fuente de una tool MCP generada.
   * @param toolId     Identificador de la tool (para el informe)
   * @param sourceCode Código TypeScript generado por McpGenerator
   */
  evaluate(toolId: string, sourceCode: string): ToolEvaluationResult {
    const warnings: string[] = [];
    const errors: string[] = [];

    // ── Check: Seguridad ──────────────────────────────────────────────────────
    const forbiddenFound: string[] = [];
    for (const { pattern, description } of FORBIDDEN_PATTERNS) {
      if (pattern.test(sourceCode)) {
        forbiddenFound.push(description);
      }
    }
    const hasSecurity = forbiddenFound.length === 0;
    if (!hasSecurity) {
      for (const f of forbiddenFound) {
        errors.push(`Patrón prohibido: ${f}`);
      }
    }

    // ── Check: listTools() exportada ──────────────────────────────────────────
    const hasListTools =
      /export\s+(function|const)\s+listTools\b/.test(sourceCode) ||
      /export\s+\{[^}]*listTools[^}]*\}/.test(sourceCode);
    if (!hasListTools) {
      errors.push("Falta la exportación `listTools()`");
    }

    // ── Check: invokeTool() exportada ─────────────────────────────────────────
    const hasInvokeTool =
      /export\s+(async\s+)?(function|const)\s+invokeTool\b/.test(sourceCode) ||
      /export\s+\{[^}]*invokeTool[^}]*\}/.test(sourceCode);
    if (!hasInvokeTool) {
      errors.push("Falta la exportación `invokeTool()`");
    }

    // ── Check: manejo de errores ──────────────────────────────────────────────
    const hasErrorHandling =
      /try\s*\{/.test(sourceCode) ||
      /\.catch\s*\(/.test(sourceCode) ||
      /catch\s*\(/.test(sourceCode);
    if (!hasErrorHandling) {
      warnings.push("Sin manejo explícito de errores (try/catch o .catch)");
    }

    // ── Check: docstrings ─────────────────────────────────────────────────────
    const hasDocstring = /\/\*\*[\s\S]*?\*\//.test(sourceCode) || /\/\/[^\n]{10,}/.test(sourceCode);
    if (!hasDocstring) {
      warnings.push("Sin documentación JSDoc ni comentarios descriptivos");
    }

    // ── Check: tipado de parámetros ───────────────────────────────────────────
    const hasAnyKeyword = /:\s*any\b/.test(sourceCode);
    const hasTypedParams =
      /args:\s*Record<string,\s*unknown>/.test(sourceCode) ||
      /args:\s*\{[^}]+\}/.test(sourceCode) ||
      (!hasAnyKeyword && /:\s*(string|number|boolean|Record|object)\b/.test(sourceCode));
    if (!hasTypedParams) {
      warnings.push("Parámetros sin tipado explícito o con tipo `any`");
    }

    // ── Check: tamaño razonable ───────────────────────────────────────────────
    const lineCount = sourceCode.split("\n").length;
    const hasReasonableSize = lineCount >= 10 && lineCount <= 500;
    if (!hasReasonableSize) {
      if (lineCount < 10) warnings.push(`Código muy corto (${lineCount} líneas)`);
      else warnings.push(`Código excesivamente largo (${lineCount} líneas)`);
    }

    // ── Calcular puntuación ───────────────────────────────────────────────────
    const checks: ToolEvaluationChecks = {
      hasSecurity,
      hasListTools,
      hasInvokeTool,
      hasErrorHandling,
      hasDocstring,
      hasTypedParams,
      hasReasonableSize,
    };

    let score = 0;
    for (const [key, value] of Object.entries(checks)) {
      if (value) score += WEIGHTS[key as keyof ToolEvaluationChecks];
    }

    // Los errores bloqueantes reducen la puntuación a 0 si la seguridad falla
    if (!hasSecurity) score = 0;

    const passed = errors.length === 0 && score >= 60;

    return { toolId, score, checks, warnings, errors, passed };
  }

  /**
   * Genera un resumen legible del resultado de evaluación para el log del agente.
   */
  summarize(result: ToolEvaluationResult): string {
    const status = result.passed ? "✓ APROBADA" : "✗ RECHAZADA";
    const lines = [`Tool ${result.toolId}: ${status} (score: ${result.score}/100)`];
    if (result.errors.length > 0) {
      lines.push("  Errores: " + result.errors.join("; "));
    }
    if (result.warnings.length > 0) {
      lines.push("  Avisos: " + result.warnings.join("; "));
    }
    return lines.join("\n");
  }
}
