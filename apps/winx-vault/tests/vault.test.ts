// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { afterEach, describe, expect, it } from "bun:test";
import { installMockBridge } from "@winxos/sidecar/testing";
import { createSidecarClient } from "@winxos/sidecar";
import type { VaultTools } from "../src/sidecar.ts";

let restore: (() => void) | undefined;
afterEach(() => { restore?.(); restore = undefined; });
const vault = createSidecarClient<VaultTools>("vault");

describe("vault sidecar client", () => {
  it("unlock/list/get fluyen por el bridge", async () => {
    const store = [{ id: "1", title: "GitHub", username: "j", password: "p" }];
    let open = false;
    restore = installMockBridge({
      "vault.unlock": (p) => { open = (p as { passphrase: string }).passphrase === "ok"; return { ok: open }; },
      "vault.list": () => ({ entries: open ? store.map(({ password, ...e }) => e) : [] }),
      "vault.get": (p) => ({ entry: store.find((e) => e.id === (p as { id: string }).id) }),
    });
    expect((await vault.call("unlock", { passphrase: "ok" })).ok).toBe(true);
    expect((await vault.call("list")).entries).toHaveLength(1);
    expect((await vault.call("get", { id: "1" })).entry.password).toBe("p");
  });
});
