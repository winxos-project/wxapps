// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { afterEach, describe, expect, it } from "bun:test";
import { installMockBridge } from "@winxos/sidecar/testing";
import { createSidecarClient } from "@winxos/sidecar";
let restore: (() => void) | undefined;
afterEach(() => { restore?.(); restore = undefined; });
describe("winx-metrics", () => {
  it("snapshot vía bridge", async () => {
    restore = installMockBridge({ "metrics.snapshot": () => ({ load: 0.1, memUsedPct: 10, diskUsedPct: 20, procs: 100 }) });
    const c = createSidecarClient<any>("metrics");
    expect((await c.call("snapshot")).procs).toBe(100);
  });
});
