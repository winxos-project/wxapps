// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Cliente de sesión JMAP (RFC 8620): descubrimiento de sesión vía
// `.well-known/jmap`, capacidades/cuentas y el sobre de petición/respuesta
// (`using` / `methodCalls` / `methodResponses`) con back-references (`#ids`).
//
// La red es **opt-in** (ADR-0003): este cliente sólo alcanza la red a través del
// `Transport` inyectado; en producción ese transporte pasa por el broker de
// privacidad del host y falla si el usuario no autorizó el host de correo.

import type { Transport } from "./transport.ts";

/** Capacidad estándar de correo (RFC 8621). */
export const CAP_MAIL = "urn:ietf:params:jmap:mail";
/** Capacidad núcleo (RFC 8620). */
export const CAP_CORE = "urn:ietf:params:jmap:core";

/** Cuenta descrita en la sesión JMAP. */
export interface JmapAccount {
  name: string;
  isPersonal: boolean;
  isReadOnly: boolean;
  accountCapabilities: Record<string, unknown>;
}

/** Objeto de sesión JMAP (subconjunto usado por el cliente). */
export interface JmapSession {
  capabilities: Record<string, unknown>;
  accounts: Record<string, JmapAccount>;
  primaryAccounts: Record<string, string>;
  username: string;
  apiUrl: string;
  downloadUrl: string;
  uploadUrl: string;
  state: string;
}

/**
 * Una invocación de método JMAP: `[nombre, argumentos, callId]`. El `callId`
 * permite back-references (`#ids`) entre métodos de la misma petición.
 */
export type MethodCall = [name: string, args: Record<string, unknown>, callId: string];

/** Una respuesta de método JMAP: `[nombre, resultado, callId]`. */
export type MethodResponse = [name: string, result: Record<string, unknown>, callId: string];

/** Respuesta completa a una petición JMAP. */
export interface JmapResponse {
  methodResponses: MethodResponse[];
  sessionState: string;
  createdIds?: Record<string, string>;
}

/**
 * Referencia a resultados de una llamada previa dentro de la misma petición
 * (RFC 8620 §3.7). Ej.: usar los ids devueltos por `Email/query` como entrada de
 * `Email/get`. Se serializa a la clave `#<name>` con `resultOf`/`path`.
 */
export interface ResultReference {
  /** callId de la llamada de la que se toma el resultado. */
  resultOf: string;
  /** Nombre del método referenciado (p. ej. "Email/query"). */
  name: string;
  /** JSON Pointer al valor dentro del resultado (p. ej. "/ids"). */
  path: string;
}

/** Construye el objeto back-reference `{ resultOf, name, path }`. */
export function resultRef(resultOf: string, name: string, path: string): ResultReference {
  return { resultOf, name, path };
}

/** URL de descubrimiento `.well-known/jmap` para un host (RFC 8620 §2.2). */
export function wellKnownUrl(host: string): string {
  const base = host.replace(/\/+$/, "");
  return `${base}/.well-known/jmap`;
}

export interface JmapClientOptions {
  /** Host base del servidor de correo, p. ej. "https://mail.ejemplo.eu". */
  host: string;
  /** Token bearer u otra credencial ya resuelta desde el keyring (ADR-0068). */
  authToken: string;
  transport: Transport;
}

/**
 * Cliente JMAP de bajo nivel. Mantiene la sesión y expone `request` para enviar
 * lotes de `methodCalls`. Las capas de correo (`mail.ts`) se apoyan en él.
 */
export class JmapClient {
  private session: JmapSession | null = null;

  constructor(private readonly opts: JmapClientOptions) {}

  private authHeaders(extra?: Record<string, string>): Record<string, string> {
    return {
      Authorization: `Bearer ${this.opts.authToken}`,
      Accept: "application/json",
      ...extra,
    };
  }

  /**
   * Descubre y cachea la sesión JMAP (`.well-known/jmap`). Debe llamarse antes
   * de `request`. Alcanza la red: exige host autorizado (opt-in).
   */
  async connect(): Promise<JmapSession> {
    const res = await this.opts.transport.send({
      method: "GET",
      url: wellKnownUrl(this.opts.host),
      headers: this.authHeaders(),
    });
    if (res.status !== 200) {
      throw new Error(`JMAP session fetch falló: HTTP ${res.status}`);
    }
    const session = JSON.parse(res.text) as JmapSession;
    this.session = session;
    return session;
  }

  /** Sesión ya descubierta; lanza si aún no se ha llamado a `connect`. */
  get sessionState(): JmapSession {
    if (!this.session) throw new Error("JMAP no conectado: llame a connect() primero");
    return this.session;
  }

  /**
   * Id de la cuenta primaria para una capacidad (por defecto, correo). Lanza si
   * la sesión no anuncia una cuenta primaria para esa capacidad.
   */
  primaryAccountId(capability: string = CAP_MAIL): string {
    const id = this.sessionState.primaryAccounts[capability];
    if (!id) throw new Error(`Sin cuenta primaria para la capacidad ${capability}`);
    return id;
  }

  /**
   * Envía un lote de `methodCalls` al `apiUrl` de la sesión con las capacidades
   * `using` indicadas y devuelve las `methodResponses`.
   */
  async request(methodCalls: MethodCall[], using: string[] = [CAP_CORE, CAP_MAIL]): Promise<JmapResponse> {
    const envelope = { using, methodCalls };
    const res = await this.opts.transport.send({
      method: "POST",
      url: this.sessionState.apiUrl,
      headers: this.authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(envelope),
    });
    if (res.status !== 200) {
      throw new Error(`JMAP request falló: HTTP ${res.status}`);
    }
    return JSON.parse(res.text) as JmapResponse;
  }

  /**
   * Extrae el resultado de un método por su `callId`. Si el servidor devolvió un
   * `error` para ese callId, lanza con el `type` reportado (RFC 8620 §3.6.1).
   */
  static resultFor(resp: JmapResponse, callId: string): Record<string, unknown> {
    const found = resp.methodResponses.find((m) => m[2] === callId);
    if (!found) throw new Error(`Sin respuesta JMAP para callId ${callId}`);
    if (found[0] === "error") {
      const type = (found[1] as { type?: string }).type ?? "unknown";
      throw new Error(`Error de método JMAP (${callId}): ${type}`);
    }
    return found[1];
  }
}
