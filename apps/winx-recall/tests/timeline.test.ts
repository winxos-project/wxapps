// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, it } from "bun:test";
import { filterSnapshots, type Snapshot } from "../src/timeline.ts";

const s = (app: string, title: string): Snapshot => ({ id: app + title, ts: 0, app, title });
const DATA = [s("WinX Code", "App.tsx"), s("Firefox", "docs"), s("WinX Mail", "Build OK")];

describe("winx-recall timeline", () => {
  it("filters by app or title (case-insensitive)", () => {
    expect(filterSnapshots(DATA, "winx").length).toBe(2);
    expect(filterSnapshots(DATA, "app.tsx").length).toBe(1);
    expect(filterSnapshots(DATA, "").length).toBe(3);
    expect(filterSnapshots(DATA, "zzz").length).toBe(0);
  });
});
