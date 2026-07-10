// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Tests — motor AIML local (primera capa conversacional, M1/AIML).
// Ejecutar: bun test __tests__/aiml.test.ts

import { describe, test, expect } from "bun:test";

import {
  AimlEngine,
  normalizeAiml,
  matchPattern,
  scoreMatch,
  createDefaultAimlEngine,
} from "../agent/aiml";

describe("AIML — normalización y matching", () => {
  test("normalizeAiml quita acentos, puntuación y mayúsculas", () => {
    expect(normalizeAiml("¿Qué HORA es?")).toBe("que hora es");
    expect(normalizeAiml("¡Hola!  ")).toBe("hola");
  });

  test("matchPattern casa literales y comodines", () => {
    expect(matchPattern(["hola"], ["hola"])).toEqual([]);
    expect(matchPattern(["hola", "*"], ["hola", "que", "tal"])).toEqual(["que tal"]);
    expect(matchPattern(["adios"], ["hola"])).toBeNull();
  });

  test("scoreMatch: exacto > comodín", () => {
    const exact = scoreMatch(["hola"], ["hola"], []);
    const wild = scoreMatch(["hola", "*"], ["hola", "mundo"], ["mundo"]);
    expect(exact).toBeGreaterThan(wild);
    expect(exact).toBe(1);
  });
});

describe("AIML — engine básico", () => {
  test("match exacto devuelve plantilla con score alto", () => {
    const e = new AimlEngine([{ pattern: "hola", template: "¡Hola!" }]);
    const m = e.match("Hola");
    expect(m?.text).toBe("¡Hola!");
    expect(m?.score).toBeGreaterThanOrEqual(0.6);
  });

  test("comodín <star/> sustituye la captura", () => {
    const e = new AimlEngine([{ pattern: "di *", template: "dijiste: <star/>" }]);
    expect(e.match("di hola mundo")?.text).toBe("dijiste: hola mundo");
  });

  test("redirección <srai> reusa otra categoría", () => {
    const e = new AimlEngine([
      { pattern: "hola", template: "¡Saludos!" },
      { pattern: "buenos dias", template: "<srai>HOLA</srai>" },
    ]);
    expect(e.match("buenos días")?.text).toBe("¡Saludos!");
  });

  test("plantilla función recibe los stars", () => {
    const e = new AimlEngine([
      { pattern: "suma * *", template: (s) => `partes: ${s.join("|")}` },
    ]);
    expect(e.match("suma uno dos")?.text).toBe("partes: uno|dos");
  });

  test("plantilla dinámica {fn:...}", () => {
    const e = new AimlEngine([{ pattern: "hora", template: "{fn:hora}" }], {
      dynamicFns: { hora: () => "las 12:00" },
    });
    expect(e.match("hora")?.text).toBe("las 12:00");
  });

  test("sin coincidencia devuelve null (cae a LLM)", () => {
    const e = new AimlEngine([{ pattern: "hola", template: "hola" }]);
    expect(e.match("analiza la factura 2026-0007 y créame una tarea")).toBeNull();
  });
});

describe("AIML — base ES por defecto", () => {
  const now = () => new Date(Date.UTC(2026, 5, 14, 10, 30, 0));
  const e = createDefaultAimlEngine({ now });

  test("resuelve saludos, gracias y despedidas", () => {
    expect(e.match("hola")?.text).toContain("Intelligence");
    expect(e.match("buenos días")).not.toBeNull();
    expect(e.match("muchas gracias")?.text).toContain("nada");
    expect(e.match("hasta luego")).not.toBeNull();
  });

  test("identidad y capacidades", () => {
    expect(e.match("¿quién eres?")?.text).toContain("Intelligence");
    expect(e.match("¿qué puedes hacer?")?.text.length).toBeGreaterThan(20);
    expect(e.match("ayuda")?.text.length).toBeGreaterThan(20);
  });

  test("fecha/hora usan el reloj inyectado", () => {
    expect(e.match("¿qué hora es?")?.text).toMatch(/\d{2}:\d{2}/);
    expect(e.match("¿qué día es hoy?")?.text.toLowerCase()).toContain("2026");
  });

  test("consulta de negocio NO la resuelve AIML (delega a LLM)", () => {
    expect(e.match("extrae el NIF de esta factura y guárdalo")).toBeNull();
  });

  test("la base por defecto tiene un volumen razonable de categorías", () => {
    expect(e.size).toBeGreaterThanOrEqual(25);
  });
});
