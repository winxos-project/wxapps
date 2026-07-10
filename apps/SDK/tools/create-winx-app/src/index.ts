#!/usr/bin/env bun
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * create-winx-app — scaffolder for `.wxapp` projects.
 *
 * Copies a template from `SDK/templates/<template>/` into a new project
 * directory, applies token replacements declared in the template's optional
 * `.scaffold.json`, then optionally runs `git init` + initial commit.
 *
 * Usage:
 *   bun create winx-app <name> [options]
 *
 * Options:
 *   --template <t>    Template to use (default: desktop-app).
 *   --name <s>        Human-readable app name (default: derived from <name>).
 *   --id <s>          App id, e.g. com.acme.my-app (default: com.<author>.<slug>).
 *   --author <s>      Author string "Name <email>" (default: env or generic).
 *   --description <s> Short description.
 *   --dir <path>      Target directory (default: ./<name>).
 *   --no-git          Skip git init + initial commit.
 *   --force           Allow scaffolding into a non-empty directory.
 *   -h, --help        Show help.
 */

import {
  existsSync,
  readdirSync,
  statSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  cpSync,
  renameSync,
} from "node:fs";
import { join, dirname, basename, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const TEMPLATES = ["desktop-app", "applet", "mcp-tool", "ai-assistant-app"] as const;
const DEFAULT_TEMPLATE = "desktop-app";

// Binary/asset extensions never scanned for token replacement.
const BINARY_EXT = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico",
  ".woff", ".woff2", ".ttf", ".otf", ".wasm", ".zst", ".gz",
]);

// Directories never copied from a template.
const SKIP_DIRS = new Set(["node_modules", "dist", ".git", "build", "target", ".turbo"]);

interface ScaffoldConfig {
  description?: string;
  /** Map of literal template strings -> replacement template (may use {{vars}}). */
  replace?: Record<string, string>;
  /** File/dir name substrings to rename, literal -> replacement template. */
  rename?: Record<string, string>;
}

interface Vars {
  appSlug: string;
  appName: string;
  appId: string;
  author: string;
  authorName: string;
  authorSlug: string;
  description: string;
  year: string;
}

function fail(msg: string): never {
  console.error(`create-winx-app: ${msg}`);
  process.exit(1);
}

function printHelp(): void {
  console.log(`create-winx-app — scaffolder for .wxapp projects

Usage:
  bun create winx-app <name> [options]

Options:
  --template <t>     ${TEMPLATES.join(" | ")}  (default: ${DEFAULT_TEMPLATE})
  --name <s>         Human-readable app name
  --id <s>           App id (default: com.<author>.<slug>)
  --author <s>       "Name <email>"
  --description <s>  Short description
  --dir <path>       Target directory (default: ./<name>)
  --no-git           Skip git init + commit
  --force            Allow non-empty target directory
  -h, --help         Show this help
`);
}

interface ParsedArgs {
  name?: string;
  template: string;
  appName?: string;
  id?: string;
  author?: string;
  description?: string;
  dir?: string;
  git: boolean;
  force: boolean;
}

function parseArgs(argv: string[]): ParsedArgs {
  const out: ParsedArgs = { template: DEFAULT_TEMPLATE, git: true, force: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = (): string => {
      const v = argv[++i];
      if (v === undefined) fail(`missing value for ${a}`);
      return v;
    };
    switch (a) {
      case "-h":
      case "--help":
        printHelp();
        process.exit(0);
        break;
      case "--template": out.template = next(); break;
      case "--name": out.appName = next(); break;
      case "--id": out.id = next(); break;
      case "--author": out.author = next(); break;
      case "--description": out.description = next(); break;
      case "--dir": out.dir = next(); break;
      case "--no-git": out.git = false; break;
      case "--force": out.force = true; break;
      default:
        if (a.startsWith("-")) fail(`unknown option: ${a}`);
        else if (out.name === undefined) out.name = a;
        else fail(`unexpected argument: ${a}`);
    }
  }
  return out;
}

/** Convert an arbitrary string into a kebab-case slug. */
function slugify(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

/** Title-case a slug for the display name ("my-cool-app" -> "My Cool App"). */
function titleize(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

/** Render {{var}} tokens in a string against the vars object. */
function render(tpl: string, vars: Vars): string {
  return tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, key: string) => {
    const v = (vars as Record<string, string>)[key];
    return v === undefined ? `{{${key}}}` : v;
  });
}

function locateTemplatesRoot(): string {
  // index.ts lives at SDK/tools/create-winx-app/src/index.ts
  const here = dirname(fileURLToPath(import.meta.url));
  const candidate = resolve(here, "..", "..", "..", "templates");
  if (existsSync(candidate)) return candidate;
  // Fallback: walk up looking for a "templates" sibling.
  let dir = here;
  for (let i = 0; i < 6; i++) {
    dir = dirname(dir);
    const t = join(dir, "templates");
    if (existsSync(t)) return t;
  }
  fail("could not locate SDK/templates directory");
}

function isDirEmpty(dir: string): boolean {
  if (!existsSync(dir)) return true;
  return readdirSync(dir).length === 0;
}

function loadScaffoldConfig(templateDir: string): ScaffoldConfig {
  const p = join(templateDir, ".scaffold.json");
  if (!existsSync(p)) return {};
  try {
    return JSON.parse(readFileSync(p, "utf8")) as ScaffoldConfig;
  } catch (e) {
    fail(`invalid .scaffold.json in template: ${(e as Error).message}`);
  }
}

/** Recursively gather files under dir (relative paths), skipping SKIP_DIRS and .scaffold.json. */
function gatherFiles(root: string, dir: string, acc: string[]): void {
  for (const entry of readdirSync(dir)) {
    const abs = join(dir, entry);
    const rel = relative(root, abs);
    if (statSync(abs).isDirectory()) {
      if (SKIP_DIRS.has(entry)) continue;
      gatherFiles(root, abs, acc);
    } else {
      if (rel === ".scaffold.json") continue;
      acc.push(rel);
    }
  }
}

function hasBinaryExt(path: string): boolean {
  const dot = path.lastIndexOf(".");
  if (dot < 0) return false;
  return BINARY_EXT.has(path.slice(dot).toLowerCase());
}

async function maybeGitInit(dir: string): Promise<void> {
  const git = Bun.which("git");
  if (!git) {
    console.warn("  (git not found; skipping repo init)");
    return;
  }
  const run = async (args: string[]): Promise<number> =>
    Bun.spawn({ cmd: [git, ...args], cwd: dir, stdout: "ignore", stderr: "ignore" }).exited;
  await run(["init", "-q"]);
  await run(["add", "-A"]);
  await run(["commit", "-q", "-m", "chore: initial scaffold from create-winx-app"]);
}

async function main(): Promise<void> {
  const args = parseArgs(Bun.argv.slice(2));

  if (args.name === undefined) {
    printHelp();
    process.exit(2);
  }
  if (!TEMPLATES.includes(args.template as (typeof TEMPLATES)[number])) {
    fail(`unknown template '${args.template}'. Choose: ${TEMPLATES.join(", ")}`);
  }

  const templatesRoot = locateTemplatesRoot();
  const templateDir = join(templatesRoot, args.template);
  if (!existsSync(templateDir)) fail(`template directory not found: ${templateDir}`);

  const appSlug = slugify(args.name);
  if (!appSlug) fail(`'${args.name}' does not produce a valid slug`);

  const author = args.author ?? process.env.WINX_AUTHOR ?? "WinX Developer <dev@example.com>";
  const authorName = author.replace(/\s*<[^>]*>\s*$/, "").trim() || "WinX Developer";
  const authorSlug = slugify(authorName) || "dev";
  const appName = args.appName ?? titleize(appSlug);
  const appId = args.id ?? `com.${authorSlug}.${appSlug}`;
  const description = args.description ?? `${appName} — a WinX app`;

  // Validate id shape: reverse-DNS-ish, lowercase segments.
  if (!/^[a-z0-9]+(\.[a-z0-9-]+)+$/.test(appId)) {
    fail(`invalid --id '${appId}' (expected reverse-DNS like com.acme.${appSlug})`);
  }

  const vars: Vars = {
    appSlug,
    appName,
    appId,
    author,
    authorName,
    authorSlug,
    description,
    year: String(new Date().getUTCFullYear()),
  };

  const targetDir = resolve(args.dir ?? appSlug);
  if (!isDirEmpty(targetDir) && !args.force) {
    fail(`target directory '${targetDir}' is not empty (use --force to override)`);
  }

  const cfg = loadScaffoldConfig(templateDir);

  // 1. Copy template tree into target (skipping heavy/transient dirs).
  mkdirSync(targetDir, { recursive: true });
  cpSync(templateDir, targetDir, {
    recursive: true,
    filter: (src) => {
      const base = basename(src);
      if (SKIP_DIRS.has(base)) return false;
      if (base === ".scaffold.json") return false;
      return true;
    },
  });

  // 2. Build the replacement table (literal -> rendered value).
  const replacements: Array<[string, string]> = Object.entries(cfg.replace ?? {})
    .map(([from, to]) => [from, render(to, vars)] as [string, string])
    // Longest literals first so substrings (e.g. slug) don't clobber ids.
    .sort((a, b) => b[0].length - a[0].length);

  // 3. Apply replacements to every text file.
  const files: string[] = [];
  gatherFiles(targetDir, targetDir, files);
  let touched = 0;
  for (const rel of files) {
    if (hasBinaryExt(rel)) continue;
    const abs = join(targetDir, rel);
    let text: string;
    try {
      text = readFileSync(abs, "utf8");
    } catch {
      continue;
    }
    let nextText = text;
    for (const [from, to] of replacements) {
      if (from && nextText.includes(from)) nextText = nextText.split(from).join(to);
    }
    // Also render any literal {{vars}} a template author left in place.
    nextText = render(nextText, vars);
    if (nextText !== text) {
      writeFileSync(abs, nextText);
      touched++;
    }
  }

  // 4. Rename declared file/dir name substrings (deepest paths first).
  const renames = Object.entries(cfg.rename ?? {}).map(
    ([from, to]) => [from, render(to, vars)] as [string, string],
  );
  if (renames.length > 0) {
    const all: string[] = [];
    gatherFiles(targetDir, targetDir, all);
    // Sort by depth descending to rename files before their parent dirs.
    all.sort((a, b) => b.split(/[\\/]/).length - a.split(/[\\/]/).length);
    for (const rel of all) {
      let newRel = rel;
      for (const [from, to] of renames) {
        if (newRel.includes(from)) newRel = newRel.split(from).join(to);
      }
      if (newRel !== rel) {
        const fromAbs = join(targetDir, rel);
        const toAbs = join(targetDir, newRel);
        mkdirSync(dirname(toAbs), { recursive: true });
        renameSync(fromAbs, toAbs);
      }
    }
  }

  // 5. Optional git init.
  if (args.git) await maybeGitInit(targetDir);

  // 6. Report.
  const rendered = relative(process.cwd(), targetDir) || ".";
  console.log(`\n  Created ${appName} (${appId})`);
  console.log(`  Template: ${args.template}  •  ${touched} file(s) personalized\n`);
  console.log("  Next steps:");
  console.log(`    cd ${rendered}`);
  console.log("    bun install");
  console.log("    bun run dev        # live dev server (AKI mock)");
  console.log("    bun run build      # build .wxapp for x86_64 + aarch64");
  console.log("    bun run package    # produce a signed .wxpkg\n");
}

main().catch((e) => fail((e as Error).message ?? String(e)));
