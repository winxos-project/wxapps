// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { afterEach, describe, expect, it } from "bun:test";
import { installMockBridge } from "@winxos/sidecar/testing";
import { createSidecarClient } from "@winxos/sidecar";
let restore: (() => void) | undefined;
afterEach(() => { restore?.(); restore = undefined; });
describe("winx-cloud-sync", () => {
  it("lista vía bridge", async () => {
    restore = installMockBridge({ "rclone.remotes": () => [{ id: "x", name: "demo" }] });
    const c = createSidecarClient<any>("rclone");
    expect((await c.call("remotes")).length).toBe(1);
  });
});
