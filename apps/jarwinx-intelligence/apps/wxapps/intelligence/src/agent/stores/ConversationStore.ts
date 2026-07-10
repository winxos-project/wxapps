// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * ConversationStore — Persistencia de conversaciones en el sistema de ficheros.
 *
 * Guarda cada sesión como un fichero JSON en:
 *   ~/Documents/intelligence/conversations/<sessionId>.json
 *
 * Accede al FS exclusivamente via AKI (permisos ya declarados en wxapp.toml).
 * En modo mock (WINX_DEV_MOCK=1 o sin AKI disponible) opera en memoria.
 */

export interface StoredMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string; // ISO 8601
  feedback?: "up" | "down";
}

export interface ConversationSummary {
  sessionId: string;
  title: string;      // primera pregunta del usuario (truncada a 72 chars)
  startedAt: string;  // ISO 8601
  messageCount: number;
}

export interface StoredConversation {
  version: 1;
  sessionId: string;
  startedAt: string;
  messages: StoredMessage[];
}

/** Proyecta un ChatMessage (tipo UI) a StoredMessage (tipo persistencia). M3. */
export function toStoredMessage(msg: {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp?: string;
  feedback?: "up" | "down";
}): StoredMessage {
  return {
    id: msg.id,
    role: msg.role,
    content: msg.content,
    timestamp: msg.timestamp ?? new Date().toISOString(),
    ...(msg.feedback ? { feedback: msg.feedback } : {}),
  };
}

// ── Helpers internos ──────────────────────────────────────────────────────────

function isMock(): boolean {
  try {
    // biome-ignore lint/suspicious/noExplicitAny: runtime detection
    const proc = (typeof globalThis !== "undefined" && (globalThis as any).process) as
      | { env?: Record<string, string | undefined>; winxRuntime?: unknown }
      | undefined;
    if (!proc) return true;
    return !("winxRuntime" in proc) && proc.env?.["WINX_DEV_MOCK"] === "1";
  } catch {
    return true;
  }
}

const BASE_PATH = "~/Documents/intelligence/conversations";

function sessionPath(sessionId: string): string {
  return `${BASE_PATH}/${sessionId}.json`;
}

// ── ConversationStore ─────────────────────────────────────────────────────────

export class ConversationStore {
  /** Conversaciones en memoria (modo mock o caché) */
  private cache: Map<string, StoredConversation> = new Map();

  /** AKI bridge inyectado. Null = modo mock. */
  private aki: { invoke: (tool: string, args: Record<string, unknown>) => Promise<unknown> } | null;

  constructor(
    aki: { invoke: (tool: string, args: Record<string, unknown>) => Promise<unknown> } | null = null
  ) {
    this.aki = aki;
  }

  /**
   * Persiste (o actualiza) una conversación.
   * @param sessionId  Identificador único de la sesión (e.g. "session-1717008000000")
   * @param messages   Mensajes del chat en formato serializable
   */
  async save(sessionId: string, messages: StoredMessage[]): Promise<void> {
    if (messages.length === 0) return;

    const conversation: StoredConversation = {
      version: 1,
      sessionId,
      startedAt: messages[0]?.timestamp ?? new Date().toISOString(),
      messages,
    };

    this.cache.set(sessionId, conversation);

    if (!this.aki || isMock()) return;

    try {
      await this.aki.invoke("fs.write", {
        path: sessionPath(sessionId),
        content: JSON.stringify(conversation, null, 2),
        encoding: "utf-8",
      });
    } catch {
      // No lanzar — la persistencia es best-effort; el estado en memoria es la verdad.
    }
  }

  /**
   * Carga una conversación desde disco (o caché).
   * Devuelve null si no existe.
   */
  async load(sessionId: string): Promise<StoredConversation | null> {
    if (this.cache.has(sessionId)) {
      return this.cache.get(sessionId) ?? null;
    }
    if (!this.aki || isMock()) return null;

    try {
      const result = await this.aki.invoke("fs.read", {
        path: sessionPath(sessionId),
        encoding: "utf-8",
      }) as { content: string };

      const conversation = JSON.parse(result.content) as StoredConversation;
      this.cache.set(sessionId, conversation);
      return conversation;
    } catch {
      return null;
    }
  }

  /**
   * Lista todas las conversaciones disponibles (de más reciente a más antigua).
   */
  async list(): Promise<ConversationSummary[]> {
    // Incluir las de memoria primero
    const memSummaries: ConversationSummary[] = Array.from(this.cache.values()).map(
      (conv) => this.toSummary(conv)
    );

    if (!this.aki || isMock()) {
      return memSummaries.sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    }

    try {
      const result = await this.aki.invoke("fs.list", {
        path: BASE_PATH,
      }) as { entries: { name: string; type: string }[] };

      const diskSummaries: ConversationSummary[] = [];

      for (const entry of result.entries) {
        if (entry.type !== "file" || !entry.name.endsWith(".json")) continue;
        const sessionId = entry.name.replace(/\.json$/, "");
        if (!this.cache.has(sessionId)) {
          const conv = await this.load(sessionId);
          if (conv) diskSummaries.push(this.toSummary(conv));
        }
      }

      return [...memSummaries, ...diskSummaries].sort((a, b) =>
        b.startedAt.localeCompare(a.startedAt)
      );
    } catch {
      return memSummaries;
    }
  }

  /** Extrae el texto plano de todos los mensajes de una sesión. */
  async extractText(sessionId: string): Promise<string> {
    const conv = await this.load(sessionId);
    if (!conv) return "";
    return conv.messages
      .map((m) => `[${m.role}] ${m.content}`)
      .join("\n");
  }

  private toSummary(conv: StoredConversation): ConversationSummary {
    const firstUser = conv.messages.find((m) => m.role === "user");
    const rawTitle = firstUser?.content ?? "Sin título";
    return {
      sessionId: conv.sessionId,
      title: rawTitle.length > 72 ? rawTitle.slice(0, 69) + "…" : rawTitle,
      startedAt: conv.startedAt,
      messageCount: conv.messages.length,
    };
  }
}
