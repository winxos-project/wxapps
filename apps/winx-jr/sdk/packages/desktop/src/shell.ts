// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// JarWinX Shell integration (ADR-0057). The panel routes natural-language
// Spotlight queries to the JarWinX agent over the bridge, which proxies to
// /run/winx/jarwinx.sock.

import { call } from "./_bridge.ts";

/**
 * Send `message` to the JarWinX agent. When `visible` is false the query is
 * answered inline (Spotlight card) without opening the chat window.
 */
export async function sendToChat(
	message: string,
	visible = false,
): Promise<{ response: string }> {
	return call<{ response: string }>("shell.sendToChat", { message, visible });
}
