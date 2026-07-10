// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { afterEach, describe, expect, it } from "bun:test";
import { installMockBridge } from "@winxos/sidecar/testing";
import { createSidecarClient } from "@winxos/sidecar";
let restore: (() => void) | undefined;
afterEach(() => { restore?.(); restore = undefined; });
describe("winx-usb-writer", () => {
  it("lista vía bridge", async () => {
    restore = installMockBridge({ "usb.devices": () => [{ id: "x", name: "demo" }] });
    const c = createSidecarClient<any>("usb");
    expect((await c.call("devices")).length).toBe(1);
  });
});
