// SPDX-License-Identifier: MIT
// fs.* bridge — filesystem operations exposed to Tier 2 apps.

import { readdir, stat, rm, rename, mkdir } from "fs/promises";
import { join, basename } from "path";
import { homedir }        from "os";

export async function handle(
  fn:     string,
  params: Record<string, unknown>,
): Promise<unknown> {
  switch (fn) {
    case "list":   return list(str(params.path));
    case "read":   return readFileB64(str(params.path));
    case "write":  return writeFileB64(str(params.path), str(params.data));
    case "remove": return remove(str(params.path));
    case "trash":  return trash(str(params.path));
    case "rename": return doRename(str(params.from), str(params.to));
    case "mkdir":  return doMkdir(str(params.path), Boolean(params.recursive));
    case "exists": return fileExists(str(params.path));
    // Home real de la sesión: winx-jr hereda HOME del supervisor (identidad del
    // login, §9.89). Las apps corren en el webview sin env — necesitan este RPC.
    case "home":   return { path: process.env.HOME || homedir() };
    default:       throw new Error(`fs.${fn} not implemented`);
  }
}

// ─── read / write (base64; el SDK fs.read/write codifica binario en base64) ──

async function readFileB64(path: string): Promise<string> {
  const buf = await Bun.file(path).arrayBuffer();
  return Buffer.from(buf).toString("base64");
}

async function writeFileB64(path: string, b64: string): Promise<Record<string, never>> {
  await Bun.write(path, Buffer.from(b64, "base64"));
  return {};
}

// ─── list ────────────────────────────────────────────────────────────────────

interface FsEntry {
  name:   string;
  path:   string;
  type:   "dir" | "file";
  isDir:  boolean;        // el SDK @winx/desktop FsEntry usa `isDir` (no `type`)
  size:   number;
  mtime:  number;
  hidden: boolean;
}

async function list(path: string): Promise<FsEntry[]> {
  let entries;
  try {
    entries = await readdir(path, { withFileTypes: true });
  } catch (e: unknown) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === "EACCES" || code === "EPERM") {
      throw Object.assign(new Error(`EPERM: ${path}`), { code: "EPERM" });
    }
    return [];
  }

  const result: FsEntry[] = await Promise.all(
    entries.map(async (e) => {
      const full = join(path, e.name);
      let size = 0, mtime = 0;
      try {
        const s = await stat(full);
        size  = s.size;
        mtime = s.mtimeMs;
      } catch { /* stat can fail on special files */ }
      return {
        name:   e.name,
        path:   full,
        type:   e.isDirectory() ? "dir" : "file",
        isDir:  e.isDirectory(),
        size,
        mtime,
        hidden: e.name.startsWith("."),
      };
    }),
  );

  // Dirs first, then alphabetical (case-insensitive)
  return result.sort((a, b) => {
    if (a.type !== b.type) return a.type === "dir" ? -1 : 1;
    return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  });
}

// ─── remove ──────────────────────────────────────────────────────────────────

async function remove(path: string): Promise<{}> {
  await rm(path, { recursive: true, force: true });
  return {};
}

// ─── trash ───────────────────────────────────────────────────────────────────

async function trash(path: string): Promise<{}> {
  const trashFiles = join(homedir(), ".local", "share", "Trash", "files");
  await mkdir(trashFiles, { recursive: true });

  let dest = join(trashFiles, basename(path));
  if (await fileExists(dest)) dest = `${dest}_${Date.now()}`;

  await rename(path, dest);
  return {};
}

// ─── rename ──────────────────────────────────────────────────────────────────

async function doRename(from: string, to: string): Promise<{}> {
  await rename(from, to);
  return {};
}

// ─── mkdir ───────────────────────────────────────────────────────────────────

async function doMkdir(path: string, recursive: boolean): Promise<{}> {
  await mkdir(path, { recursive });
  return {};
}

// ─── helpers ─────────────────────────────────────────────────────────────────

async function fileExists(path: string): Promise<boolean> {
  try { await stat(path); return true; } catch { return false; }
}

function str(v: unknown): string {
  if (v === undefined || v === null) throw new Error("required path param missing");
  return String(v);
}
