// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, test } from "bun:test";
import { LifecycleMachine, canTransition, signalAction } from "../src/lifecycle.ts";

describe("canTransition", () => {
  test("valid and invalid edges", () => {
    expect(canTransition("init", "running")).toBe(true);
    expect(canTransition("running", "paused")).toBe(true);
    expect(canTransition("paused", "running")).toBe(true);
    expect(canTransition("closed", "running")).toBe(false);
    expect(canTransition("init", "paused")).toBe(false);
  });
});

describe("LifecycleMachine", () => {
  test("start/pause/resume/close with listeners", () => {
    const m = new LifecycleMachine();
    const seen: string[] = [];
    m.on((to) => seen.push(to));
    expect(m.start()).toBe(true);
    expect(m.pause()).toBe(true);
    expect(m.resume()).toBe(true);
    expect(m.close()).toBe(true);
    expect(m.state()).toBe("closed");
    expect(seen).toEqual(["running", "paused", "running", "closing", "closed"]);
  });

  test("invalid transition returns false, no state change", () => {
    const m = new LifecycleMachine();
    expect(m.resume()).toBe(false); // init has no paused→running
    expect(m.pause()).toBe(false); // init cannot pause
    expect(m.state()).toBe("init");
  });

  test("close is idempotent", () => {
    const m = new LifecycleMachine();
    m.start();
    expect(m.close()).toBe(true);
    expect(m.close()).toBe(true);
    expect(m.state()).toBe("closed");
  });
});

describe("signalAction", () => {
  test("maps POSIX signals", () => {
    expect(signalAction("SIGUSR1")).toBe("pause");
    expect(signalAction("SIGUSR2")).toBe("resume");
    expect(signalAction("SIGTERM")).toBe("close");
    expect(signalAction("SIGINT")).toBe("close");
    expect(signalAction("SIGHUP")).toBe(null);
  });
});
