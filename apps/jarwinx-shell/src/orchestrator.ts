// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * orchestrator.ts — Orquestador de build autónomo de JarWinX (ADR-0092, Fase 4).
 *
 * JarWinX puede recompilar sus propias herramientas Tier 3 / wxapps y construir
 * addons .wxpkg de forma autónoma, EN SANDBOX, con auditoría y rollback. NUNCA
 * toca áreas congeladas (Tier 0/1: kernel, ABI/NT syscalls, catálogo AKI, claves,
 * loader PE, OpenAPI): esas se BLOQUEAN y se encolan para aprobación humana
 * (Gate §8.3). El build usa el pipeline reproducible existente (ADR-0045); el
 * orquestador sólo lo invoca, con checkpoint A/B antes y rollback ante fallo.
 *
 * Todo se inyecta (runner, checkpointer, auditoría, reloj) → testeable sin
 * ejecutar builds reales. La ejecución real es opt-in (allowAutonomous).
 */

import { contentHash } from "./knowledge.ts";

export type BuildTier = "tier3-tool" | "wxapp" | "wxpkg-addon" | "frozen";

export interface BuildTarget {
  id: string;
  name: string;
  tier: BuildTier;
  cwd: string;
  command: string[];
  /** Rutas (relativas al repo) que el build toca; usado para clasificar congelado. */
  paths?: string[];
}

export interface BuildClassification {
  frozen: boolean;
  allowed: boolean;
  reason: string;
}

export interface BuildPlan {
  target: BuildTarget;
  classification: BuildClassification;
  steps: string[];
}

export type BuildStatus = "built" | "rolled-back" | "blocked-frozen" | "skipped" | "busy";

export interface BuildResult {
  id: string;
  ok: boolean;
  status: BuildStatus;
  reason?: string;
  logs: string;
  durationMs: number;
  rolledBack?: boolean;
}

// --- contratos inyectables ---
export interface BuildRunner {
  run(command: string[], cwd: string): Promise<{ code: number; stdout: string; stderr: string }>;
}
export interface Checkpointer {
  snapshot(label: string): Promise<string>;   // devuelve id del snapshot (A/B btrfs)
  rollback(snapshotId: string): Promise<void>;
}
export interface BuildAudit {
  record(ev: Record<string, unknown>): void;
}

/** Rutas/áreas CONGELADAS (Gate §8.3) — nunca build autónomo. */
const FROZEN_PATTERNS: RegExp[] = [
  /^kernel\//,
  /^subsystems\/winx-ntdll\//,
  /^kernel\/aki\//,
  /^kernel\/winx-nt\//,
  /syscalls\.def$/,
  /^infra\/openapi\//,
  /\.key$/,
  /\b(release|iso|store)\.key\b/,
  /loader\//,
];

/** Tiers permitidos para autonomía (alcance aprobado: Tier 3 + .wxpkg). */
const DEFAULT_ALLOWED: BuildTier[] = ["tier3-tool", "wxapp", "wxpkg-addon"];

export interface OrchestratorDeps {
  runner: BuildRunner;
  checkpointer?: Checkpointer | null;
  audit?: BuildAudit | null;
  isBusy?: () => boolean;
  now?: () => number;
}
export interface OrchestratorOptions {
  /** Ejecuta builds de verdad. Si false, plan/dry-run (default false). */
  allowAutonomous?: boolean;
  allowedTiers?: BuildTier[];
}

export interface BlockedEntry {
  id: string;
  name: string;
  tier: BuildTier;
  reason: string;
  ts: number;
}

export class BuildOrchestrator {
  private readonly runner: BuildRunner;
  private readonly checkpointer: Checkpointer | null;
  private readonly audit: BuildAudit | null;
  private readonly isBusy: (() => boolean) | undefined;
  private readonly now: () => number;
  private readonly allowAutonomous: boolean;
  private readonly allowedTiers: Set<BuildTier>;
  private readonly blocked = new Map<string, BlockedEntry>();

  constructor(deps: OrchestratorDeps, opts: OrchestratorOptions = {}) {
    this.runner = deps.runner;
    this.checkpointer = deps.checkpointer ?? null;
    this.audit = deps.audit ?? null;
    this.isBusy = deps.isBusy;
    this.now = deps.now ?? (() => Date.now());
    this.allowAutonomous = opts.allowAutonomous ?? false;
    this.allowedTiers = new Set(opts.allowedTiers ?? DEFAULT_ALLOWED);
  }

  /** Clasifica un objetivo: ¿congelado (§8.3)? ¿permitido para autonomía? */
  classify(target: BuildTarget): BuildClassification {
    if (target.tier === "frozen") {
      return { frozen: true, allowed: false, reason: "tier marcado como congelado (§8.3)" };
    }
    const hit = (target.paths ?? []).find((p) => FROZEN_PATTERNS.some((re) => re.test(p)));
    if (hit) {
      return { frozen: true, allowed: false, reason: `toca área congelada §8.3: ${hit}` };
    }
    if (!this.allowedTiers.has(target.tier)) {
      return { frozen: false, allowed: false, reason: `tier fuera del alcance autónomo: ${target.tier}` };
    }
    return { frozen: false, allowed: true, reason: "permitido (Tier 3 / .wxpkg)" };
  }

  plan(target: BuildTarget): BuildPlan {
    const cls = this.classify(target);
    const steps = cls.allowed
      ? [
          this.checkpointer ? "snapshot A/B (rollback ante fallo)" : "sin checkpointer (rollback no disponible)",
          `ejecutar: ${target.command.join(" ")} (cwd: ${target.cwd})`,
          "auditar resultado (cadena de hash)",
          this.allowAutonomous ? "ejecución real" : "dry-run (autonomía desactivada)",
        ]
      : ["BLOQUEADO: requiere aprobación humana (§8.3)"];
    return { target, classification: cls, steps };
  }

  /** Encola los objetivos bloqueados (para revisión/aprobación humana). */
  queue(): BlockedEntry[] {
    return [...this.blocked.values()].sort((a, b) => b.ts - a.ts);
  }

  async build(target: BuildTarget): Promise<BuildResult> {
    const cls = this.classify(target);
    const base = { id: target.id, name: target.name, tier: target.tier };

    if (!cls.allowed) {
      this.blocked.set(target.id, { id: target.id, name: target.name, tier: target.tier, reason: cls.reason, ts: this.now() });
      this.audit?.record({ ...base, action: "blocked", reason: cls.reason, ts: this.now() });
      return { id: target.id, ok: false, status: "blocked-frozen", reason: cls.reason, logs: "", durationMs: 0 };
    }

    if (this.isBusy && this.isBusy()) {
      return { id: target.id, ok: false, status: "busy", reason: "sistema ocupado", logs: "", durationMs: 0 };
    }

    if (!this.allowAutonomous) {
      this.audit?.record({ ...base, action: "plan-only", ts: this.now() });
      return { id: target.id, ok: true, status: "skipped", reason: "autonomía desactivada (dry-run)", logs: "", durationMs: 0 };
    }

    const snap = this.checkpointer ? await this.checkpointer.snapshot(`build-${target.id}`) : null;
    const t0 = this.now();
    let r: { code: number; stdout: string; stderr: string };
    try {
      r = await this.runner.run(target.command, target.cwd);
    } catch (e) {
      if (snap && this.checkpointer) await this.checkpointer.rollback(snap);
      this.audit?.record({ ...base, action: "error", error: String(e), rolledBack: !!snap, ts: this.now() });
      return { id: target.id, ok: false, status: "rolled-back", reason: String(e), logs: String(e), durationMs: this.now() - t0, rolledBack: !!snap };
    }
    const durationMs = this.now() - t0;
    if (r.code === 0) {
      this.audit?.record({ ...base, action: "built", code: 0, durationMs, ts: this.now() });
      return { id: target.id, ok: true, status: "built", logs: r.stdout, durationMs };
    }
    if (snap && this.checkpointer) await this.checkpointer.rollback(snap);
    this.audit?.record({ ...base, action: "failed-rollback", code: r.code, rolledBack: !!snap, ts: this.now() });
    return { id: target.id, ok: false, status: "rolled-back", reason: `build code ${r.code}`, logs: r.stderr, durationMs, rolledBack: !!snap };
  }
}

// ---------------------------------------------------------------------------
// Auditoría encadenada (hash-chain), implementaciones por defecto (node)
// ---------------------------------------------------------------------------

export interface AuditFs {
  readText(path: string): string | null;
  appendLine(path: string, line: string): void;
  ensureDir(path: string): void;
}

export class HashChainAudit implements BuildAudit {
  private readonly fs: AuditFs;
  private readonly path: string;
  private prevHash = "genesis";

  constructor(opts: { fs?: AuditFs; path?: string } = {}) {
    this.fs = opts.fs ?? nodeAuditFs();
    this.path = opts.path ?? defaultAuditPath();
    this._loadTail();
  }

  record(ev: Record<string, unknown>): void {
    const payload = JSON.stringify(ev);
    const hash = contentHash(this.prevHash + payload);
    const entry = JSON.stringify({ ...ev, prevHash: this.prevHash, hash });
    this.prevHash = hash;
    try { this.fs.ensureDir(this.path); this.fs.appendLine(this.path, entry); } catch { /* best-effort */ }
  }

  list(limit = 100): Array<Record<string, unknown>> {
    const raw = this.fs.readText(this.path);
    if (!raw) return [];
    const lines = raw.split("\n").map((l) => l.trim()).filter(Boolean);
    return lines.slice(Math.max(0, lines.length - limit)).map((l) => { try { return JSON.parse(l); } catch { return {}; } });
  }

  /** Verifica la integridad de la cadena de hash. */
  verify(): boolean {
    const raw = this.fs.readText(this.path);
    if (!raw) return true;
    let prev = "genesis";
    for (const line of raw.split("\n")) {
      const t = line.trim(); if (!t) continue;
      let rec: Record<string, unknown>;
      try { rec = JSON.parse(t); } catch { return false; }
      const { hash, prevHash, ...ev } = rec as { hash: string; prevHash: string } & Record<string, unknown>;
      if (prevHash !== prev) return false;
      if (contentHash(prev + JSON.stringify(ev)) !== hash) return false;
      prev = hash;
    }
    return true;
  }

  private _loadTail(): void {
    const raw = this.fs.readText(this.path);
    if (!raw) return;
    const lines = raw.split("\n").map((l) => l.trim()).filter(Boolean);
    const last = lines[lines.length - 1];
    if (last) { try { this.prevHash = (JSON.parse(last) as { hash: string }).hash ?? "genesis"; } catch { /* keep */ } }
  }
}

/** Checkpointer no-op (sin A/B real); deja constancia. Sustituible por uno btrfs. */
export class NoopCheckpointer implements Checkpointer {
  async snapshot(label: string): Promise<string> { return `noop:${label}`; }
  async rollback(_id: string): Promise<void> { /* no-op */ }
}

/** Runner real por child_process (no se ejecuta en tests). */
export function childProcessRunner(): BuildRunner {
  return {
    run(command, cwd) {
      const cp = require("node:child_process") as typeof import("node:child_process");
      return new Promise((resolve) => {
        const [bin, ...args] = command;
        const child = cp.spawn(bin ?? "", args, { cwd, shell: false });
        let stdout = ""; let stderr = "";
        child.stdout?.on("data", (d: Buffer) => { stdout += d.toString(); });
        child.stderr?.on("data", (d: Buffer) => { stderr += d.toString(); });
        child.on("error", (e) => resolve({ code: 127, stdout, stderr: stderr + String(e) }));
        child.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
      });
    },
  };
}

function nodeAuditFs(): AuditFs {
  const fs = require("node:fs") as typeof import("node:fs");
  const path = require("node:path") as typeof import("node:path");
  return {
    readText(p) { try { return fs.readFileSync(p, "utf8"); } catch { return null; } },
    appendLine(p, line) { fs.appendFileSync(p, line + "\n"); },
    ensureDir(p) { fs.mkdirSync(path.dirname(p), { recursive: true }); },
  };
}
function defaultAuditPath(): string {
  const env = process.env["JARWINX_BUILD_AUDIT_PATH"];
  if (env) return env;
  const state = process.env["JARWINX_STATE_DIR"] ?? "/var/lib/winx/jarwinx";
  return `${state}/build-audit.jsonl`;
}
