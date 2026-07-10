// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import { describe, expect, test } from "bun:test";
import {
  LARGE_MODEL,
  LIGHT_MODEL,
  hardwareProfileFromEnv,
  resolveDefaultModelId,
  selectDefaultModel,
  type HardwareProfile,
} from "../agent/providers/model-selection";

describe("ADR-0046 — selección de modelo por hardware", () => {
  test("equipo modesto (<16 GB, sin acelerador) → modelo ligero", () => {
    const hw: HardwareProfile = { ramGB: 8, accelerator: "none", vramGB: 0 };
    expect(selectDefaultModel(hw)).toBe(LIGHT_MODEL);
  });

  test("16 GB sin acelerador → modelo ligero (conservador)", () => {
    const hw: HardwareProfile = { ramGB: 16, accelerator: "none", vramGB: 0 };
    expect(selectDefaultModel(hw)).toBe(LIGHT_MODEL);
  });

  test("GPU con 16 GB RAM pero VRAM insuficiente → modelo ligero", () => {
    const hw: HardwareProfile = { ramGB: 16, accelerator: "gpu", vramGB: 4 };
    expect(selectDefaultModel(hw)).toBe(LIGHT_MODEL);
  });

  test("GPU con 16 GB RAM y 8 GB VRAM → modelo grande", () => {
    const hw: HardwareProfile = { ramGB: 16, accelerator: "gpu", vramGB: 8 };
    expect(selectDefaultModel(hw)).toBe(LARGE_MODEL);
  });

  test("NPU con 16 GB RAM → modelo grande", () => {
    const hw: HardwareProfile = { ramGB: 16, accelerator: "npu", vramGB: 0 };
    expect(selectDefaultModel(hw)).toBe(LARGE_MODEL);
  });

  test("NPU pero <16 GB RAM → modelo ligero", () => {
    const hw: HardwareProfile = { ramGB: 8, accelerator: "npu", vramGB: 0 };
    expect(selectDefaultModel(hw)).toBe(LIGHT_MODEL);
  });

  test("hardwareProfileFromEnv: fallback conservador sin pistas", () => {
    const hw = hardwareProfileFromEnv({});
    expect(hw.ramGB).toBe(8);
    expect(hw.accelerator).toBe("none");
    expect(hw.vramGB).toBe(0);
  });

  test("hardwareProfileFromEnv: lee pistas de entorno", () => {
    const hw = hardwareProfileFromEnv({
      WINX_HW_RAM_GB: "32",
      WINX_HW_ACCEL: "npu",
      WINX_HW_VRAM_GB: "0",
    });
    expect(hw).toEqual({ ramGB: 32, accelerator: "npu", vramGB: 0 });
  });

  test("resolveDefaultModelId: respeta override JARWINX_MODEL_ID", () => {
    const id = resolveDefaultModelId({ JARWINX_MODEL_ID: "custom-model:latest" });
    expect(id).toBe("custom-model:latest");
  });

  test("resolveDefaultModelId: deriva del HW cuando no hay override", () => {
    const id = resolveDefaultModelId({ WINX_HW_RAM_GB: "8" });
    expect(id).toBe(LIGHT_MODEL.modelId);
  });
});
