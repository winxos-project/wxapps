// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { call } from "./_bridge.ts";

export interface Tool {
  name: string;
  description: string;
  inputSchema: unknown;
}

export interface ToolResult {
  content: ReadonlyArray<{ type: "text" | "image"; text?: string; data?: string }>;
  isError?: boolean;
}

export async function listTools(): Promise<Tool[]> {
  return call<Tool[]>("aki.listTools").then((r) => (Array.isArray(r) ? r : []));
}

export async function callTool(name: string, args: Record<string, unknown>): Promise<ToolResult> {
  return call<ToolResult>("aki.callTool", { name, args });
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export async function chat(messages: ChatMessage[]): Promise<string> {
  return call<string>("aki.chat", { messages });
}

// ── Permisos del catálogo AKI (ADR-0016): la UI Settings→IA gobierna los grants
// (agente, tool). El broker winx-akid aplica deny-all a las tools L2/L3. ──────

export interface AkiGrant {
  agent: string;
  tool: string;
  /** Nivel de la tool: "L1" | "L2" | "L3". */
  level: string;
}

export async function perms(): Promise<{ grants: AkiGrant[] }> {
  return call<{ grants: AkiGrant[] }>("aki.perms");
}

export async function grant(agent: string, tool: string): Promise<void> {
  await call("aki.grant", { agent, tool });
}

export async function revoke(agent: string, tool: string): Promise<void> {
  await call("aki.revoke", { agent, tool });
}
