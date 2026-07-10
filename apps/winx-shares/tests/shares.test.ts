// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, it } from "bun:test";
import { summarize } from "../src/shares.ts";
import type { Share } from "../src/sidecar.ts";

const s = (proto: "smb" | "nfs"): Share => ({ id: "x", name: "x", path: "/x", proto });

describe("winx-shares summarize", () => {
  it("counts per protocol", () => {
    expect(summarize([s("smb"), s("smb"), s("nfs")])).toBe("3 recurso(s) · 2 SMB · 1 NFS");
  });
  it("handles empty", () => { expect(summarize([])).toBe("Sin recursos compartidos"); });
});
