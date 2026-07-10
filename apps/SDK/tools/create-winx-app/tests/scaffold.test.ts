// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, test, afterEach } from "bun:test";
import { mkdtempSync, rmSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CLI = join(import.meta.dir, "..", "src", "index.ts");

const created: string[] = [];

function workdir(): string {
  const d = mkdtempSync(join(tmpdir(), "winx-scaffold-"));
  created.push(d);
  return d;
}

async function run(cwd: string, args: string[]): Promise<{ code: number; out: string }> {
  const proc = Bun.spawn({
    cmd: ["bun", CLI, ...args],
    cwd,
    stdout: "pipe",
    stderr: "pipe",
  });
  const out = await new Response(proc.stdout).text();
  const err = await new Response(proc.stderr).text();
  const code = await proc.exited;
  return { code, out: out + err };
}

afterEach(() => {
  for (const d of created.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe("create-winx-app", () => {
  test("scaffolds desktop-app with token replacement", async () => {
    const cwd = workdir();
    const { code } = await run(cwd, [
      "mi-nota",
      "--template",
      "desktop-app",
      "--author",
      "Ada <ada@winxos.eu>",
      "--no-git",
    ]);
    expect(code).toBe(0);

    const root = join(cwd, "mi-nota");
    expect(existsSync(join(root, "manifest.winx.toml"))).toBe(true);
    expect(existsSync(join(root, "src", "App.tsx"))).toBe(true);
    // .scaffold.json must NOT be copied into the generated project.
    expect(existsSync(join(root, ".scaffold.json"))).toBe(false);

    const manifest = readFileSync(join(root, "manifest.winx.toml"), "utf8");
    expect(manifest).toContain('id            = "com.ada.mi-nota"');
    expect(manifest).toContain('name          = "Mi Nota"');
    expect(manifest).toContain('author        = "Ada <ada@winxos.eu>"');

    const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
    expect(pkg.name).toBe("@winxapps/mi-nota");
  });

  test("respects explicit --id and --name", async () => {
    const cwd = workdir();
    const { code } = await run(cwd, [
      "raw-slug",
      "--id",
      "eu.winxos.demo",
      "--name",
      "Demo Bonita",
      "--no-git",
    ]);
    expect(code).toBe(0);
    const manifest = readFileSync(join(cwd, "raw-slug", "manifest.winx.toml"), "utf8");
    expect(manifest).toContain('id            = "eu.winxos.demo"');
    expect(manifest).toContain('name          = "Demo Bonita"');
  });

  test("rejects an invalid --id", async () => {
    const cwd = workdir();
    const { code, out } = await run(cwd, ["bad", "--id", "NotReverseDNS", "--no-git"]);
    expect(code).toBe(1);
    expect(out).toContain("invalid --id");
  });

  test("refuses a non-empty target without --force", async () => {
    const cwd = workdir();
    await run(cwd, ["dup", "--no-git"]);
    const { code, out } = await run(cwd, ["dup", "--no-git"]);
    expect(code).toBe(1);
    expect(out).toContain("not empty");
  });

  test("prints help and exits 0 with --help", async () => {
    const cwd = workdir();
    const { code, out } = await run(cwd, ["--help"]);
    expect(code).toBe(0);
    expect(out).toContain("create-winx-app");
  });
});
