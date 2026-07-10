// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { afterEach, describe, expect, it } from "bun:test";
import { installMockBridge } from "@winxos/sidecar/testing";
import { createSidecarClient } from "@winxos/sidecar";
let restore: (() => void) | undefined;
afterEach(() => { restore?.(); restore = undefined; });
describe("winx-mesh-dashboard", () => {
  it("lista vía bridge", async () => {
    restore = installMockBridge({ "mesh.list": () => [{ id: "x", name: "demo" }] });
    const c = createSidecarClient<any>("mesh");
    expect((await c.call("list")).length).toBe(1);
  });
});
