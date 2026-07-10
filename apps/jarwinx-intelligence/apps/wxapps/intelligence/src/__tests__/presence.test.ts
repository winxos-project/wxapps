// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * Tests del PresencePublisher (productor del contrato de presencia).
 *
 * Verifica el sellado de eventos, el filtrado de `voice` según el estado, el
 * volcado de buffer y el comportamiento tras `dispose`. Usa un transporte
 * inyectado (sin InterWinX) para ser determinista y no requerir node_modules.
 */

import { describe, test, expect } from "bun:test";

import { createPresencePublisher } from "../agent/runtime/PresencePublisher";
import type { AgentPresenceEvent } from "../agent/runtime/PresencePublisher";

function makeSink(): { events: AgentPresenceEvent[]; transport: (e: AgentPresenceEvent) => void } {
  const events: AgentPresenceEvent[] = [];
  return { events, transport: (e) => events.push(e) };
}

describe("PresencePublisher", () => {
  test("publica el evento con timestamp y origen por defecto", () => {
    const { events, transport } = makeSink();
    const pub = createPresencePublisher({ transport, now: () => 1000 });

    const event = pub.publish({ state: "thinking", message: "Razonando…" });

    expect(events).toHaveLength(1);
    expect(event.state).toBe("thinking");
    expect(event.message).toBe("Razonando…");
    expect(event.timestamp).toBe(1000);
    expect(event.initiatedBy).toBe("user");
    expect(pub.state).toBe("thinking");
  });

  test("conserva voice solo cuando state === 'asking'", () => {
    const { events, transport } = makeSink();
    const pub = createPresencePublisher({ transport });

    pub.publish({
      state: "working",
      voice: { id: "v1", prompt: "ignorada", expects: "confirm" },
    });
    pub.publish({
      state: "asking",
      voice: { id: "v2", prompt: "¿Confirmas?", expects: "confirm" },
    });

    expect(events[0]!.voice).toBeUndefined();
    expect(events[1]!.voice).toBeDefined();
    expect(events[1]!.voice!.id).toBe("v2");
  });

  test("respeta initiatedBy explícito", () => {
    const { events, transport } = makeSink();
    const pub = createPresencePublisher({ transport });

    pub.publish({ state: "perceiving", initiatedBy: "autonomous" });

    expect(events[0]!.initiatedBy).toBe("autonomous");
  });

  test("actualiza el estado actual en cada publicación", () => {
    const { transport } = makeSink();
    const pub = createPresencePublisher({ transport });

    expect(pub.state).toBe("idle");
    pub.publish({ state: "working" });
    expect(pub.state).toBe("working");
    pub.publish({ state: "communicating" });
    expect(pub.state).toBe("communicating");
  });

  test("tras dispose no emite más eventos pero devuelve el evento sellado", () => {
    const { events, transport } = makeSink();
    const pub = createPresencePublisher({ transport });

    pub.publish({ state: "thinking" });
    expect(events).toHaveLength(1);

    pub.dispose();
    const event = pub.publish({ state: "idle" });

    expect(events).toHaveLength(1); // no se emitió nada nuevo
    expect(event.state).toBe("idle"); // pero el evento se construye igual
  });
});
