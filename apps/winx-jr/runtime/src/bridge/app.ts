// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Puente host del bus inter-app (WINXJR.md §5.1.4). Expone a la app las APIs
// app.publishEvent / app.subscribeEvent / app.unsubscribe / app.pollEvents /
// app.requestCapabilities sobre el EventBus del proceso. El ACL lo aplica el
// EventBus (capacidades concedidas por el manifiesto). Cada proceso winx-jr
// hospeda una sola app; la federación cross-proceso (broker compartido vía
// ipc.connect) es el siguiente incremento — el ACL y la semántica ya son finales.

import { EventBus } from "../bus/EventBus.ts";

let appId = "unknown";
const bus = new EventBus();

export function setAppId(id: string): void {
  appId = id;
}

/** Acceso al bus del proceso (main.ts publica eventos de sistema aquí). */
export function getBus(): EventBus {
  return bus;
}

export function handle(fn: string, params: Record<string, unknown>): unknown {
  switch (fn) {
    case "publishEvent": {
      const topic = String(params["topic"] ?? "");
      const r = bus.publish(appId, topic, params["payload"]);
      if (r.denied) throw new Error(`EPERM: publish ${topic}`);
      return { delivered: r.delivered };
    }
    case "subscribeEvent": {
      const topic = String(params["topic"] ?? "");
      const r = bus.subscribe(appId, topic);
      if (!r.ok) throw new Error(`EPERM: subscribe ${topic}`);
      return { subId: r.subId };
    }
    case "unsubscribe":
      return { ok: bus.unsubscribe(String(params["subId"] ?? "")) };
    case "pollEvents":
      return { events: bus.drain(String(params["subId"] ?? "")) };
    case "requestCapabilities": {
      const caps = (params["caps"] as string[] | undefined) ?? [];
      return bus.requestCapabilities(appId, caps);
    }
    default:
      throw new Error(`Unknown app method: app.${fn}`);
  }
}
