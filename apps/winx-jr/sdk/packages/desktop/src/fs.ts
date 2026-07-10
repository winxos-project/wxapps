// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { call } from "./_bridge.ts";

export interface FsEntry {
	name: string;
	path: string;
	isDir: boolean;
	size: number;
	mtime: number;
}

export async function list(path: string): Promise<FsEntry[]> {
	return call<FsEntry[]>("fs.list", { path }).then((r) => (Array.isArray(r) ? r : []));
}

export async function read(path: string): Promise<Uint8Array> {
	const b64 = await call<string>("fs.read", { path });
	return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

export async function write(path: string, data: Uint8Array): Promise<void> {
	let bin = "";
	for (const byte of data) bin += String.fromCharCode(byte);
	await call("fs.write", { path, data: btoa(bin) });
}

export async function remove(path: string): Promise<void> {
	await call("fs.remove", { path });
}

export async function mkdir(path: string, recursive = false): Promise<void> {
	await call("fs.mkdir", { path, recursive });
}

export async function rename(from: string, to: string): Promise<void> {
	await call("fs.rename", { from, to });
}

export async function trash(path: string): Promise<void> {
	await call("fs.trash", { path });
}

/** Home real del usuario de la sesión (winx-jr hereda HOME del supervisor). */
export async function home(): Promise<string> {
	return call<{ path: string }>("fs.home", {}).then((r) => r?.path || "/root");
}

// ── FreeDesktop Trash Spec 1.0 (ADR-0061 §5) ───────────────────────────────

/** An item currently in `~/.local/share/Trash/`. */
export interface TrashItem {
	name: string;
	originalPath: string;
	/** ISO-8601 deletion date as recorded in the `.trashinfo`. */
	trashedAt: string;
	size: number;
	trashInfoPath: string;
}

/** Result of trashing one path. */
export interface TrashResult {
	path: string;
	ok: boolean;
	trashInfoPath?: string;
	error?: string;
}

/** Move one or more paths to the FreeDesktop trash. */
export async function trashMany(paths: string[]): Promise<TrashResult[]> {
	return call<TrashResult[]>("fs.trash", { paths }).then((r) => (Array.isArray(r) ? r : []));
}

/** List every item currently in the trash. */
export async function trashList(): Promise<TrashItem[]> {
	return call<TrashItem[]>("fs.trash.list").then((r) => (Array.isArray(r) ? r : []));
}

/** Restore a trashed item to its original location. */
export async function trashRestore(trashInfoPath: string): Promise<void> {
	await call("fs.trash.restore", { trashInfoPath });
}

/** Permanently empty the trash (requires human consent — L3). */
export async function trashEmpty(): Promise<{ count: number; bytes: number }> {
	return call<{ count: number; bytes: number }>("fs.trash.empty");
}

// ── Recursive search (ADR-0061 §7.3) ───────────────────────────────────────

export interface SearchResult {
	path: string;
	name: string;
	/** ISO-8601 last-modified time. */
	modified: string;
	size: number;
	snippet?: string;
}

/**
 * Recursive file search rooted at `root` (default `~`). The broker LRU-caches
 * identical queries (TTL 30 s) and returns partial results when `timeout`
 * (ms, default 3000) is exceeded.
 */
export async function search(
	query: string,
	opts: { root?: string; maxResults?: number; timeout?: number } = {},
): Promise<SearchResult[]> {
	return call<SearchResult[]>("fs.search", { query, ...opts }).then((r) => (Array.isArray(r) ? r : []));
}

// NT virtual path mapping (delegated to libwinxnt).
export async function ntToPosix(nt: string): Promise<string> {
	return call<string>("fs.ntToPosix", { nt });
}

export async function posixToNt(posix: string): Promise<string> {
	return call<string>("fs.posixToNt", { posix });
}
