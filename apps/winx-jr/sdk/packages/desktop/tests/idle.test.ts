// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, test } from "bun:test";
import { IDLE_EVENT, computeIdleState, subscribe } from "../src/idle.ts";

describe("computeIdleState (pure)", () => {
	const thresholds = { idleMs: 10_000, lockMs: 30_000 };

	test("active below the idle threshold", () => {
		expect(computeIdleState(0, thresholds)).toBe("active");
		expect(computeIdleState(9_999, thresholds)).toBe("active");
	});

	test("idle between thresholds", () => {
		expect(computeIdleState(10_000, thresholds)).toBe("idle");
		expect(computeIdleState(29_999, thresholds)).toBe("idle");
	});

	test("locked at/above the lock threshold", () => {
		expect(computeIdleState(30_000, thresholds)).toBe("locked");
		expect(computeIdleState(120_000, thresholds)).toBe("locked");
	});

	test("locking disabled when lockMs is falsy", () => {
		expect(computeIdleState(1_000_000, { idleMs: 10_000 })).toBe("idle");
		expect(computeIdleState(1_000_000, { idleMs: 10_000, lockMs: 0 })).toBe(
			"idle",
		);
	});

	test("treats negative durations as zero", () => {
		expect(computeIdleState(-5, thresholds)).toBe("active");
	});
});

describe("subscribe", () => {
	test("forwards idleMs from the compositor event and unsubscribes", () => {
		const seen: number[] = [];
		const unsub = subscribe((ms) => seen.push(ms));

		globalThis.dispatchEvent(
			new CustomEvent(IDLE_EVENT, { detail: { idleMs: 4200 } }),
		);
		expect(seen).toEqual([4200]);

		unsub();
		globalThis.dispatchEvent(
			new CustomEvent(IDLE_EVENT, { detail: { idleMs: 9999 } }),
		);
		expect(seen).toEqual([4200]);
	});
});
