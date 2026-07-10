// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { afterEach, describe, expect, it } from "bun:test";
import { installMockBridge } from "@winxos/sidecar/testing";
import { createSidecarClient } from "@winxos/sidecar";
import type { VpnTools } from "../src/sidecar.ts";

let restore: (() => void) | undefined;
afterEach(() => { restore?.(); restore = undefined; });

// Cliente nuevo (sin mocks): asi se ejercita el transporte real (bridge).
const vpn = createSidecarClient<VpnTools>("vpn");

describe("vpn sidecar client", () => {
  it("status enruta a vpn.status por el bridge", async () => {
    restore = installMockBridge({
      "vpn.status": () => ({ tunnels: [{ name: "home", up: true, rxBytes: 0, txBytes: 0, peers: [] }] }),
    });
    const s = await vpn.call("status");
    expect(s.tunnels[0]?.name).toBe("home");
  });

  it("up/down pasan params namespaced", async () => {
    const seen: string[] = [];
    restore = installMockBridge({
      "vpn.up": (p) => { seen.push(`up:${(p as { tunnel: string }).tunnel}`); return { ok: true, tunnel: "home" }; },
      "vpn.down": (p) => { seen.push(`down:${(p as { tunnel: string }).tunnel}`); return { ok: true, tunnel: "home" }; },
    });
    expect((await vpn.call("up", { tunnel: "home" })).ok).toBe(true);
    await vpn.call("down", { tunnel: "home" });
    expect(seen).toEqual(["up:home", "down:home"]);
  });

  it("import devuelve el nombre", async () => {
    restore = installMockBridge({ "vpn.import": () => ({ ok: true, name: "office" }) });
    expect((await vpn.call("import", { path: "/x/office.conf" })).name).toBe("office");
  });

  it("sin bridge y sin mocks -> SidecarUnavailableError", async () => {
    await expect(vpn.call("status")).rejects.toThrow(/no disponible/);
  });
});
