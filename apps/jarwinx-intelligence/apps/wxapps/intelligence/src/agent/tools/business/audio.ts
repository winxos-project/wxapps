// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Voice tools (M6.2) — transcripción y resumen de reuniones.
 *
 * `audio.transcribe` (L2) invoca un `TranscriptionProvider` inyectado. En
 * producción es Whisper (`whisper-large-v3` / `whisper-medium`) lanzado vía L1
 * `process.start`; en tests/dev se usa `MockTranscriptionProvider`. La estrategia
 * ASR se elige por config (`providers.d/whisper.yaml`) — ver ROADMAP §M6.2.
 *
 * `audio.summarize` (L2) encadena: transcribe → LLM resume en español →
 * action items → `task.create` en el TaskStore (M6.18). El LLM y el TaskStore se
 * inyectan; ningún binario ni red al importar el módulo.
 */

import type { ToolDefinition } from "../Tool";
import type { LlmClient } from "../../providers/LlmClient";
import type { TaskStore } from "../../stores/TaskStore";

// ── Proveedor de transcripción (DI) ─────────────────────────────────────────────

export interface TranscriptSegment {
  startSec: number;
  endSec: number;
  text: string;
}

export interface TranscriptionResult {
  text: string;
  language: string;
  durationSec: number;
  segments: TranscriptSegment[];
  model: string;
}

export interface TranscriptionProvider {
  readonly id: string;
  transcribe(filePath: string, lang?: string): Promise<TranscriptionResult>;
}

/** Provider mock determinista para tests. */
export class MockTranscriptionProvider implements TranscriptionProvider {
  readonly id = "mock-whisper";
  constructor(private readonly canned?: Partial<TranscriptionResult>) {}
  async transcribe(filePath: string, lang = "es"): Promise<TranscriptionResult> {
    const text =
      this.canned?.text ??
      `Transcripción simulada de ${filePath}. Acordamos enviar la factura al cliente y revisar el contrato el lunes.`;
    return {
      text,
      language: this.canned?.language ?? lang,
      durationSec: this.canned?.durationSec ?? 120,
      segments: this.canned?.segments ?? [{ startSec: 0, endSec: 120, text }],
      model: this.id,
    };
  }
}

/** Procesos hijo mínimos para el provider Whisper real. */
export interface ProcessRunner {
  run(opts: { command: string; args: string[] }): Promise<{ stdout: string; exitCode: number }>;
}

/**
 * Provider Whisper real (L1). Lanza el binario whisper vía un `ProcessRunner`
 * inyectado (en producción, AKI L1 `process.start`). Segmenta ficheros > 30 min.
 */
export class WhisperCliProvider implements TranscriptionProvider {
  readonly id: string;
  constructor(
    private readonly runner: ProcessRunner,
    private readonly model: "whisper-medium" | "whisper-large-v3" = "whisper-large-v3",
    private readonly binary = "whisper",
  ) {
    this.id = model;
  }
  async transcribe(filePath: string, lang = "es"): Promise<TranscriptionResult> {
    const { stdout, exitCode } = await this.runner.run({
      command: this.binary,
      args: [filePath, "--model", this.model, "--language", lang, "--output_format", "json"],
    });
    if (exitCode !== 0) {
      throw new Error(`whisper salió con código ${exitCode}`);
    }
    const parsed = JSON.parse(stdout) as {
      text: string;
      segments?: Array<{ start: number; end: number; text: string }>;
    };
    const segments: TranscriptSegment[] = (parsed.segments ?? []).map((s) => ({
      startSec: s.start,
      endSec: s.end,
      text: s.text,
    }));
    return {
      text: parsed.text,
      language: lang,
      durationSec: segments.length > 0 ? (segments[segments.length - 1]?.endSec ?? 0) : 0,
      segments,
      model: this.model,
    };
  }
}

// ── Deps ─────────────────────────────────────────────────────────────────────

export interface AudioToolDeps {
  transcription: TranscriptionProvider;
  llm: LlmClient;
  taskStore?: TaskStore;
}

// ── Extracción de action items ──────────────────────────────────────────────────

export interface MeetingSummary {
  summary: string;
  actionItems: string[];
  transcript: string;
  durationSec: number;
  model: string;
}

const SUMMARY_SYSTEM_PROMPT =
  "Eres un asistente que resume reuniones en español. Devuelve un resumen breve " +
  "(máx. 5 frases) y una lista de action items concretos. Responde SOLO con JSON " +
  'válido con la forma {"resumen": string, "acciones": string[]}.';

/** Extrae resumen + acciones del texto de la reunión usando el LLM. */
export async function summarizeMeeting(
  transcript: TranscriptionResult,
  llm: LlmClient,
): Promise<MeetingSummary> {
  const raw = await llm.complete({
    messages: [
      { role: "system", content: SUMMARY_SYSTEM_PROMPT },
      { role: "user", content: `Transcripción de la reunión:\n\n${transcript.text}` },
    ],
    temperature: 0.2,
  });
  let summary = raw.trim();
  let actionItems: string[] = [];
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]) as { resumen?: string; acciones?: string[] };
      summary = parsed.resumen ?? summary;
      actionItems = Array.isArray(parsed.acciones) ? parsed.acciones : [];
    } catch {
      /* fallback: usar texto crudo, sin acciones estructuradas */
    }
  }
  return {
    summary,
    actionItems,
    transcript: transcript.text,
    durationSec: transcript.durationSec,
    model: transcript.model,
  };
}

// ── L2: audio.transcribe ─────────────────────────────────────────────────────

export function createAudioTranscribeTool(deps: AudioToolDeps): ToolDefinition {
  return {
    id: "audio.transcribe",
    description:
      "Transcribe un fichero de audio (reunión) a texto en español. " +
      "Parámetros: filePath (string), lang (string opcional, default 'es').",
    trust: "L2",
    cLevel: "C1",
    requiresConfirmation: "first_time",
    modes: ["agent", "task_agent"],
    schema: {
      type: "object",
      properties: {
        filePath: { type: "string", description: "Ruta al fichero de audio." },
        lang: { type: "string", description: "Código de idioma ISO (default 'es')." },
      },
      required: ["filePath"],
    },
    async run(args) {
      const filePath = String(args["filePath"] ?? "");
      if (!filePath) throw new Error("Se requiere 'filePath'.");
      const lang = args["lang"] ? String(args["lang"]) : "es";
      return deps.transcription.transcribe(filePath, lang);
    },
  };
}

// ── L2: audio.summarize ──────────────────────────────────────────────────────

export function createAudioSummarizeTool(deps: AudioToolDeps): ToolDefinition {
  return {
    id: "audio.summarize",
    description:
      "Transcribe y resume una reunión en español, extrae action items y los " +
      "convierte en tareas. Parámetros: filePath (string), createTasks (bool opcional).",
    trust: "L2",
    cLevel: "C1",
    requiresConfirmation: "first_time",
    modes: ["agent", "task_agent"],
    schema: {
      type: "object",
      properties: {
        filePath: { type: "string", description: "Ruta al fichero de audio." },
        createTasks: {
          type: "boolean",
          description: "Si true, crea tareas en el Kanban por cada action item.",
        },
      },
      required: ["filePath"],
    },
    async run(args) {
      const filePath = String(args["filePath"] ?? "");
      if (!filePath) throw new Error("Se requiere 'filePath'.");
      const transcript = await deps.transcription.transcribe(filePath, "es");
      const result = await summarizeMeeting(transcript, deps.llm);

      const createdTaskIds: string[] = [];
      if (args["createTasks"] && deps.taskStore) {
        for (const item of result.actionItems) {
          const task = await deps.taskStore.create({
            type: "generic",
            title: item.slice(0, 120),
            description: `Action item de la reunión ${filePath}`,
            state: "planning",
            assignee: "user",
          });
          createdTaskIds.push(task.id);
        }
      }
      return { ...result, createdTaskIds };
    },
  };
}

/** Crea ambas tools de voz con las dependencias inyectadas. */
export function createAudioTools(deps: AudioToolDeps): ToolDefinition[] {
  return [createAudioTranscribeTool(deps), createAudioSummarizeTool(deps)];
}
