#!/usr/bin/env bun
// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors
//
// audit-verify — Validates the BLAKE2s hash chain in ~/.local/share/intelligence/audit.log
// Exit 0 = chain intact; Exit 1 = chain broken or file unreadable.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";

interface AuditEntry {
  ts: string;
  chatId: string;
  tool: string;
  trustLevel: "L0" | "L1" | "L2" | "L3";
  argsHash: string;
  resultHash: string;
  prevHash: string;
  entryHash: string;
}

// ── Hash helper (mirrors AuditLog.ts) ────────────────────────────────────────

async function computeEntryHash(entry: AuditEntry): Promise<string> {
  const partial = `${entry.ts}|${entry.chatId}|${entry.tool}|${entry.trustLevel}|${entry.argsHash}|${entry.resultHash}|${entry.prevHash}`;
  try {
    // biome-ignore lint/suspicious/noExplicitAny: dynamic import for optional dep
    const { blake2s } = await import("@noble/hashes/blake2s") as any;
    const enc = new TextEncoder();
    const hash = blake2s(enc.encode(partial));
    return Array.from(hash as Uint8Array).map(b => b.toString(16).padStart(2, "0")).join("");
  } catch {
    const enc = new TextEncoder();
    const buf = await globalThis.crypto.subtle.digest("SHA-256", enc.encode(partial));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
  }
}

// ── Main ──────────────────────────────────────────────────────────────────────

const LOG_PATH = resolve(homedir(), ".local/share/intelligence/audit.log");
const path = process.argv[2] ?? LOG_PATH;

let raw: string;
try {
  raw = readFileSync(path, "utf8");
} catch (err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  console.error(`audit:verify — cannot read log: ${msg}`);
  process.exit(1);
}

const lines = raw.split("\n").filter(l => l.trim().length > 0);

if (lines.length === 0) {
  console.log("audit:verify — log is empty, nothing to verify.");
  process.exit(0);
}

console.log(`audit:verify — verifying ${lines.length} entries in ${path}`);

let expectedPrev = "0".repeat(64);
let broken = -1;
let brokenReason = "";

for (let i = 0; i < lines.length; i++) {
  let entry: AuditEntry;
  try {
    entry = JSON.parse(lines[i]) as AuditEntry;
  } catch {
    broken = i;
    brokenReason = "JSON parse error";
    break;
  }

  if (entry.prevHash !== expectedPrev) {
    broken = i;
    brokenReason = `prevHash mismatch — expected ${expectedPrev.slice(0, 12)}… got ${entry.prevHash.slice(0, 12)}…`;
    break;
  }

  const expected = await computeEntryHash(entry);
  if (entry.entryHash !== expected) {
    broken = i;
    brokenReason = `entryHash mismatch — expected ${expected.slice(0, 12)}… got ${entry.entryHash.slice(0, 12)}…`;
    break;
  }

  expectedPrev = entry.entryHash;
}

if (broken === -1) {
  console.log(`audit:verify OK — ${lines.length} entries, chain intact.`);
  process.exit(0);
} else {
  console.error(`audit:verify FAIL — chain broken at entry ${broken}: ${brokenReason}`);
  console.error(`  Total entries scanned: ${broken + 1} / ${lines.length}`);
  process.exit(1);
}
