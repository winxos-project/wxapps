// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Dock badge bridge (ADR-0061 §1.4). Apps publish an unread count / alert dot
// that the panel host renders on the dock icon. Cleared by passing `null`.

import { call } from "./_bridge.ts";

/** Badge value: a count, the literal `"alert"` dot, or `null` to clear. */
export type BadgeValue = number | "alert" | null;

/**
 * Set (or clear) the dock badge for `appId`. The panel host persists nothing —
 * badges are ephemeral UI state propagated to the dock via the bridge.
 */
export async function set(appId: string, value: BadgeValue): Promise<void> {
	await call("dock.badge", { appId, value });
}

/** Clear the badge for `appId` (equivalent to `set(appId, null)`). */
export async function clear(appId: string): Promise<void> {
	await call("dock.badge", { appId, value: null });
}
