// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Tests del EventBus + nodo Speech Input (ADR-0036 §6.6).

import { describe, expect, test } from "bun:test";
import { FlowEventBus, matchesEvent, matchesFilter } from "../src/engine/EventBus.ts";
import {
  MIN_CONFIDENCE, SPEECH_EVENT, type SpeechTransport, type SpeechUtterance,
  publishUtterance, pumpSpeech, sanitizeUtterance,
} from "../src/engine/SpeechInput.ts";
import type { Recipe } from "../src/types.ts";

function voiceRecipe(filter?: Record<string, unknown>): Recipe {
  return {
    id: "r-voz",
    name: "voz",
    version: 1,
    enabled: true,
    trigger: { type: "event", event: SPEECH_EVENT, ...(filter ? { filter } : {}) },
    steps: [
      {
        id: "s1",
        name: "guardar texto",
        action: { type: "set-var", name: "texto", value: "{{vars.event.text}}" },
      },
    ],
    createdAt: "2026-06-12T00:00:00Z",
    updatedAt: "2026-06-12T00:00:00Z",
  };
}

describe("matchers", () => {
  test("matchesEvent exacto y comodín", () => {
    expect(matchesEvent("speech.utterance", "speech.utterance")).toBe(true);
    expect(matchesEvent("speech.*", "speech.utterance")).toBe(true);
    expect(matchesEvent("speech.*", "net.connected")).toBe(false);
    expect(matchesEvent("speech.utterance", "speech.utterance.extra")).toBe(false);
  });

  test("matchesFilter igualdad estricta", () => {
    expect(matchesFilter({ source: "esp32" }, { source: "esp32" })).toBe(true);
    expect(matchesFilter({ source: "local" }, { source: "esp32" })).toBe(false);
    expect(matchesFilter({}, { source: "esp32" })).toBe(false);
    expect(matchesFilter({ a: 1 }, undefined)).toBe(true);
  });
});

describe("sanitizeUtterance", () => {
  test("acepta locución válida y normaliza", () => {
    const u = sanitizeUtterance({ text: "  abre calc  ", confidence: 0.9, source: "esp32" });
    expect(u?.text).toBe("abre calc");
    expect(u?.source).toBe("esp32");
  });

  test("rechaza texto vacío, baja confianza y basura", () => {
    expect(sanitizeUtterance({ text: "", confidence: 0.9, source: "x" })).toBe(null);
    expect(sanitizeUtterance({ text: "hola", confidence: MIN_CONFIDENCE - 0.01, source: "x" })).toBe(null);
    expect(sanitizeUtterance(null)).toBe(null);
    expect(sanitizeUtterance("hola")).toBe(null);
  });
});

describe("FlowEventBus + Speech Input", () => {
  test("una locución dispara la receta y vuelca el texto en vars", async () => {
    const bus = new FlowEventBus();
    bus.registerRecipe(voiceRecipe());
    const ok = await publishUtterance(bus, { text: "hola", confidence: 0.8, source: "esp32" });
    expect(ok).toBe(true);
    // set-var no interpola objetos — verificamos vía run del bus:
    const runs = await bus.publish(SPEECH_EVENT, { text: "abre calc", confidence: 0.9, source: "esp32" });
    expect(runs.length).toBe(1);
    expect(runs[0]?.status).toBe("success");
  });

  test("el filter de la receta discrimina por source", async () => {
    const bus = new FlowEventBus();
    bus.registerRecipe(voiceRecipe({ source: "esp32" }));
    const fromMic = await bus.publish(SPEECH_EVENT, { text: "x", confidence: 1, source: "local-mic" });
    expect(fromMic.length).toBe(0);
    const fromEsp = await bus.publish(SPEECH_EVENT, { text: "x", confidence: 1, source: "esp32" });
    expect(fromEsp.length).toBe(1);
  });

  test("suscriptores crudos reciben el evento; unsubscribe funciona", async () => {
    const bus = new FlowEventBus();
    const seen: string[] = [];
    const off = bus.subscribe("speech.*", (_e, p) => {
      seen.push(String(p.text));
    });
    await publishUtterance(bus, { text: "uno", confidence: 1, source: "manual" });
    off();
    await publishUtterance(bus, { text: "dos", confidence: 1, source: "manual" });
    expect(seen).toEqual(["uno"]);
  });

  test("pumpSpeech bombea hasta que el transporte cierra y filtra ruido", async () => {
    const bus = new FlowEventBus();
    const got: string[] = [];
    bus.subscribe(SPEECH_EVENT, (_e, p) => {
      got.push(String(p.text));
    });
    const frames: Array<SpeechUtterance | null> = [
      { text: "primera", confidence: 0.9, source: "esp32" },
      { text: "ruido", confidence: 0.2, source: "esp32" }, // descartada
      { text: "segunda", confidence: 0.7, source: "esp32" },
      null, // EOF
    ];
    let closed = false;
    const transport: SpeechTransport = {
      next: async () => frames.shift() ?? null,
      close: () => {
        closed = true;
      },
    };
    const published = await pumpSpeech(bus, transport);
    expect(published).toBe(2);
    expect(got).toEqual(["primera", "segunda"]);
    expect(closed).toBe(true);
  });

  test("la receta del ejemplo voz-comando.jxf.json es estructuralmente válida", async () => {
    const { readFileSync } = await import("node:fs");
    const { join, dirname } = await import("node:path");
    const { fileURLToPath } = await import("node:url");
    const dir = dirname(fileURLToPath(import.meta.url));
    const raw = JSON.parse(
      readFileSync(join(dir, "..", "examples", "voz-comando.jxf.json"), "utf8"),
    ) as Recipe;
    expect(raw.trigger.type).toBe("event");
    expect((raw.trigger as { event: string }).event).toBe(SPEECH_EVENT);
    expect(raw.steps.length).toBe(2);
    const bus = new FlowEventBus();
    bus.registerRecipe(raw);
    // El paso aki-tool fallará sin AKI real (onError stop) — pero la receta
    // DEBE dispararse con el filter source=esp32.
    const runs = await bus.publish(SPEECH_EVENT, { text: "hola", confidence: 1, source: "esp32" });
    expect(runs.length).toBe(1);
  });
});
