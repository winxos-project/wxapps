// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, it } from "bun:test";
import { overallProgress, summarize } from "../src/sync.ts";
import type { SyncDevice, SyncFolder } from "../src/sidecar.ts";

const folder = (completion: number, paused = false): SyncFolder =>
  ({ id: "x", label: "x", paused, state: "idle", completion });
const dev = (connected: boolean): SyncDevice => ({ id: "x", name: "x", connected });

describe("winx-sync helpers", () => {
  it("overallProgress averages active folders", () => {
    expect(overallProgress([folder(100), folder(72)])).toBe(86);
    expect(overallProgress([folder(50), folder(0, true)])).toBe(50); // paused excluded
    expect(overallProgress([])).toBe(100);
  });
  it("summarize counts connected devices", () => {
    expect(summarize([folder(100)], [dev(true), dev(false)])).toBe("100% · 1 carpeta(s) · 1/2 dispositivo(s)");
  });
});
