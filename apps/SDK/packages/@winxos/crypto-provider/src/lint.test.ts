// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, it } from "bun:test";
import { isAllowlisted, lintSource } from "./lint.ts";

const APP = "apps/winx-vault/src/foo.ts";

describe("lintSource — algoritmos prohibidos", () => {
  it("detecta createHash('md5')", () => {
    const v = lintSource(`const h = createHash("md5").update(x);`, APP);
    expect(v.some((x) => x.rule === "prohibited-algo-usage")).toBe(true);
  });
  it("detecta createCipheriv des/rc4/aes-128", () => {
    expect(lintSource(`createCipheriv("rc4", k, iv)`, APP).length).toBeGreaterThan(0);
    expect(lintSource(`createCipheriv('aes-128-cbc', k, iv)`, APP).length).toBeGreaterThan(0);
  });
  it("detecta Sha1::new() de RustCrypto", () => {
    expect(lintSource(`let mut h = Sha1::new();`, "subsystems/winx-foo/src/lib.rs").length).toBeGreaterThan(0);
  });
  it("no marca AES-256-GCM ni SHA3", () => {
    expect(lintSource(`createCipheriv("aes-256-gcm", k, iv); createHash("sha3-256")`, APP)).toEqual([]);
  });
});

describe("lintSource — imports crypto directos", () => {
  it("marca import desde 'crypto' y 'node:crypto'", () => {
    expect(lintSource(`import { createHash } from "crypto";`, APP).some((v) => v.rule === "direct-crypto-import")).toBe(true);
    expect(lintSource(`import x from "node:crypto";`, APP).some((v) => v.rule === "direct-crypto-import")).toBe(true);
  });
  it("marca require('crypto') y libs de terceros", () => {
    expect(lintSource(`const c = require("crypto");`, APP).length).toBeGreaterThan(0);
    expect(lintSource(`import nacl from "tweetnacl";`, APP).length).toBeGreaterThan(0);
  });
  it("no marca el import del propio provider", () => {
    expect(lintSource(`import { PolicyProvider } from "@winxos/crypto-provider";`, APP)).toEqual([]);
  });
  it("ignora menciones en comentarios", () => {
    expect(lintSource(`// no usar import from "crypto" directamente`, APP)).toEqual([]);
  });
});

describe("allow-list", () => {
  it("el propio provider, docs y tests están exentos", () => {
    expect(isAllowlisted("apps/SDK/packages/@winxos/crypto-provider/src/index.ts")).toBe(true);
    expect(isAllowlisted("subsystems/winxos-crypto-provider/src/lib.rs")).toBe(true);
    expect(isAllowlisted("docs/decisions/ADR-0091.md")).toBe(true);
    expect(isAllowlisted("apps/foo/src/bar.test.ts")).toBe(true);
    expect(isAllowlisted("apps/foo/src/bar.ts")).toBe(false);
  });
  it("un fichero de app normal con md5 sí infringe", () => {
    expect(lintSource(`createHash("md5")`, "apps/foo/src/bar.ts").length).toBeGreaterThan(0);
  });
});
