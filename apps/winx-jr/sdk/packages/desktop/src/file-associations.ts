// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Canonical file-association registry (ADR-0061 §6.1). Maps file extensions to
// the handler app launched on double-click and the icon shown in FilesApp.
// User overrides live in ~/.config/winx/file-associations.toml and are merged
// on top of this base map by the panel at runtime.

/** A handler app id (matches the dock / launcher app registry). */
export type AppId = string;

export interface FileAssociation {
	/** Lower-case extensions WITHOUT the leading dot. */
	extensions: string[];
	mimeTypes?: string[];
	handler: AppId;
	/** Icon name in @winx/icons (optional; FilesApp falls back to a generic). */
	icon?: string;
}

/** Fallback handler used when no association matches. */
export const FALLBACK_HANDLER: AppId = "editor";

/** Base associations shipped in every WinX ISO (ADR-0061 §6.1 table). */
export const FILE_ASSOCIATIONS: ReadonlyArray<FileAssociation> = [
	{
		extensions: [
			"txt",
			"md",
			"json",
			"yaml",
			"yml",
			"toml",
			"sh",
			"ts",
			"tsx",
			"js",
			"jsx",
			"css",
			"html",
			"log",
			"csv",
		],
		handler: "editor",
		icon: "file-text",
	},
	{
		extensions: ["jpg", "jpeg", "png", "gif", "webp", "svg", "bmp", "avif"],
		mimeTypes: [
			"image/jpeg",
			"image/png",
			"image/gif",
			"image/webp",
			"image/svg+xml",
		],
		handler: "imageviewer",
		icon: "file-image",
	},
];

/** Extract the lower-case extension (no dot) from a filename, or "". */
export function extensionOf(filename: string): string {
	const base = filename.split(/[\\/]/).pop() ?? filename;
	const dot = base.lastIndexOf(".");
	// No extension, or dotfile with no further extension (".bashrc").
	if (dot <= 0) return "";
	return base.slice(dot + 1).toLowerCase();
}

/**
 * Resolve the handler app for `filename` using `overrides` first (a map of
 * extension → appId), then the base {@link FILE_ASSOCIATIONS}, finally the
 * {@link FALLBACK_HANDLER}. Pure and case-insensitive.
 */
export function handlerFor(
	filename: string,
	overrides: Readonly<Record<string, AppId>> = {},
): AppId {
	const ext = extensionOf(filename);
	if (!ext) return FALLBACK_HANDLER;
	if (overrides[ext]) return overrides[ext];
	for (const assoc of FILE_ASSOCIATIONS) {
		if (assoc.extensions.includes(ext)) return assoc.handler;
	}
	return FALLBACK_HANDLER;
}

/** Resolve the icon name for `filename`, or `undefined` when none is defined. */
export function iconFor(filename: string): string | undefined {
	const ext = extensionOf(filename);
	if (!ext) return undefined;
	for (const assoc of FILE_ASSOCIATIONS) {
		if (assoc.extensions.includes(ext)) return assoc.icon;
	}
	return undefined;
}
