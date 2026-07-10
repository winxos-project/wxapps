// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * SpeechInput — nodo de entrada de voz para jarwinx-flow (ADR-0036 §6.6).
 *
 * Publica el evento canónico `speech.utterance` en el FlowEventBus cada vez
 * que llega una locución reconocida. Las fuentes posibles:
 *
 *  - ESP32-S3 Voice Bridge (jarwinx-aki-bridge) — la fuente primaria.
 *  - jarwinx-shell `stt.transcribe` vía IPC (ADR-0057) — micrófono local.
 *  - Inyección manual (tests, simulación desde la UI).
 *
 * Contrato del evento (estable; las recetas filtran por estos campos):
 *   speech.utterance { text, confidence, source, lang?, deviceId? }
 */

import type { FlowEventBus } from "./EventBus.ts";

export const SPEECH_EVENT = "speech.utterance";

export interface SpeechUtterance {
  /** Texto reconocido. */
  text: string;
  /** Confianza 0..1 del STT. */
  confidence: number;
  /** Origen: "esp32" | "local-mic" | "manual" | otro identificador. */
  source: string;
  /** Idioma BCP-47 si el STT lo reporta. */
  lang?: string;
  /** Identificador del dispositivo (multi-ESP32, fase 4.5 Voice Bridge). */
  deviceId?: string;
}

/** Umbral por debajo del cual una locución no se publica (ruido STT). */
export const MIN_CONFIDENCE = 0.5;

/** Valida y normaliza una locución entrante. Null = descartar. */
export function sanitizeUtterance(raw: unknown): SpeechUtterance | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const text = typeof r.text === "string" ? r.text.trim() : "";
  const confidence = typeof r.confidence === "number" ? r.confidence : 0;
  if (text === "" || confidence < MIN_CONFIDENCE) return null;
  return {
    text,
    confidence,
    source: typeof r.source === "string" ? r.source : "unknown",
    ...(typeof r.lang === "string" ? { lang: r.lang } : {}),
    ...(typeof r.deviceId === "string" ? { deviceId: r.deviceId } : {}),
  };
}

/** Publica una locución (ya saneada o cruda) en el bus. */
export async function publishUtterance(
  bus: FlowEventBus,
  raw: unknown,
): Promise<boolean> {
  const utt = sanitizeUtterance(raw);
  if (!utt) return false;
  await bus.publish(SPEECH_EVENT, { ...utt });
  return true;
}

/**
 * Transporte IPC: escucha locuciones del backend jarwinx-shell pidiendo
 * `stt.transcribe` en bucle mientras `active()` sea true. Pensado para el
 * runtime winx-jr (Bun) — en tests se inyecta un transporte manual.
 */
export interface SpeechTransport {
  next(): Promise<SpeechUtterance | null>;
  close(): void;
}

/** Bombea locuciones de un transporte al bus hasta que el transporte cierre. */
export async function pumpSpeech(
  bus: FlowEventBus,
  transport: SpeechTransport,
  active: () => boolean = () => true,
): Promise<number> {
  let published = 0;
  while (active()) {
    const utt = await transport.next();
    if (utt === null) break;
    if (await publishUtterance(bus, utt)) published++;
  }
  transport.close();
  return published;
}
