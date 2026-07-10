// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Modelo de correo (ADR-0068 §EXP-9.1): direcciones, mensajes, conteo de no
// leídos y agrupación en hilos (In-Reply-To / References). Puro y testeable; el
// transporte IMAP/SMTP es del host/runtime (red opt-in).

export interface Address {
  name?: string;
  email: string;
}

export interface Message {
  id: string;
  from: Address;
  to: Address[];
  subject: string;
  /** ms epoch. */
  date: number;
  messageId: string;
  inReplyTo?: string;
  references?: string[];
  read: boolean;
  folder: string;
}

/** Parsea "Nombre <correo@dominio>" o "correo@dominio". */
export function parseAddress(raw: string): Address {
  const m = raw.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (m) {
    const name = m[1]!.replace(/^["']|["']$/g, "").trim();
    return name ? { name, email: m[2]!.trim() } : { email: m[2]!.trim() };
  }
  return { email: raw.trim() };
}

export function formatAddress(a: Address): string {
  return a.name ? `${a.name} <${a.email}>` : a.email;
}

export function unreadCount(msgs: readonly Message[], folder?: string): number {
  return msgs.filter((m) => !m.read && (folder === undefined || m.folder === folder)).length;
}

/**
 * Agrupa mensajes en hilos por la raíz de su cadena References/In-Reply-To.
 * Devuelve mapa rootMessageId → mensajes (orden de entrada conservado).
 */
export function threadOf(messages: readonly Message[]): Map<string, Message[]> {
  const byMsgId = new Map(messages.map((m) => [m.messageId, m]));
  const rootOf = (m: Message): string => {
    const first = m.references?.[0] ?? m.inReplyTo;
    if (first && byMsgId.has(first)) return first;
    return m.messageId;
  };
  const threads = new Map<string, Message[]>();
  for (const m of messages) {
    const root = rootOf(m);
    const list = threads.get(root) ?? [];
    list.push(m);
    threads.set(root, list);
  }
  return threads;
}
