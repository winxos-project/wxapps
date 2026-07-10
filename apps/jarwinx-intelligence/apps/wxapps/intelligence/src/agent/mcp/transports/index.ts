// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/** Barrel + factoría de transportes MCP (M6.1–M6.4). */

export * from "./Transport";
export { HttpTransport } from "./http";
export type { FetchFn, HttpTransportOptions } from "./http";
export { StdioTransport } from "./stdio";
export type { ChildLike, SpawnFn, StdioTransportOptions } from "./stdio";
export { SseTransport } from "./sse";
export type {
  EventSourceLike,
  EventSourceFactory,
  SseTransportOptions,
} from "./sse";
export { WsTransport } from "./ws";
export type { WebSocketLike, WebSocketFactory, WsTransportOptions } from "./ws";

import type { McpTransport } from "./Transport";
import { McpTransportError } from "./Transport";
import { HttpTransport } from "./http";
import type { HttpTransportOptions } from "./http";
import { StdioTransport } from "./stdio";
import type { StdioTransportOptions } from "./stdio";
import { SseTransport } from "./sse";
import type { SseTransportOptions } from "./sse";
import { WsTransport } from "./ws";
import type { WsTransportOptions } from "./ws";

export type TransportConfig =
  | ({ kind: "http" } & HttpTransportOptions)
  | ({ kind: "stdio" } & StdioTransportOptions)
  | ({ kind: "sse" } & SseTransportOptions)
  | ({ kind: "ws" } & WsTransportOptions);

/** Construye el transporte adecuado según la configuración del servidor MCP. */
export function createTransport(config: TransportConfig): McpTransport {
  switch (config.kind) {
    case "http":
      return new HttpTransport(config);
    case "stdio":
      return new StdioTransport(config);
    case "sse":
      return new SseTransport(config);
    case "ws":
      return new WsTransport(config);
    default: {
      const exhaustive: never = config;
      throw new McpTransportError(
        `transporte desconocido: ${JSON.stringify(exhaustive)}`,
        "http",
      );
    }
  }
}
