// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Public API of @winxos/aki. The concrete implementation of the ambient
// `declare` bindings below is injected by the winx-jr runtime at load time;
// tests use the in-memory mock from ./testing.

import type { MCPTools } from "./tools";

export type ToolName = keyof MCPTools;
export type ToolArgs<T extends ToolName> = MCPTools[T]["args"];
export type ToolResult<T extends ToolName> = MCPTools[T]["result"];

export interface StreamChunk {
	type: "content" | "done";
	content?: string;
	totalTokens?: number;
	elapsedMs?: number;
}

export interface AKIClient {
	call<T extends ToolName>(name: T, args: ToolArgs<T>): Promise<ToolResult<T>>;
	stream<T extends ToolName>(
		name: T,
		args: ToolArgs<T>,
		opts?: { signal?: AbortSignal },
	): AsyncIterable<StreamChunk>;
	isToolAvailable(name: string): Promise<boolean>;
}

// The winx-jr host injects the transport as `globalThis.__winxBridge`
// (invoke/stream — see @winxos/web-bridge). Older builds relied on the host
// also replacing these bindings at load time via a `declare`; that broke
// bundling with stock `bun build` (a `declare` emits no JS). The runtime
// implementations below read the injected transport directly, so the package
// bundles on every target while staying compatible with the host.

interface InjectedBridge {
	// El host de winx-jr / winx-runtime inyecta `call`; el web-bridge usa `invoke`.
	// Se aceptan ambos por compatibilidad.
	call?(method: string, params?: Record<string, unknown>): Promise<unknown>;
	invoke?(method: string, params?: Record<string, unknown>): Promise<unknown>;
	stream?(
		method: string,
		params?: Record<string, unknown>,
	): AsyncIterable<unknown>;
}

function injectedBridge(): InjectedBridge | undefined {
	return (globalThis as { __winxBridge?: InjectedBridge }).__winxBridge;
}

function bridgeInvoke(
	bridge: InjectedBridge,
	method: string,
	params: Record<string, unknown>,
): Promise<unknown> {
	const fn = bridge.call ?? bridge.invoke;
	if (!fn) return Promise.reject(new Error(`AKI transport missing call/invoke (${method})`));
	return fn.call(bridge, method, params);
}

function akiClient(): AKIClient {
	return {
		async call(name, args) {
			const bridge = injectedBridge();
			if (!bridge) throw new Error(`AKI unavailable (called ${String(name)})`);
			return (await bridgeInvoke(
				bridge,
				String(name),
				args as Record<string, unknown>,
			)) as never;
		},
		async *stream(name, args) {
			const bridge = injectedBridge();
			if (!bridge?.stream)
				throw new Error(`AKI stream unavailable (${String(name)})`);
			for await (const chunk of bridge.stream(
				String(name),
				args as Record<string, unknown>,
			)) {
				yield chunk as StreamChunk;
			}
		},
		async isToolAvailable() {
			// The broker enforces entitlements at call time; presence of the
			// transport is the best signal available without an introspection RPC.
			return injectedBridge() !== undefined;
		},
	};
}

// El cliente es sin estado (lee el bridge global en cada llamada): un singleton
// estable evita recrear dependencias en cada render (p. ej. stores memoizados).
const AKI_SINGLETON = akiClient();

/** React hook returning the AKI client bound to the current window's session. */
export function useAKI(): AKIClient {
	return AKI_SINGLETON;
}

/** Headless: register MCP tools provided by this app to the system. */
export interface MCPTool {
	name: string;
	description: string;
	inputSchema: Record<string, unknown>;
	outputSchema?: Record<string, unknown>;
	handler: (args: Record<string, unknown>) => Promise<unknown>;
}

/**
 * Register MCP tools with the host. Forwarded to the injected bridge when the
 * host exposes `registerMCPTools`; a no-op otherwise (so UI bundles link).
 */
export function registerMCPTools(tools: MCPTool[]): void {
	const bridge = injectedBridge() as
		| (InjectedBridge & { registerMCPTools?: (t: MCPTool[]) => void })
		| undefined;
	bridge?.registerMCPTools?.(tools);
}

/** Keep the process alive listening for MCP requests (for headless apps). */
export function runDaemon(): Promise<never> {
	// Resolves never; the host keeps the event loop alive for headless apps.
	return new Promise<never>(() => {});
}

export type { MCPTools };

export { useClipboard, type ClipboardApi } from "./clipboard";
