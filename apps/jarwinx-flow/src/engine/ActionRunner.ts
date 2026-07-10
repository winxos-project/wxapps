// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import type {
  Action, ShellAction, HttpAction, NotifyAction, SetVarAction, AkiToolAction,
} from "../types.ts";
import { interpolate, type VarContext } from "./VarContext.ts";

export interface ActionResult {
  output: unknown;
  error?: string;
}

// ── Shell ─────────────────────────────────────────────────────────────────────

async function runShell(action: ShellAction, ctx: VarContext): Promise<ActionResult> {
  const command = interpolate(action.command, ctx);

  // Bun native path — available in winx-jr wxapp runtime
  if (typeof globalThis.Bun !== "undefined") {
    try {
      const proc = Bun.spawn(["sh", "-c", command], {
        stdout: "pipe",
        stderr: "pipe",
      });
      const [stdout, stderr, exitCode] = await Promise.all([
        new Response(proc.stdout).text(),
        new Response(proc.stderr).text(),
        proc.exited,
      ]);
      if (exitCode !== 0) {
        return { output: stdout, error: `exit ${exitCode}: ${stderr.trim() || "(no stderr)"}` };
      }
      return { output: stdout.trim() };
    } catch (err) {
      return { output: null, error: `spawn failed: ${String(err)}` };
    }
  }

  // Browser / dev preview fallback
  return { output: null, error: "shell: Bun runtime required (not available in browser preview)" };
}

// ── HTTP ──────────────────────────────────────────────────────────────────────

async function runHttp(action: HttpAction, ctx: VarContext): Promise<ActionResult> {
  const url = interpolate(action.url, ctx);

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(action.headers ?? {}),
  };
  const body = action.body !== undefined ? JSON.stringify(action.body) : undefined;

  try {
    const res = await fetch(url, { method: action.method, headers, body });
    const text = await res.text();
    let parsed: unknown;
    try { parsed = JSON.parse(text); } catch { parsed = text; }

    if (!res.ok) {
      return { output: parsed, error: `HTTP ${res.status} ${res.statusText}` };
    }
    return { output: parsed };
  } catch (err) {
    return { output: null, error: `fetch error: ${String(err)}` };
  }
}

// ── Notify ────────────────────────────────────────────────────────────────────

function runNotify(action: NotifyAction, ctx: VarContext): ActionResult {
  const title = interpolate(action.title, ctx);
  const body  = interpolate(action.body, ctx);

  if (typeof Notification !== "undefined" && Notification.permission === "granted") {
    new Notification(title, { body, icon: action.icon });
  } else {
    // Fallback: console so it shows in wx debug log
    console.info(`[flow:notify] ${title} — ${body}`);
  }
  return { output: { title, body } };
}

// ── SetVar ────────────────────────────────────────────────────────────────────

function runSetVar(action: SetVarAction, ctx: VarContext): ActionResult {
  const value = typeof action.value === "string"
    ? interpolate(action.value as string, ctx)
    : action.value;
  ctx.vars[action.name] = value;
  return { output: value };
}

// ── AKI Tool ──────────────────────────────────────────────────────────────────

async function runAkiTool(action: AkiToolAction, ctx: VarContext): Promise<ActionResult> {
  // Full AKI integration requires the native AKI bridge (jarwinx-flowd daemon, F2).
  // Return an informative error so the recipe run report is honest.
  void ctx;
  return {
    output: null,
    error: `aki-tool '${action.tool}': requires jarwinx-flowd daemon (F2 — not yet available)`,
  };
}

// ── Dispatch ──────────────────────────────────────────────────────────────────

export async function runAction(action: Action, ctx: VarContext): Promise<ActionResult> {
  switch (action.type) {
    case "shell":    return runShell(action, ctx);
    case "http":     return runHttp(action, ctx);
    case "notify":   return runNotify(action, ctx);
    case "set-var":  return runSetVar(action, ctx);
    case "aki-tool": return runAkiTool(action, ctx);
    default:
      return { output: null, error: `unknown action type: ${(action as { type: string }).type}` };
  }
}
