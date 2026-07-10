// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * components.ts — Registro de componentes gestionables por JarWinX (ADR-0092 §2.8).
 *
 * "Gestionar nuevos componentes": un registro LOCAL de componentes (herramientas
 * Tier 3, wxapps, addons .wxpkg) con su receta de build reproducible. JarWinX
 * puede registrar/listar componentes y pedir su (re)compilación al orquestador,
 * que aplicará el gating §8.3 (los que toquen áreas congeladas se bloquean).
 */

import { contentHash } from "./knowledge.ts";
import type { BuildTarget, BuildTier } from "./orchestrator.ts";

export interface Component {
  name: string;
  tier: BuildTier;
  cwd: string;
  command: string[];
  paths?: string[];
  ts: number;
}

export interface ComponentFs {
  readText(path: string): string | null;
  writeText(path: string, text: string): void;
  ensureDir(path: string): void;
}

export interface ComponentRegistryOptions {
  fs?: ComponentFs;
  path?: string;
  now?: () => number;
}

export class ComponentRegistry {
  private readonly fs: ComponentFs;
  private readonly path: string;
  private readonly now: () => number;
  private comps = new Map<string, Component>();

  constructor(opts: ComponentRegistryOptions = {}) {
    this.fs = opts.fs ?? nodeFs();
    this.path = opts.path ?? defaultPath();
    this.now = opts.now ?? (() => Date.now());
    this.load();
  }

  register(c: Omit<Component, "ts">): Component {
    if (!c.name.trim()) throw new Error("name requerido");
    if (!Array.isArray(c.command) || c.command.length === 0) throw new Error("command requerido");
    const comp: Component = { ...c, name: c.name.trim(), ts: this.now() };
    this.comps.set(comp.name, comp);
    this.save();
    return comp;
  }

  get(name: string): Component | null { return this.comps.get(name) ?? null; }
  list(): Component[] { return [...this.comps.values()].sort((a, b) => a.name.localeCompare(b.name)); }
  remove(name: string): boolean { const ok = this.comps.delete(name); if (ok) this.save(); return ok; }
  get size(): number { return this.comps.size; }

  /** Convierte un componente registrado en un BuildTarget para el orquestador. */
  toTarget(name: string): BuildTarget | null {
    const c = this.comps.get(name);
    if (!c) return null;
    const target: BuildTarget = {
      id: contentHash(c.name),
      name: c.name,
      tier: c.tier,
      cwd: c.cwd,
      command: c.command,
    };
    if (c.paths) target.paths = c.paths;
    return target;
  }

  load(): void {
    this.comps = new Map();
    const raw = this.fs.readText(this.path);
    if (!raw) return;
    for (const line of raw.split("\n")) {
      const t = line.trim(); if (!t) continue;
      try { const c = JSON.parse(t) as Component; this.comps.set(c.name, c); } catch { /* skip */ }
    }
  }

  save(): void {
    try {
      this.fs.ensureDir(this.path);
      const lines = [...this.comps.values()].map((c) => JSON.stringify(c));
      this.fs.writeText(this.path, lines.join("\n") + (lines.length ? "\n" : ""));
    } catch { /* best-effort */ }
  }
}

function nodeFs(): ComponentFs {
  const fs = require("node:fs") as typeof import("node:fs");
  const path = require("node:path") as typeof import("node:path");
  return {
    readText(p) { try { return fs.readFileSync(p, "utf8"); } catch { return null; } },
    writeText(p, text) { fs.writeFileSync(p, text); },
    ensureDir(p) { fs.mkdirSync(path.dirname(p), { recursive: true }); },
  };
}
function defaultPath(): string {
  const env = process.env["JARWINX_COMPONENTS_PATH"];
  if (env) return env;
  const state = process.env["JARWINX_STATE_DIR"] ?? "/var/lib/winx/jarwinx";
  return `${state}/components.jsonl`;
}
