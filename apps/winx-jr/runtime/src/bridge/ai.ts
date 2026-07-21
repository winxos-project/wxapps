// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// ai.* — backend del IA dashboard: lista de modelos LLM (catálogo curado +
// estado en disco + cargado en el runtime), descarga y hardware. Lee el catálogo
// de winx-models (/usr/share/winx/models/catalog.json) y el dir de modelos
// (/var/lib/winx/models). El runtime local es winx-models (:11434, API Ollama).

const CATALOG = "/usr/share/winx/models/catalog.json";
const ENDPOINT = "http://127.0.0.1:11434";

interface CatModel {
  id: string;
  name: string;
  params?: string;
  size_mb?: number;
  license?: string;
  langs?: string[];
  file: string;
  baked?: boolean;
  default?: boolean;
  description?: string;
}

/** Modelo tal como lo consume el dashboard (ToolListApp<Model>). */
export interface Model {
  id: string;
  name: string;
  size: string;
  loaded: boolean;      // presente en disco (o cargado en el runtime)
  license?: string;
  params?: string;
  downloadable?: boolean;
  description?: string;
}

function fmtSize(mb?: number): string {
  if (!mb) return "—";
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb} MB`;
}

async function readCatalog(): Promise<{ model_dir: string; models: CatModel[] }> {
  try {
    const raw = JSON.parse(await Bun.file(CATALOG).text());
    return { model_dir: raw.model_dir ?? "/var/lib/winx/models", models: raw.models ?? [] };
  } catch {
    return { model_dir: "/var/lib/winx/models", models: [] };
  }
}

/** Modelos realmente cargados en el runtime (API Ollama /api/tags), si corre. */
async function loadedIds(): Promise<Set<string>> {
  try {
    const r = await fetch(`${ENDPOINT}/api/tags`, { signal: AbortSignal.timeout(1500) });
    if (!r.ok) return new Set();
    const j = (await r.json()) as { models?: { name?: string }[] };
    return new Set((j.models ?? []).map((m) => m.name ?? ""));
  } catch {
    return new Set();
  }
}

/** `systemctl is-active <unit>` → true si el servicio está corriendo. */
async function unitActive(unit: string): Promise<boolean> {
  try {
    const p = Bun.spawn(["systemctl", "is-active", "--quiet", unit], {
      stdout: "ignore",
      stderr: "ignore",
    });
    return (await p.exited) === 0;
  } catch {
    return false;
  }
}

export async function handle(fn: string, params: Record<string, unknown>): Promise<unknown> {
  switch (fn) {
    case "list": {
      const { model_dir, models } = await readCatalog();
      const loaded = await loadedIds();
      const out: Model[] = [];
      for (const m of models) {
        const onDisk = await Bun.file(`${model_dir}/${m.file}`).exists();
        out.push({
          id: m.id,
          name: m.name,
          size: fmtSize(m.size_mb),
          loaded: onDisk || loaded.has(m.id),
          license: m.license,
          params: m.params,
          downloadable: !onDisk,
          description: m.description,
        });
      }
      return out;
    }
    case "pull": {
      // Descarga verificada (sha256) vía el CLI winx-models. Fire-and-forget: la
      // UI refresca la lista después. Requiere excepción del firewall (egress HF).
      const id = typeof params.id === "string" ? params.id : "";
      if (!id) throw new Error("ai.pull: falta 'id'");
      Bun.spawn(["/usr/local/bin/winx-models", "pull", id], {
        stdout: "ignore",
        stderr: "ignore",
      });
      return { started: true, id };
    }
    case "hardware": {
      // Best-effort: sin binding NPU/GPU dedicado, reporta CPU (llvmpipe).
      const cpus = navigator?.hardwareConcurrency ?? 0;
      return { gpu: "CPU (llama.cpp)", vram: "—", npu: "no", threads: cpus };
    }
    case "status": {
      // Estado del MOTOR IA para el Control Center del topbar. Combina:
      //  - LLM: ¿responde el shim winx-models (:11434) y hay modelo cargado?
      //  - modelsService/shell: ¿activos los units systemd? (systemctl is-active)
      let llmReachable = false;
      let model: string | null = null;
      try {
        const v = await fetch(`${ENDPOINT}/api/version`, { signal: AbortSignal.timeout(1200) });
        llmReachable = v.ok;
      } catch { /* shim caído */ }
      try {
        const r = await fetch(`${ENDPOINT}/api/tags`, { signal: AbortSignal.timeout(1200) });
        if (r.ok) {
          const j = (await r.json()) as { models?: { name?: string }[] };
          const first = (j.models ?? [])[0]?.name;
          if (first) model = first;
        }
      } catch { /* sin modelo */ }
      const modelsService = await unitActive("winx-models.service");
      const shell = await unitActive("jarwinx.service");
      // "ready" = se puede chatear con un LLM real de punta a punta.
      const ready = llmReachable && model !== null;
      return { ready, llmReachable, model, modelsService, shell, endpoint: ENDPOINT };
    }
    default:
      throw new Error(`ai.${fn} not implemented`);
  }
}
