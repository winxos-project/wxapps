// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import { describe, expect, test, beforeEach } from "bun:test";
import { MockLlmClient } from "../agent/providers/MockLlmClient";
import { createAkiBridge } from "@winx/aki";
import { ReActLoop } from "../agent/runtime/ReActLoop";
import type { ReActEvent } from "../agent/runtime/ReActLoop";

// ── Tests del MockLlmClient ───────────────────────────────────────────────────

describe("MockLlmClient", () => {
  const llm = new MockLlmClient();

  test("modelId es 'mock-react-v1'", () => {
    expect(llm.modelId).toBe("mock-react-v1");
  });

  test("complete() devuelve texto con 'Thought:'", async () => {
    const text = await llm.complete({
      messages: [{ role: "user", content: "Hola" }],
    });
    expect(text).toContain("Thought:");
  });

  test("complete() incluye 'Final Answer:'", async () => {
    const text = await llm.complete({
      messages: [{ role: "user", content: "¿Qué puedes hacer?" }],
    });
    expect(text).toContain("Final Answer:");
  });

  test("complete() genera Action para consulta de ficheros", async () => {
    const text = await llm.complete({
      messages: [{ role: "user", content: "lista mis archivos" }],
    });
    expect(text).toContain("Action:");
    expect(text).toContain("fs.list");
  });

  test("stream() emite al menos 5 tokens", async () => {
    const tokens: string[] = [];
    for await (const token of llm.stream({
      messages: [{ role: "user", content: "Hola" }],
    })) {
      tokens.push(token);
    }
    expect(tokens.length).toBeGreaterThan(5);
  });

  test("stream() reconstruido == complete()", async () => {
    const msgs = [{ role: "user" as const, content: "lista mis ficheros" }];
    const full = await llm.complete({ messages: msgs });
    let streamed = "";
    for await (const token of llm.stream({ messages: msgs })) {
      streamed += token;
    }
    // Eliminar espacios extra que el streaming puede dividir diferente
    expect(streamed.replace(/\s+/g, " ").trim()).toBe(
      full.replace(/\s+/g, " ").trim()
    );
  });
});

// ── Tests del ReActLoop ───────────────────────────────────────────────────────

describe("ReActLoop", () => {
  let loop: ReActLoop;

  beforeEach(async () => {
    const llm = new MockLlmClient();
    const aki = await createAkiBridge();
    loop = new ReActLoop(llm, aki);
  });

  async function collectEvents(message: string): Promise<ReActEvent[]> {
    const events: ReActEvent[] = [];
    for await (const event of loop.run(message)) {
      events.push(event);
    }
    return events;
  }

  test("termina con un evento 'final_answer'", async () => {
    const events = await collectEvents("Hola, ¿qué puedes hacer?");
    const finals = events.filter((e) => e.type === "final_answer");
    expect(finals.length).toBe(1);
  });

  test("emite al menos un 'thought'", async () => {
    const events = await collectEvents("Hola");
    const thoughts = events.filter((e) => e.type === "thought");
    expect(thoughts.length).toBeGreaterThanOrEqual(1);
  });

  test("emite tokens durante la generación", async () => {
    const events = await collectEvents("¿Cuáles son mis herramientas?");
    const tokens = events.filter((e) => e.type === "token");
    expect(tokens.length).toBeGreaterThan(0);
  });

  test("consulta de ficheros genera action_start + observation", async () => {
    const events = await collectEvents("lista mis archivos del directorio");
    const actions = events.filter((e) => e.type === "action_start");
    const observations = events.filter((e) => e.type === "observation");
    expect(actions.length).toBeGreaterThanOrEqual(1);
    expect(observations.length).toBeGreaterThanOrEqual(1);
  });

  test("no hay eventos de error en flujo normal", async () => {
    const events = await collectEvents("¿Qué eres?");
    const errors = events.filter((e) => e.type === "error");
    expect(errors.length).toBe(0);
  });

  test("clearHistory() no lanza excepciones", () => {
    expect(() => loop.clearHistory()).not.toThrow();
  });

  test("dos turnos consecutivos funcionan", async () => {
    await collectEvents("Hola");
    const events2 = await collectEvents("Lista mis ficheros");
    const finals = events2.filter((e) => e.type === "final_answer");
    expect(finals.length).toBe(1);
  });
});

// ── Tests de JarWinXLlmClient (construcción) ────────────────────────────────────

describe("JarWinXLlmClient — validación de URL", () => {
  test("acepta localhost", async () => {
    const { JarWinXLlmClient } = await import("../agent/providers/JarWinXLlmClient");
    expect(() => new JarWinXLlmClient("http://localhost:11434")).not.toThrow();
  });

  test("acepta 127.0.0.1", async () => {
    const { JarWinXLlmClient } = await import("../agent/providers/JarWinXLlmClient");
    expect(() => new JarWinXLlmClient("http://127.0.0.1:11434")).not.toThrow();
  });

  test("rechaza URLs públicas (seguridad — privacidad)", async () => {
    const { JarWinXLlmClient } = await import("../agent/providers/JarWinXLlmClient");
    expect(() => new JarWinXLlmClient("https://api.openai.com")).toThrow();
  });

  test("rechaza dominios externos", async () => {
    const { JarWinXLlmClient } = await import("../agent/providers/JarWinXLlmClient");
    expect(() => new JarWinXLlmClient("https://models.example.com")).toThrow();
  });
});
