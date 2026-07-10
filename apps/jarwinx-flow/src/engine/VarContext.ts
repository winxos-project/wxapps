// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

export interface VarContext {
  vars: Record<string, unknown>;
  lastResult: unknown;
  lastError: string | null;
}

export function createContext(): VarContext {
  return { vars: {}, lastResult: null, lastError: null };
}

/**
 * Replaces {{key}} and {{nested.path}} placeholders.
 * Supports: {{lastResult}}, {{lastError}}, {{vars.name}}.
 */
export function interpolate(text: string, ctx: VarContext): string {
  return text.replace(/\{\{([^}]+)\}\}/g, (match, expr: string) => {
    const parts = expr.trim().split(".");
    let value: unknown = ctx;
    for (const part of parts) {
      if (value !== null && value !== undefined && typeof value === "object") {
        value = (value as Record<string, unknown>)[part];
      } else {
        return match;
      }
    }
    return value !== undefined && value !== null ? String(value) : match;
  });
}

/**
 * Evaluates a simple condition string after template substitution.
 * Supports: `expr === "value"`, `expr !== "value"`, `expr > 0`, etc.
 * Returns true when the condition holds; true by default if unparseable.
 */
export function evalCondition(condition: string, ctx: VarContext): boolean {
  const resolved = interpolate(condition, ctx);
  const m = resolved.match(/^(.+?)\s*(===|!==|==|!=|>=|<=|>|<)\s*(.+)$/);
  if (!m) return resolved.trim() !== "" && resolved.trim() !== "false";
  const [, lhs, op, rhs] = m;
  const l = lhs.trim().replace(/^['"]|['"]$/g, "");
  const r = rhs.trim().replace(/^['"]|['"]$/g, "");
  const ln = Number(l);
  const rn = Number(r);
  const usesNum = !Number.isNaN(ln) && !Number.isNaN(rn);
  switch (op) {
    case "===": case "==": return usesNum ? ln === rn : l === r;
    case "!==": case "!=": return usesNum ? ln !== rn : l !== r;
    case ">":   return usesNum ? ln > rn   : l > r;
    case ">=":  return usesNum ? ln >= rn  : l >= r;
    case "<":   return usesNum ? ln < rn   : l < r;
    case "<=":  return usesNum ? ln <= rn  : l <= r;
  }
  return true;
}
