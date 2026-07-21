// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Transporte HTTP inyectable para el cliente JMAP (ADR-0068). La red es
// **opt-in** (ADR-0003, deny-all): el host de correo debe ser autorizado por el
// usuario en el Firewall de Privacidad antes de que `FetchTransport` alcance la
// red real. En tests se inyecta un transporte simulado (sin red).

/** Petición HTTP genérica (método, URL absoluta, cabeceras y cuerpo opcional). */
export interface HttpRequest {
  method: "GET" | "POST" | "PUT" | "DELETE" | "PROPFIND" | "REPORT";
  url: string;
  headers: Record<string, string>;
  /** Cuerpo ya serializado (JSON para JMAP). */
  body?: string;
}

/** Respuesta HTTP mínima que el cliente necesita interpretar. */
export interface HttpResponse {
  status: number;
  headers: Record<string, string>;
  text: string;
}

/**
 * Abstracción de transporte. Inyectable para poder simularlo en tests y para
 * enrutar la red real por el broker de privacidad del host.
 */
export interface Transport {
  send(req: HttpRequest): Promise<HttpResponse>;
}

/**
 * Transporte real sobre `fetch`. NO se usa en tests. Su uso en vivo exige que el
 * usuario haya dado opt-in al host (ADR-0003); si no, `fetch` fallará por el
 * deny-all del broker de red del host.
 */
export class FetchTransport implements Transport {
  async send(req: HttpRequest): Promise<HttpResponse> {
    const res = await fetch(req.url, {
      method: req.method,
      headers: req.headers,
      body: req.body,
    });
    const headers: Record<string, string> = {};
    res.headers.forEach((v, k) => {
      headers[k.toLowerCase()] = v;
    });
    return { status: res.status, headers, text: await res.text() };
  }
}
