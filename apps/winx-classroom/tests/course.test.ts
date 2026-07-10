// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, it } from "bun:test";
import { type Course, overall, progress } from "../src/course.ts";

const c = (done: boolean[]): Course => ({ id: "x", title: "x", lessons: done.map((d, i) => ({ id: String(i), title: "l", done: d })) });

describe("winx-classroom course", () => {
  it("progress", () => {
    expect(progress(c([true, true, false]))).toBe(67);
    expect(progress(c([]))).toBe(0);
  });
  it("overall", () => {
    expect(overall([c([true, true]), c([false, false])])).toBe(50);
    expect(overall([])).toBe(0);
  });
});
