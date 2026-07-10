// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import { describe, expect, test } from "bun:test";
import type { AgentPresenceEvent } from "@winx/web-bridge";

import {
  createLiveCoreService,
  DEFAULT_AUTONOMY_BUDGET,
} from "../agent/service";
import { createPresencePublisher } from "../agent/runtime/PresencePublisher";

function captureService(now = () => 0) {
  const events: AgentPresenceEvent[] = [];
  const publisher = createPresencePublisher({
    transport: (e) => events.push(e),
    now,
  });
  const service = createLiveCoreService({ publisher, now });
  return { service, events };
}

describe("LiveCoreService — entry headless", () => {
  test("arranca en stopped y pasa a idle tras start()", () => {
    const { service, events } = captureService();
    expect(service.state).toBe("stopped");
    service.start();
    expect(service.state).toBe("idle");
    // starting → idle proyectan perceiving → idle.
    expect(events.map((e) => e.state)).toEqual(["perceiving", "idle"]);
  });

  test("pause() proyecta paused y resume() vuelve a idle", () => {
    const { service, events } = captureService();
    service.start();
    service.pause();
    expect(service.state).toBe("paused");
    expect(events.at(-1)?.state).toBe("paused");
    service.resume();
    expect(service.state).toBe("idle");
    expect(events.at(-1)?.state).toBe("idle");
  });

  test("resume() sin pausa previa es no-op", () => {
    const { service } = captureService();
    service.start();
    service.resume();
    expect(service.state).toBe("idle");
  });

  test("getStatus expone el presupuesto por defecto (C1)", () => {
    const { service } = captureService(() => 1234);
    service.start();
    const status = service.getStatus();
    expect(status.state).toBe("idle");
    expect(status.control).toBe("C0");
    expect(status.budget.maxControl).toBe("C1");
    expect(status.timestamp).toBe(1234);
    expect(status.elevation).toBeNull();
  });

  test("DEFAULT_AUTONOMY_BUDGET es conservador", () => {
    expect(DEFAULT_AUTONOMY_BUDGET.maxControl).toBe("C1");
    expect(DEFAULT_AUTONOMY_BUDGET.autonomousTools).toContain("fs.read");
    expect(DEFAULT_AUTONOMY_BUDGET.autonomousTools).not.toContain("fs.delete_file");
  });

  test("dispose detiene el servicio", () => {
    const { service } = captureService();
    service.start();
    service.dispose();
    expect(service.state).toBe("stopped");
  });
});
