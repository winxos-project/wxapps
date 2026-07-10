// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, test } from "bun:test";
import { emptyProfile, getField, setField } from "../src/profile.ts";
import { mergeProfiles } from "../src/merge.ts";

describe("profile", () => {
  test("setField is immutable and getField reads back", () => {
    const p0 = emptyProfile();
    const p1 = setField(p0, "wallpaper", "stars.webp", 100);
    expect(getField<string>(p1, "wallpaper")).toBe("stars.webp");
    expect(Object.keys(p0.fields).length).toBe(0); // p0 sin mutar
  });
});

describe("mergeProfiles (LWW)", () => {
  test("higher timestamp wins per field", () => {
    const a = setField(setField(emptyProfile(), "theme", "dark", 200), "wallpaper", "a.webp", 50);
    const b = setField(setField(emptyProfile(), "theme", "light", 100), "wallpaper", "b.webp", 300);
    const { profile, conflicts } = mergeProfiles(a, b);
    expect(getField(profile, "theme")).toBe("dark");   // a más reciente
    expect(getField(profile, "wallpaper")).toBe("b.webp"); // b más reciente
    expect(conflicts).toEqual([]);
  });
  test("missing field on one side is taken from the other", () => {
    const a = setField(emptyProfile(), "locale", "es_ES", 10);
    const b = setField(emptyProfile(), "dock", ["files"], 10);
    const { profile } = mergeProfiles(a, b);
    expect(getField(profile, "locale")).toBe("es_ES");
    expect(getField(profile, "dock")).toEqual(["files"]);
  });
  test("timestamp tie with different values = conflict, keeps local a", () => {
    const a = setField(emptyProfile(), "theme", "dark", 100);
    const b = setField(emptyProfile(), "theme", "light", 100);
    const { profile, conflicts } = mergeProfiles(a, b);
    expect(getField(profile, "theme")).toBe("dark");
    expect(conflicts).toEqual(["theme"]);
  });
});
