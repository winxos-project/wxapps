// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { afterEach, describe, expect, it } from "bun:test";
import { installMockBridge } from "@winxos/sidecar/testing";
import { createSidecarClient } from "@winxos/sidecar";
let restore: (() => void) | undefined;
afterEach(() => { restore?.(); restore = undefined; });
describe("winx-shares", () => {
  it("lista vía bridge", async () => {
    restore = installMockBridge({ "shares.list": () => [{ id: "x", name: "demo" }] });
    const c = createSidecarClient<any>("shares");
    expect((await c.call("list")).length).toBe(1);
  });
});
