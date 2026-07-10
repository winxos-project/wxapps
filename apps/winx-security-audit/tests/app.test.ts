// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { afterEach, describe, expect, it } from "bun:test";
import { installMockBridge } from "@winxos/sidecar/testing";
import { createSidecarClient } from "@winxos/sidecar";
import { recommendationFor } from "../src/audit.ts";
let restore: (() => void) | undefined;
afterEach(() => { restore?.(); restore = undefined; });
describe("winx-security-audit", () => {
  it("lista vía bridge", async () => {
    restore = installMockBridge({ "audit.list": () => [{ id: "x", name: "demo" }] });
    const c = createSidecarClient<any>("audit");
    expect((await c.call("list")).length).toBe(1);
  });

  it("genera recomendaciones ALIA por hallazgo", () => {
    expect(
      recommendationFor({ id: "1", severity: "alta", title: "Regla nftables deny-all no aplicada al boot" }),
    ).toContain("deny-all");
    expect(recommendationFor({ id: "2", severity: "media", title: "SBOM del rootfs no generado" })).toContain("SBOM");
  });
});
