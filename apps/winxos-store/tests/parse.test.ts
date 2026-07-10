// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, test } from "bun:test";
import { parseListOutput, parseSearchOutput } from "../src/parse.ts";

describe("parseListOutput", () => {
  test("skips the 2 header rows and parses name/version/arch/license", () => {
    const out = [
      "NAME        VERSION  ARCH    LICENSE",
      "----------  -------  ------  -------",
      "winx-jr     1.0.0    x86_64  MIT",
      "ollama      0.5.0    x86_64  Apache-2.0",
    ].join("\n");
    expect(parseListOutput(out)).toEqual([
      { name: "winx-jr", version: "1.0.0", arch: "x86_64", license: "MIT" },
      { name: "ollama", version: "0.5.0", arch: "x86_64", license: "Apache-2.0" },
    ]);
  });

  test("rows with fewer than 4 columns are skipped", () => {
    const out = ["HDR", "---", "incomplete 1.0.0 x86_64", "ok 2.0.0 x86_64 MIT"].join("\n");
    expect(parseListOutput(out)).toEqual([
      { name: "ok", version: "2.0.0", arch: "x86_64", license: "MIT" },
    ]);
  });

  test("empty output yields no entries", () => {
    expect(parseListOutput("")).toEqual([]);
    expect(parseListOutput("HDR\n---")).toEqual([]);
  });
});

describe("parseSearchOutput", () => {
  test("parses `name version (arch)` and strips the arch parentheses", () => {
    const out = ["winx-jr 1.0.0 (x86_64)", "ollama 0.5.0 (aarch64)"].join("\n");
    expect(parseSearchOutput(out)).toEqual([
      { name: "winx-jr", version: "1.0.0", arch: "x86_64", license: "" },
      { name: "ollama", version: "0.5.0", arch: "aarch64", license: "" },
    ]);
  });

  test("blank lines and lines with <3 columns are skipped", () => {
    const out = ["", "winx-jr 1.0.0 (x86_64)", "bad 2.0.0", ""].join("\n");
    expect(parseSearchOutput(out)).toEqual([
      { name: "winx-jr", version: "1.0.0", arch: "x86_64", license: "" },
    ]);
  });
});
