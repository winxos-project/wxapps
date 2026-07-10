// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, it } from "bun:test";
import { summarize } from "../src/containers.ts";
import type { Container } from "../src/sidecar.ts";

const c = (state: Container["state"]): Container => ({ id: "x", name: "x", image: "i", state });

describe("winx-containers summarize", () => {
  it("counts running", () => {
    expect(summarize([c("running"), c("exited"), c("running")])).toBe("3 contenedor(es) · 2 en ejecución");
  });
  it("handles empty", () => { expect(summarize([])).toBe("Sin contenedores"); });
});
