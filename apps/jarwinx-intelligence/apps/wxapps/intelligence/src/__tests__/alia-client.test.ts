// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors
//
// Tests de ALIALlmClient (ADR-0042): selección de modelo por HW, guard de
// loopback (ADR-0003) y preámbulo castellano.

import { describe, expect, test } from "bun:test";
import {
  ALIA_3B_Q8, ALIA_7B_Q4, ALIA_7B_Q8, ALIA_40B_Q4, ALIALlmClient,
  ALIA_SYSTEM_PREAMBLE, selectAliaModel,
} from "../agent/providers/ALIALlmClient";

describe("selectAliaModel (tabla ROADMAP §6.4)", () => {
  test("NPU → ALIA-3B-Q8", () => {
    expect(selectAliaModel({ ramGB: 32, accelerator: "npu", vramGB: 0 })).toBe(ALIA_3B_Q8);
  });

  test("GPU ≥4GB → ALIA-40B-Q4", () => {
    expect(selectAliaModel({ ramGB: 16, accelerator: "gpu", vramGB: 8 })).toBe(ALIA_40B_Q4);
  });

  test("GPU <4GB cae a perfil CPU", () => {
    expect(selectAliaModel({ ramGB: 32, accelerator: "gpu", vramGB: 2 })).toBe(ALIA_7B_Q8);
    expect(selectAliaModel({ ramGB: 8, accelerator: "gpu", vramGB: 2 })).toBe(ALIA_7B_Q4);
  });

  test("CPU-only: Q8 con ≥16GB, Q4 con menos", () => {
    expect(selectAliaModel({ ramGB: 16, accelerator: "none", vramGB: 0 })).toBe(ALIA_7B_Q8);
    expect(selectAliaModel({ ramGB: 8, accelerator: "none", vramGB: 0 })).toBe(ALIA_7B_Q4);
  });
});

describe("ALIALlmClient", () => {
  test("solo endpoints loopback (ADR-0003)", () => {
    expect(() => new ALIALlmClient("http://alia.gob.es")).toThrow();
    expect(() => new ALIALlmClient("http://192.168.1.10:11434")).toThrow();
    const ok = new ALIALlmClient("http://127.0.0.1:11434");
    expect(ok.modelId.length).toBeGreaterThan(0);
  });

  test("modelId refleja el perfil HW", () => {
    const npu = new ALIALlmClient("http://localhost:11434", { ramGB: 8, accelerator: "npu", vramGB: 0 });
    expect(npu.modelId).toBe(ALIA_3B_Q8.modelId);
    const gpu = new ALIALlmClient("http://localhost:11434", { ramGB: 16, accelerator: "gpu", vramGB: 12 });
    expect(gpu.modelId).toBe(ALIA_40B_Q4.modelId);
  });

  test("override explícito de modelo", () => {
    const c = new ALIALlmClient("http://localhost:11434", undefined, "alia-custom");
    expect(c.modelId).toBe("alia-custom");
  });

  test("el preámbulo castellano existe y menciona lenguas cooficiales", () => {
    expect(ALIA_SYSTEM_PREAMBLE.includes("castellano")).toBe(true);
    expect(ALIA_SYSTEM_PREAMBLE.includes("catalán")).toBe(true);
  });
});
