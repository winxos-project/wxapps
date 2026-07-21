// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Bridge AKI REAL para el wxapp intelligence en WinX OS: reenvía las tools al
// runtime winx-jr vía globalThis.__winxBridge.call(method, params). El router
// de winx-jr enruta el namespace ("ipc"/"aki"/…) → proxyTool → winx-akid
// (/run/winx/aki.sock) → allowlist → el daemon (p.ej. /run/winx/jarwinx.sock).
// Sin __winxBridge (dev/host) se usa el mock (ver createAkiBridge en mock.ts).

import type { AkiBridge, AkiToolId, AkiResult, AkiStreamEvent, AkiToolMeta } from "./index";

interface WinxBridge {
  call?: (method: string, params?: Record<string, unknown>) => Promise<unknown>;
  invoke?: (method: string, params?: Record<string, unknown>) => Promise<unknown>;
  stream?: (method: string, params?: Record<string, unknown>) => AsyncIterable<unknown>;
}

function getBridge(): WinxBridge | null {
  const b = (globalThis as { __winxBridge?: WinxBridge }).__winxBridge;
  return b && (b.call || b.invoke) ? b : null;
}

/** True si estamos en el runtime WinX (hay __winxBridge). */
export function hasWinxBridge(): boolean {
  return getBridge() !== null;
}

export class RealAkiBridge implements AkiBridge {
  async invoke(tool: AkiToolId, args: Record<string, unknown>): Promise<AkiResult> {
    const b = getBridge();
    if (!b) throw new Error("AKI: __winxBridge no disponible");
    const fn = b.call ?? b.invoke!;
    const r = await fn(tool, args);
    return (r ?? {}) as AkiResult;
  }

  async *stream(tool: AkiToolId, args: Record<string, unknown>): AsyncIterable<AkiStreamEvent> {
    const b = getBridge();
    if (!b) return;
    if (b.stream) {
      for await (const ev of b.stream(tool, args)) {
        yield ev as AkiStreamEvent;
      }
      return;
    }
    // Sin stream nativo: una sola respuesta (el cliente del app ya colapsa a un
    // chunk; el streaming incremental llm.delta es trabajo futuro).
    const one = await this.invoke(tool, args);
    if (one) yield { type: "result", payload: one };
  }

  async listTools(): Promise<AkiToolMeta[]> {
    try {
      const r = await this.invoke("aki.listTools" as AkiToolId, {});
      const tools = (r as { tools?: AkiToolMeta[] }).tools;
      return Array.isArray(tools) ? tools : [];
    } catch {
      return [];
    }
  }

  disconnect(): void {
    /* one-shot por llamada: nada que cerrar */
  }
}
