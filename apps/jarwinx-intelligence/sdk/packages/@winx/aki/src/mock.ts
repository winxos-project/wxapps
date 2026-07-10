// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * Implementación mock de @winx/aki para desarrollo local.
 * Activa cuando WINX_DEV_MOCK=1 o cuando no hay AKI disponible.
 */

import type {
  AkiBridge,
  AkiToolId,
  AkiToolMeta,
  AkiResult,
  AkiStreamEvent,
} from "./index";

/** Lista de tools disponibles en el mock. */
const MOCK_TOOLS: AkiToolMeta[] = [
  {
    id: "fs.list",
    description: "Lista el contenido de un directorio",
    schema: {
      type: "object",
      properties: { path: { type: "string", description: "Ruta del directorio" } },
      required: ["path"],
    },
    dynamic: false,
  },
  {
    id: "fs.read",
    description: "Lee el contenido de un fichero",
    schema: {
      type: "object",
      properties: {
        path: { type: "string", description: "Ruta del fichero" },
        encoding: { type: "string", description: "Codificación (utf-8 por defecto)" },
      },
      required: ["path"],
    },
    dynamic: false,
  },
  {
    id: "fs.write",
    description: "Escribe contenido en un fichero",
    schema: {
      type: "object",
      properties: {
        path: { type: "string" },
        content: { type: "string" },
        encoding: { type: "string" },
      },
      required: ["path", "content"],
    },
    dynamic: false,
  },
  {
    id: "notifications.send",
    description: "Envía una notificación del sistema",
    schema: {
      type: "object",
      properties: {
        title: { type: "string" },
        body: { type: "string" },
      },
      required: ["title", "body"],
    },
    dynamic: false,
  },
  {
    id: "clipboard.read",
    description: "Lee el contenido del portapapeles",
    schema: { type: "object", properties: {} },
    dynamic: false,
  },
  {
    id: "clipboard.write",
    description: "Escribe en el portapapeles",
    schema: {
      type: "object",
      properties: { text: { type: "string" } },
      required: ["text"],
    },
    dynamic: false,
  },
];

/** Respuestas mock para cada tool. */
function mockInvoke(tool: AkiToolId, args: Record<string, unknown>): AkiResult {
  switch (tool) {
    case "fs.list":
      return {
        entries: [
          { name: "conversaciones", type: "directory", size: 0, mtime: new Date().toISOString() },
          { name: "tools-generadas", type: "directory", size: 0, mtime: new Date().toISOString() },
          { name: "knowledge.json", type: "file", size: 2048, mtime: new Date().toISOString() },
        ],
      };

    case "fs.read":
      return {
        content: `[MOCK] Contenido del fichero: ${String(args.path ?? "")}`,
        encoding: args.encoding ?? "utf-8",
      };

    case "fs.write":
      console.log(`[AKI MOCK] fs.write → ${String(args.path)}`);
      return { success: true };

    case "notifications.send":
      console.log(`[AKI MOCK] Notificación: ${String(args.title)} — ${String(args.body)}`);
      return { id: `notif-${Date.now()}` };

    case "clipboard.read":
      return { text: "[MOCK] Contenido del portapapeles" };

    case "clipboard.write":
      console.log(`[AKI MOCK] Clipboard ← ${String(args.text)}`);
      return { success: true };

    default:
      if (String(tool).startsWith("dynamic.")) {
        console.log(`[AKI MOCK] Tool dinámica invocada: ${tool}`, args);
        return { result: `[MOCK] Resultado de ${tool}` };
      }
      throw new Error(`[AKI MOCK] Tool desconocida: ${tool}`);
  }
}

/** Implementación mock de AkiBridge. */
class MockAkiBridge implements AkiBridge {
  private connected = true;
  private dynamicTools: AkiToolMeta[] = [];

  async invoke(tool: AkiToolId, args: Record<string, unknown>): Promise<AkiResult> {
    if (!this.connected) throw new Error("AKI desconectado");
    // Simular latencia de red/AKI
    await new Promise((r) => setTimeout(r, 30));
    return mockInvoke(tool, args);
  }

  async *stream(tool: AkiToolId, args: Record<string, unknown>): AsyncIterable<AkiStreamEvent> {
    console.log(`[AKI MOCK] Stream iniciado: ${tool}`, args);
    for (let i = 0; i < 3; i++) {
      await new Promise((r) => setTimeout(r, 200));
      yield { type: "event", payload: { index: i, tool } };
    }
  }

  async listTools(): Promise<AkiToolMeta[]> {
    return [...MOCK_TOOLS, ...this.dynamicTools];
  }

  /** Registra una tool dinámica generada por el agente (solo en mock). */
  registerDynamicTool(meta: AkiToolMeta): void {
    this.dynamicTools.push(meta);
  }

  disconnect(): void {
    this.connected = false;
  }
}

/** Singleton del bridge en modo mock. */
let _mockInstance: MockAkiBridge | null = null;

/**
 * Crea (o reutiliza) el cliente AKI.
 * En el runtime WinX OS (hay globalThis.__winxBridge) devuelve el bridge REAL
 * que reenvía a winx-jr → winx-akid → jarwinx.sock. En dev/host (sin bridge)
 * cae al mock. Antes SIEMPRE devolvía el mock → la app nunca hablaba con el
 * daemon aunque se empaquetara.
 */
export async function createAkiBridge(): Promise<AkiBridge> {
  const { RealAkiBridge, hasWinxBridge } = await import("./real");
  if (hasWinxBridge()) {
    return new RealAkiBridge();
  }
  if (!_mockInstance) {
    _mockInstance = new MockAkiBridge();
  }
  return _mockInstance;
}

/** Alias de clase para compatibilidad con el patrón `new Aki()` de AGENTS.md §5.3 */
export class Aki {
  private bridge: MockAkiBridge = new MockAkiBridge();

  async invoke(tool: AkiToolId, args: Record<string, unknown>): Promise<AkiResult> {
    return this.bridge.invoke(tool, args);
  }

  async listTools(): Promise<AkiToolMeta[]> {
    return this.bridge.listTools();
  }

  async *stream(tool: AkiToolId, args: Record<string, unknown>): AsyncIterable<AkiStreamEvent> {
    yield* this.bridge.stream(tool, args);
  }
}
