// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Idle / lock state derivation (ADR-0061 §10). The compositor broadcasts the
// time since the last input event over the `winx:idle` CustomEvent (more
// reliable than DOM events, which the WebView misses while another surface has
// focus). The state machine here is pure so it can be unit-tested.

import { call } from "./_bridge.ts";

/** Coarse activity state derived from the idle duration. */
export type IdleState = "active" | "idle" | "locked";

/** CustomEvent name carrying `{ idleMs }` from the compositor's `input.idle`. */
export const IDLE_EVENT = "winx:idle";

export interface IdleThresholds {
	/** ms of inactivity before entering `idle` (screensaver). */
	idleMs: number;
	/** ms of inactivity before entering `locked`; `0`/absent disables locking. */
	lockMs?: number;
}

/**
 * Pure state machine: map the elapsed idle time to an {@link IdleState}.
 * `locked` takes precedence over `idle`; locking is disabled when `lockMs` is
 * falsy. Negative inputs are treated as `0`.
 */
export function computeIdleState(
	idleMs: number,
	thresholds: IdleThresholds,
): IdleState {
	const elapsed = Math.max(0, idleMs);
	if (thresholds.lockMs && elapsed >= thresholds.lockMs) return "locked";
	if (elapsed >= thresholds.idleMs) return "idle";
	return "active";
}

/** Read the current idle duration (ms) from the compositor. */
export async function idleMs(): Promise<number> {
	const { idleMs: ms } = await call<{ idleMs: number }>("input.idle");
	return ms;
}

/**
 * Subscribe to live idle-duration updates broadcast by the compositor. The
 * callback receives the raw `idleMs`; callers derive the {@link IdleState} via
 * {@link computeIdleState}. Returns an unsubscribe function.
 */
export function subscribe(cb: (idleMs: number) => void): () => void {
	const handler = (ev: Event) => {
		const detail = (ev as CustomEvent<{ idleMs: number }>).detail;
		if (detail && typeof detail.idleMs === "number") cb(detail.idleMs);
	};
	if (typeof globalThis.addEventListener === "function") {
		globalThis.addEventListener(IDLE_EVENT, handler);
	}
	return () => {
		if (typeof globalThis.removeEventListener === "function") {
			globalThis.removeEventListener(IDLE_EVENT, handler);
		}
	};
}

/** Manually lock the session now (Meta+L / UserMenu). */
export async function lock(): Promise<void> {
	await call("session.lock");
}

/** Unlock the session — call ONLY after a successful PAM check (greeter.auth). */
export async function unlock(): Promise<void> {
	await call("session.unlock");
}

/** Compositor-side lock state (source of truth; survives panel restarts). */
export async function locked(): Promise<boolean> {
	const r = await call<{ locked: boolean }>("session.status");
	return !!r?.locked;
}
