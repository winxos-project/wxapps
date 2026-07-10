// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Tests de los modos de trabajo de JarWinX (src/modes.ts, ADR-0075).

import { describe, expect, test } from "bun:test";
import { SHELL_MODES, listModes, modeSystemPrompt } from "../src/modes.ts";

describe("jarwinx modes", () => {
  test("incluye los modos esperados (chat/architect/coder/debugger/reviewer)", () => {
    const ids = SHELL_MODES.map((m) => m.id);
    expect(ids).toEqual(["chat", "architect", "coder", "debugger", "reviewer"]);
  });

  test("listModes expone id/label/description SIN el prompt", () => {
    const list = listModes();
    expect(list).toHaveLength(5);
    for (const m of list) {
      expect(typeof m.id).toBe("string");
      expect(typeof m.label).toBe("string");
      expect(m).not.toHaveProperty("systemPrompt");
    }
  });

  test("modeSystemPrompt devuelve el prompt del modo y undefined si no existe", () => {
    expect(modeSystemPrompt("coder")).toContain("MODO PROGRAMADOR");
    expect(modeSystemPrompt("debugger")).toContain("CAUSA RAÍZ");
    expect(modeSystemPrompt("reviewer")).toContain("MODO REVISOR");
    expect(modeSystemPrompt("noexiste")).toBeUndefined();
  });

  test("cada modo tiene un prompt no vacío y distinto", () => {
    const prompts = SHELL_MODES.map((m) => m.systemPrompt);
    for (const p of prompts) expect(p.length).toBeGreaterThan(20);
    expect(new Set(prompts).size).toBe(prompts.length);
  });
});
