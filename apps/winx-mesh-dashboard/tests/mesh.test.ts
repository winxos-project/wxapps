// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, it } from "bun:test";
import { rssiQuality, ROUTING_LABEL } from "../src/mesh.ts";

describe("winx-mesh-dashboard helpers", () => {
  it("rssiQuality buckets", () => {
    expect(rssiQuality(-48)).toBe("excelente");
    expect(rssiQuality(-60)).toBe("buena");
    expect(rssiQuality(-71)).toBe("regular");
    expect(rssiQuality(-85)).toBe("débil");
    expect(rssiQuality(null)).toBe("—");
  });
  it("routing labels", () => {
    expect(ROUTING_LABEL.single).toBe("Un dispositivo");
    expect(ROUTING_LABEL.broadcast).toBe("Todos");
  });
});
