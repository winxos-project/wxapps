// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, test } from "bun:test";
import {
	FALLBACK_HANDLER,
	extensionOf,
	handlerFor,
	iconFor,
} from "../src/file-associations.ts";

describe("extensionOf", () => {
	test("extracts the lower-case extension", () => {
		expect(extensionOf("photo.JPG")).toBe("jpg");
		expect(extensionOf("/home/u/notes.md")).toBe("md");
		expect(extensionOf("C:\\Users\\a\\readme.TXT")).toBe("txt");
	});

	test("returns '' for no extension or dotfiles", () => {
		expect(extensionOf("Makefile")).toBe("");
		expect(extensionOf(".bashrc")).toBe("");
	});

	test("uses the last dot for multi-dot names", () => {
		expect(extensionOf("archive.tar.gz")).toBe("gz");
	});
});

describe("handlerFor", () => {
	test("routes text/code to the editor", () => {
		expect(handlerFor("a.ts")).toBe("editor");
		expect(handlerFor("data.csv")).toBe("editor");
	});

	test("routes images to the image viewer", () => {
		expect(handlerFor("pic.png")).toBe("imageviewer");
		expect(handlerFor("logo.SVG")).toBe("imageviewer");
	});

	test("falls back for unknown extensions", () => {
		expect(handlerFor("mystery.xyz")).toBe(FALLBACK_HANDLER);
		expect(handlerFor("Makefile")).toBe(FALLBACK_HANDLER);
	});

	test("user overrides win over the base map", () => {
		expect(handlerFor("pic.png", { png: "mspaint" })).toBe("mspaint");
	});
});

describe("iconFor", () => {
	test("returns the registered icon name", () => {
		expect(iconFor("a.ts")).toBe("file-text");
		expect(iconFor("pic.png")).toBe("file-image");
	});

	test("returns undefined for unknown extensions", () => {
		expect(iconFor("mystery.xyz")).toBeUndefined();
	});
});
