// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, it } from "bun:test";
import { summarize } from "../src/disk.ts";
import type { DiskDevice } from "../src/sidecar.ts";

const d = (p: Partial<DiskDevice>): DiskDevice =>
  ({ id: "x", name: "x", size: "1G", type: "disk", mount: "", ...p });

describe("winx-disk-manager summarize", () => {
  it("counts disks, partitions and mounts", () => {
    const rows = [
      d({ type: "disk" }),
      d({ type: "part", mount: "/" }),
      d({ type: "part", mount: "/boot" }),
      d({ type: "rom", mount: "/media" }),
    ];
    expect(summarize(rows)).toBe("1 disco(s) · 2 partición(es) · 3 montada(s)");
  });

  it("handles empty input", () => {
    expect(summarize([])).toBe("Sin dispositivos");
  });
});
