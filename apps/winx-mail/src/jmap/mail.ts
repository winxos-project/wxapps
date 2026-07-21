// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// JMAP Mail (RFC 8621): Mailbox/get, Email/query (filtro/orden/paginado),
// Email/get (propiedades + bodyValues) y Email/set (flags, mover, borrar).
// Mapea a los tipos de dominio de `model.ts` cuando es posible.
//
// Red **opt-in** (ADR-0003): todo pasa por el `JmapClient` (transporte
// inyectado); no hay red directa aquí.

import { JmapClient, type MethodCall, resultRef } from "./client.ts";
import { type Address, type Message } from "../model.ts";

/** Buzón JMAP (subconjunto). */
export interface Mailbox {
  id: string;
  name: string;
  /** role estándar IANA: "inbox", "sent", "trash", "drafts", "junk"… */
  role: string | null;
  totalEmails: number;
  unreadEmails: number;
  parentId: string | null;
}

/** Dirección tal como la codifica JMAP (RFC 8621 §4.1.2.3). */
export interface JmapEmailAddress {
  name: string | null;
  email: string;
}

/** Correo JMAP crudo (propiedades usadas por el mapeo a `Message`). */
export interface JmapEmail {
  id: string;
  blobId?: string;
  threadId?: string;
  mailboxIds: Record<string, boolean>;
  keywords: Record<string, boolean>;
  from: JmapEmailAddress[] | null;
  to: JmapEmailAddress[] | null;
  subject: string | null;
  /** RFC3339. */
  receivedAt: string;
  messageId: string[] | null;
  inReplyTo: string[] | null;
  references: string[] | null;
  /** partId → texto, cuando se piden bodyValues. */
  bodyValues?: Record<string, { value: string; isTruncated: boolean }>;
  textBody?: Array<{ partId: string; type: string }>;
  htmlBody?: Array<{ partId: string; type: string }>;
}

/** Filtro de `Email/query` (subconjunto RFC 8621 §4.4.1). */
export interface EmailFilter {
  inMailbox?: string;
  hasKeyword?: string;
  notKeyword?: string;
  text?: string;
  from?: string;
  subject?: string;
  before?: string;
  after?: string;
}

/** Orden de `Email/query`. */
export interface EmailSort {
  property: "receivedAt" | "subject" | "from" | "size";
  isAscending?: boolean;
}

export interface EmailQueryOptions {
  filter?: EmailFilter;
  sort?: EmailSort[];
  position?: number;
  limit?: number;
}

/** Propiedades por defecto para poblar `Message`. */
const DEFAULT_EMAIL_PROPS = [
  "id",
  "threadId",
  "mailboxIds",
  "keywords",
  "from",
  "to",
  "subject",
  "receivedAt",
  "messageId",
  "inReplyTo",
  "references",
];

/** Keyword estándar de "visto/leído" (RFC 8621). */
export const KEYWORD_SEEN = "$seen";

/** Cliente de alto nivel de correo JMAP montado sobre `JmapClient`. */
export class JmapMail {
  constructor(
    private readonly client: JmapClient,
    private readonly accountId: string = client.primaryAccountId(),
  ) {}

  /** Lista los buzones de la cuenta (`Mailbox/get`, ids=null → todos). */
  async getMailboxes(): Promise<Mailbox[]> {
    const call: MethodCall = ["Mailbox/get", { accountId: this.accountId, ids: null }, "mbx"];
    const resp = await this.client.request([call]);
    const result = JmapClient.resultFor(resp, "mbx");
    return (result.list as Mailbox[]) ?? [];
  }

  /**
   * Consulta ids de correos con filtro/orden/paginado (`Email/query`) y, en la
   * misma petición, los resuelve con `Email/get` vía back-reference `#ids`.
   * Devuelve mensajes ya mapeados al modelo de dominio.
   */
  async queryEmails(opts: EmailQueryOptions = {}): Promise<Message[]> {
    const queryArgs: Record<string, unknown> = { accountId: this.accountId };
    if (opts.filter) queryArgs.filter = opts.filter;
    queryArgs.sort = opts.sort ?? [{ property: "receivedAt", isAscending: false }];
    if (opts.position !== undefined) queryArgs.position = opts.position;
    if (opts.limit !== undefined) queryArgs.limit = opts.limit;

    const queryCall: MethodCall = ["Email/query", queryArgs, "q"];
    const getCall: MethodCall = [
      "Email/get",
      {
        accountId: this.accountId,
        // Back-reference: usa los ids del resultado de "Email/query".
        "#ids": resultRef("q", "Email/query", "/ids"),
        properties: DEFAULT_EMAIL_PROPS,
      },
      "g",
    ];
    const resp = await this.client.request([queryCall, getCall]);
    const getResult = JmapClient.resultFor(resp, "g");
    const list = (getResult.list as JmapEmail[]) ?? [];
    return list.map((e) => toMessage(e, this.mailboxRoleResolver));
  }

  /**
   * Obtiene el cuerpo (texto plano y/o HTML) de un correo por id
   * (`Email/get` con `fetchTextBodyValues`/`fetchHTMLBodyValues`).
   */
  async getEmailBody(id: string): Promise<{ text?: string; html?: string; raw: JmapEmail }> {
    const call: MethodCall = [
      "Email/get",
      {
        accountId: this.accountId,
        ids: [id],
        properties: [...DEFAULT_EMAIL_PROPS, "bodyValues", "textBody", "htmlBody"],
        fetchTextBodyValues: true,
        fetchHTMLBodyValues: true,
      },
      "gb",
    ];
    const resp = await this.client.request([call]);
    const result = JmapClient.resultFor(resp, "gb");
    const email = (result.list as JmapEmail[])?.[0];
    if (!email) throw new Error(`Correo no encontrado: ${id}`);
    const text = pickBody(email, email.textBody);
    const html = pickBody(email, email.htmlBody);
    return { text, html, raw: email };
  }

  /**
   * Marca un correo como leído/no leído (`Email/set` sobre el keyword `$seen`).
   */
  async setSeen(id: string, seen: boolean): Promise<void> {
    const patch = { [`keywords/${KEYWORD_SEEN}`]: seen ? true : null };
    await this.updateEmail(id, patch);
  }

  /**
   * Mueve un correo a un buzón: sustituye completamente `mailboxIds`
   * (`Email/set`, RFC 8621 §4.6).
   */
  async moveToMailbox(id: string, mailboxId: string): Promise<void> {
    await this.updateEmail(id, { mailboxIds: { [mailboxId]: true } });
  }

  /** Borra correos definitivamente (`Email/set` con `destroy`). */
  async destroyEmails(ids: string[]): Promise<string[]> {
    const call: MethodCall = ["Email/set", { accountId: this.accountId, destroy: ids }, "d"];
    const resp = await this.client.request([call]);
    const result = JmapClient.resultFor(resp, "d");
    return (result.destroyed as string[]) ?? [];
  }

  /** Aplica un patch a un correo vía `Email/set { update }`. */
  private async updateEmail(id: string, patch: Record<string, unknown>): Promise<void> {
    const call: MethodCall = [
      "Email/set",
      { accountId: this.accountId, update: { [id]: patch } },
      "u",
    ];
    const resp = await this.client.request([call]);
    const result = JmapClient.resultFor(resp, "u");
    const notUpdated = result.notUpdated as Record<string, { type?: string }> | undefined;
    if (notUpdated && notUpdated[id]) {
      throw new Error(`Email/set no actualizó ${id}: ${notUpdated[id]!.type ?? "error"}`);
    }
  }

  /** Resolutor de rol de buzón → nombre de carpeta; sobreescribible. */
  private mailboxRoleResolver = (mailboxIds: Record<string, boolean>): string => {
    const first = Object.keys(mailboxIds).find((k) => mailboxIds[k]);
    return first ?? "inbox";
  };
}

/** Mapea una dirección JMAP al `Address` del modelo. */
function toAddress(a: JmapEmailAddress): Address {
  return a.name ? { name: a.name, email: a.email } : { email: a.email };
}

/** Elige el primer partId de una lista de partes y devuelve su bodyValue. */
function pickBody(email: JmapEmail, parts?: Array<{ partId: string }>): string | undefined {
  const partId = parts?.[0]?.partId;
  if (!partId) return undefined;
  return email.bodyValues?.[partId]?.value;
}

/**
 * Mapea un `JmapEmail` al `Message` del modelo de dominio. La carpeta se resuelve
 * con `folderOf` (por defecto, el primer buzón). El id de mensaje RFC5322 se toma
 * de `messageId[0]`; si falta, se usa el id JMAP.
 */
export function toMessage(
  email: JmapEmail,
  folderOf: (mailboxIds: Record<string, boolean>) => string,
): Message {
  const from = email.from?.[0];
  return {
    id: email.id,
    from: from ? toAddress(from) : { email: "" },
    to: (email.to ?? []).map(toAddress),
    subject: email.subject ?? "",
    date: Date.parse(email.receivedAt),
    messageId: email.messageId?.[0] ?? email.id,
    inReplyTo: email.inReplyTo?.[0],
    references: email.references ?? undefined,
    read: email.keywords[KEYWORD_SEEN] === true,
    folder: folderOf(email.mailboxIds),
  };
}
