// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * VCS tools (M6.3) — cliente Git mínimo para el agente.
 *
 * `git.status` y `git.diff` (L1, solo lectura) y `git.commit_message_generate`
 * (L2, redacta en español a partir del diff via LLM). El `GitRunner` se inyecta:
 * en producción usa L1 `git.*` o `isomorphic-git`; en tests, `MockGitRunner`.
 */

import type { ToolDefinition } from "../Tool";
import type { LlmClient } from "../../providers/LlmClient";

// ── GitRunner (DI) ──────────────────────────────────────────────────────────────

export interface GitFileStatus {
  path: string;
  status: "modified" | "added" | "deleted" | "renamed" | "untracked";
}

export interface GitStatus {
  branch: string;
  staged: GitFileStatus[];
  unstaged: GitFileStatus[];
  ahead: number;
  behind: number;
  clean: boolean;
}

export interface GitRunner {
  status(repoPath: string): Promise<GitStatus>;
  diff(repoPath: string, staged: boolean): Promise<string>;
}

/** Runner mock determinista para tests. */
export class MockGitRunner implements GitRunner {
  constructor(
    private readonly cannedStatus?: Partial<GitStatus>,
    private readonly cannedDiff = "diff --git a/file.ts b/file.ts\n+const x = 1;",
  ) {}
  async status(_repoPath: string): Promise<GitStatus> {
    const staged = this.cannedStatus?.staged ?? [
      { path: "src/file.ts", status: "modified" as const },
    ];
    return {
      branch: this.cannedStatus?.branch ?? "main",
      staged,
      unstaged: this.cannedStatus?.unstaged ?? [],
      ahead: this.cannedStatus?.ahead ?? 0,
      behind: this.cannedStatus?.behind ?? 0,
      clean: this.cannedStatus?.clean ?? staged.length === 0,
    };
  }
  async diff(_repoPath: string, _staged: boolean): Promise<string> {
    return this.cannedDiff;
  }
}

export interface GitToolDeps {
  git: GitRunner;
  llm?: LlmClient;
}

// ── L1: git.status ──────────────────────────────────────────────────────────────

export function createGitStatusTool(deps: GitToolDeps): ToolDefinition {
  return {
    id: "git.status",
    description:
      "Muestra el estado del repositorio Git (rama, ficheros staged/unstaged). " +
      "Parámetro: repoPath (string, default '.').",
    trust: "L1",
    cLevel: "C0",
    requiresConfirmation: false,
    modes: ["explore", "agent", "task_planner", "task_agent"],
    schema: {
      type: "object",
      properties: { repoPath: { type: "string", description: "Ruta del repo (default '.')." } },
    },
    async run(args) {
      return deps.git.status(String(args["repoPath"] ?? "."));
    },
  };
}

// ── L1: git.diff ────────────────────────────────────────────────────────────────

export function createGitDiffTool(deps: GitToolDeps): ToolDefinition {
  return {
    id: "git.diff",
    description:
      "Devuelve el diff del repositorio. Parámetros: repoPath (string), staged (bool).",
    trust: "L1",
    cLevel: "C0",
    requiresConfirmation: false,
    modes: ["explore", "agent", "task_planner", "task_agent"],
    schema: {
      type: "object",
      properties: {
        repoPath: { type: "string", description: "Ruta del repo (default '.')." },
        staged: { type: "boolean", description: "Diff de cambios staged (default false)." },
      },
    },
    async run(args) {
      const diff = await deps.git.diff(String(args["repoPath"] ?? "."), Boolean(args["staged"]));
      return { diff, lines: diff.split("\n").length };
    },
  };
}

// ── L2: git.commit_message_generate ─────────────────────────────────────────────

const COMMIT_SYSTEM_PROMPT =
  "Eres un asistente que redacta mensajes de commit en español siguiendo " +
  "Conventional Commits (feat, fix, refactor, docs, test, build, ci, chore, perf). " +
  "Devuelve SOLO el mensaje: una línea de asunto (≤72 chars) y, si aporta, un " +
  "cuerpo breve. No incluyas comillas ni explicaciones.";

/** Genera un mensaje de commit a partir de un diff (sin LLM: heurístico). */
export function heuristicCommitMessage(diff: string, status: GitStatus): string {
  const files = [...status.staged, ...status.unstaged];
  const firstFile = files[0];
  const scope =
    files.length === 1 && firstFile
      ? firstFile.path.split("/").slice(-2, -1)[0]
      : undefined;
  const verb = files.some((f) => f.status === "added") ? "feat" : "fix";
  const scopePart = scope ? `(${scope})` : "";
  const count = files.length;
  return `${verb}${scopePart}: actualizar ${count} fichero${count === 1 ? "" : "s"}`;
}

export function createCommitMessageTool(deps: GitToolDeps): ToolDefinition {
  return {
    id: "git.commit_message_generate",
    description:
      "Genera un mensaje de commit en español (Conventional Commits) a partir del " +
      "diff staged. Parámetro: repoPath (string).",
    trust: "L2",
    cLevel: "C1",
    requiresConfirmation: false,
    modes: ["agent", "task_agent"],
    schema: {
      type: "object",
      properties: { repoPath: { type: "string", description: "Ruta del repo (default '.')." } },
    },
    async run(args) {
      const repoPath = String(args["repoPath"] ?? ".");
      const status = await deps.git.status(repoPath);
      const diff = await deps.git.diff(repoPath, true);
      if (status.staged.length === 0) {
        throw new Error("No hay cambios staged para generar un mensaje de commit.");
      }
      if (!deps.llm) {
        return { message: heuristicCommitMessage(diff, status), source: "heuristic" };
      }
      const message = (
        await deps.llm.complete({
          messages: [
            { role: "system", content: COMMIT_SYSTEM_PROMPT },
            { role: "user", content: `Rama: ${status.branch}\n\nDiff:\n${diff.slice(0, 6000)}` },
          ],
          temperature: 0.3,
        })
      ).trim();
      return { message, source: "llm" };
    },
  };
}

/** Crea todas las tools VCS con las dependencias inyectadas. */
export function createGitTools(deps: GitToolDeps): ToolDefinition[] {
  return [createGitStatusTool(deps), createGitDiffTool(deps), createCommitMessageTool(deps)];
}
