// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, test } from "bun:test";
import { defaultAppFor, mimeTypeOf, parseMimeApps, serializeMimeApps, setDefaultApp } from "../src/mimeapps.ts";

describe("mimeTypeOf", () => {
  test("maps known extensions", () => {
    expect(mimeTypeOf("a.png")).toBe("image/png");
    expect(mimeTypeOf("README.md")).toBe("text/markdown");
    expect(mimeTypeOf("data.unknownext")).toBe(undefined);
  });
});

describe("mimeapps.list parse/serialize", () => {
  const sample = `# comment\n[Added Associations]\nimage/png=foo.desktop\n[Default Applications]\nimage/png=imageviewer.desktop\ntext/markdown=editor.desktop;other.desktop\n`;
  test("parses only [Default Applications], strips .desktop and extra handlers", () => {
    const m = parseMimeApps(sample);
    expect(m.defaults["image/png"]).toBe("imageviewer");
    expect(m.defaults["text/markdown"]).toBe("editor");
  });
  test("setDefaultApp + serialize round-trip", () => {
    let m = parseMimeApps("[Default Applications]\n");
    m = setDefaultApp(m, "image/png", "imageviewer");
    expect(defaultAppFor(m, "image/png")).toBe("imageviewer");
    const out = serializeMimeApps(m);
    expect(out).toContain("image/png=imageviewer.desktop");
    expect(parseMimeApps(out).defaults["image/png"]).toBe("imageviewer");
  });
});
