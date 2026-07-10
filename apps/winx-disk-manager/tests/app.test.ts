// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { afterEach, describe, expect, it } from "bun:test";
import { createSidecarClient } from "@winxos/sidecar";
import { installMockBridge } from "@winxos/sidecar/testing";

let restore: (() => void) | undefined;
afterEach(() => { restore?.(); restore = undefined; });

describe("winx-disk-manager", () => {
  it("lista vía bridge (disk.list)", async () => {
    restore = installMockBridge({ "disk.list": () => [{ id: "x", name: "demo" }] });
    const c = createSidecarClient<any>("disk");
    expect((await c.call("list")).length).toBe(1);
  });
});
