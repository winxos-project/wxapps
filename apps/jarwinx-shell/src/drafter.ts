// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * drafter.ts — Borrador asistido de categorías AIML (ADR-0092, Fase 3).
 *
 * Toma los candidatos del targeting (frases que el AIML no resolvió) y, con el
 * LLM LOCAL + el RAG del sistema (WINXOS SDK/docs), propone un `<template>` de
 * respuesta para cada uno. Los borradores quedan en una **cola de revisión**
 * (pending → approved/rejected): NO se aplican solos. Aprobar un borrador llama
 * a `aiml.learn` (lo añade en caliente y lo persiste). Todo local (ADR-0003).
 */

import { contentHash } from "./knowledge.ts";

/** Contrato mínimo del LLM local (lo cumple un adaptador sobre OllamaClient). */
export interface DraftLlm {
  complete(prompt: string): Promise<string>;
}

/** Acceso de sólo lectura al RAG del sistema (para dar contexto al borrador). */
export interface DraftKnowledge {
  recall(query: string, opts?: { limit?: number; source?: string }):
    Array<{ chunk: { path: string; text: string } }>;
  recallSemantic?(query: string, opts?: { limit?: number; source?: string }):
    Promise<Array<{ chunk: { path: string; text: string } }>>;
  semantic?: boolean;
}

export interface DraftCandidate {
  norm: string;
  count: number;
  samples: string[];
}

export interface CategoryDraft {
  id: string;
  pattern: string;          // patrón AIML (MAYÚSCULAS, normalizado)
  template: string;         // respuesta propuesta (revisable)
  norm: string;
  count: number;
  samples: string[];
  sources: string[];        // rutas del RAG usadas como contexto
  status: "pending" | "approved" | "rejected";
  ts: number;
}

export interface DraftFs {
  readText(path: string): string | null;
  writeText(path: string, text: string): void;
  ensureDir(path: string): void;
}

export interface DrafterOptions {
  llm?: DraftLlm | null;
  knowledge?: DraftKnowledge | null;
  fs?: DraftFs;
  path?: string;
  now?: () => number;
  /** Recorta la respuesta del LLM a esta longitud máx. (default 400). */
  maxTemplateChars?: number;
}

export class CategoryDrafter {
  private readonly llm: DraftLlm | null;
  private readonly knowledge: DraftKnowledge | null;
  private readonly fs: DraftFs;
  private readonly path: string;
  private readonly now: () => number;
  private readonly maxTpl: number;
  private drafts = new Map<string, CategoryDraft>();

  constructor(opts: DrafterOptions = {}) {
    this.llm = opts.llm ?? null;
    this.knowledge = opts.knowledge ?? null;
    this.fs = opts.fs ?? nodeFs();
    this.path = opts.path ?? defaultPath();
    this.now = opts.now ?? (() => Date.now());
    this.maxTpl = opts.maxTemplateChars ?? 400;
    this.load();
  }

  get available(): boolean { return this.llm !== null; }

  /** Genera (o regenera) un borrador para un candidato. */
  async draftFor(cand: DraftCandidate): Promise<CategoryDraft> {
    const id = contentHash(cand.norm);
    const sample = cand.samples[0] ?? cand.norm;

    // Contexto del sistema (RAG) para fundamentar la respuesta.
    let sources: string[] = [];
    let context = "";
    if (this.knowledge) {
      const hits = this.knowledge.semantic && this.knowledge.recallSemantic
        ? await this.knowledge.recallSemantic(sample, { limit: 3 })
        : this.knowledge.recall(sample, { limit: 3 });
      sources = hits.map((h) => h.chunk.path);
      context = hits.map((h) => `- ${h.chunk.text}`).join("\n");
    }

    let template = "";
    if (this.llm) {
      const prompt = buildPrompt(sample, cand.samples, context);
      try {
        template = sanitize(await this.llm.complete(prompt), this.maxTpl);
      } catch {
        template = "";
      }
    }

    const draft: CategoryDraft = {
      id,
      pattern: cand.norm.toUpperCase(),
      template,
      norm: cand.norm,
      count: cand.count,
      samples: cand.samples.slice(0, 5),
      sources,
      status: "pending",
      ts: this.now(),
    };
    this.drafts.set(id, draft);
    this.save();
    return draft;
  }

  /** Genera borradores para una lista de candidatos. */
  async draftBatch(cands: DraftCandidate[]): Promise<CategoryDraft[]> {
    const out: CategoryDraft[] = [];
    for (const c of cands) out.push(await this.draftFor(c));
    return out;
  }

  list(status?: CategoryDraft["status"]): CategoryDraft[] {
    const all = [...this.drafts.values()].sort((a, b) => b.count - a.count || b.ts - a.ts);
    return status ? all.filter((d) => d.status === status) : all;
  }

  get(id: string): CategoryDraft | null { return this.drafts.get(id) ?? null; }

  /** Marca un borrador como aprobado y lo devuelve (el caller aplica aiml.learn). */
  approve(id: string): CategoryDraft | null {
    const d = this.drafts.get(id);
    if (!d) return null;
    d.status = "approved";
    this.save();
    return d;
  }

  reject(id: string): boolean {
    const d = this.drafts.get(id);
    if (!d) return false;
    d.status = "rejected";
    this.save();
    return true;
  }

  /** Edita el template de un borrador (revisión humana antes de aprobar). */
  edit(id: string, template: string): CategoryDraft | null {
    const d = this.drafts.get(id);
    if (!d) return null;
    d.template = sanitize(template, this.maxTpl);
    this.save();
    return d;
  }

  load(): void {
    this.drafts = new Map();
    const raw = this.fs.readText(this.path);
    if (!raw) return;
    for (const line of raw.split("\n")) {
      const t = line.trim();
      if (!t) continue;
      try { const d = JSON.parse(t) as CategoryDraft; this.drafts.set(d.id, d); } catch { /* skip */ }
    }
  }

  save(): void {
    try {
      this.fs.ensureDir(this.path);
      const lines = [...this.drafts.values()].map((d) => JSON.stringify(d));
      this.fs.writeText(this.path, lines.join("\n") + (lines.length ? "\n" : ""));
    } catch { /* best-effort */ }
  }

  get size(): number { return this.drafts.size; }
}

function buildPrompt(sample: string, samples: string[], context: string): string {
  const variants = samples.length > 1 ? `\nVariantes vistas: ${samples.map((s) => `"${s}"`).join(", ")}.` : "";
  const ctx = context ? `\n\nContexto del sistema (WINXOS SDK/docs, úsalo si es pertinente):\n${context}` : "";
  return (
    `Eres JarWinX, el asistente local de WinXOS. Voz NEUTRA (sin género), directa, en español.` +
    ` Un usuario ha escrito algo que el sistema de respuestas rápidas no cubre todavía:` +
    ` "${sample}".${variants}${ctx}\n\n` +
    `Redacta UNA respuesta breve (1-3 frases), útil y correcta, para esa intención.` +
    ` No te inventes funciones que no existan; si el contexto no basta, responde de forma honesta y general.` +
    ` Devuelve SOLO el texto de la respuesta, sin comillas ni explicaciones.`
  );
}

function sanitize(s: string, maxChars: number): string {
  let t = s.trim();
  t = t.replace(/^```[\w]*\n?/, "").replace(/```$/, "").trim();   // quita fences
  t = t.replace(/^["'“”]+|["'“”]+$/g, "").trim(); // comillas envolventes
  t = t.replace(/\s+/g, " ");                                      // colapsa espacios
  t = t.replace(/[<>]/g, "");                                      // evita romper el XML AIML
  if (t.length > maxChars) t = t.slice(0, maxChars).trim() + "…";
  return t;
}

function nodeFs(): DraftFs {
  const fs = require("node:fs") as typeof import("node:fs");
  const path = require("node:path") as typeof import("node:path");
  return {
    readText(p) { try { return fs.readFileSync(p, "utf8"); } catch { return null; } },
    writeText(p, text) { fs.writeFileSync(p, text); },
    ensureDir(p) { fs.mkdirSync(path.dirname(p), { recursive: true }); },
  };
}
function defaultPath(): string {
  const env = process.env["JARWINX_DRAFTS_PATH"];
  if (env) return env;
  const state = process.env["JARWINX_STATE_DIR"] ?? "/var/lib/winx/jarwinx";
  return `${state}/category-drafts.jsonl`;
}
