// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * ConversationLedger (M8.2) — registro de la actividad del Buddy reutilizando el
 * `AuditLog` (BLAKE2s hash-chain) como backend. Cada evento del Buddy se ancla en
 * la cadena append-only en formato NDJSON compatible con `AuditLog`, de modo que
 * la actividad autónoma es auditable y verificable igual que las tools.
 */

import type { AuditLog } from "../stores/AuditLog";
import type { BuddyEvent } from "./types";

export class ConversationLedger {
  constructor(private readonly audit: AuditLog) {}

  /** Ancla un evento del Buddy en la cadena de auditoría. */
  async record(event: BuddyEvent): Promise<void> {
    await this.audit.append({
      chatId: "buddy",
      tool: `buddy.${event.source}`,
      trustLevel: "L1",
      args: { classification: event.classification, title: event.title },
      result: { detail: event.detail ?? "", suggestion: event.suggestion ?? "" },
    });
  }

  /** Verifica la integridad de la cadena (delegada a AuditLog). */
  async verify(): Promise<{ valid: boolean; brokenAt?: number }> {
    return this.audit.verify();
  }

  /** Número de entradas ancladas. */
  size(): number {
    return this.audit.getBuffer().length;
  }
}
