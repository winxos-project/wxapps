// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, it } from "bun:test";
import {
  APPROVED, BackendNotWiredError, LEP_V1, LEP_V1_ID, PROHIBITED, PolicyProvider,
  classify, isProhibited, loadPolicy, normalize, primaryOf, snapshotOf, validatePolicy,
  type CryptoPolicy,
} from "./index.ts";

describe("clasificación de algoritmos", () => {
  it("detecta prohibidos insensible a may/separadores", () => {
    for (const a of ["MD5", "md5", "SHA-1", "sha1", "AES-128", "aes_128", "TLS 1.2", "rsa-2048"]) {
      expect(isProhibited(a)).toBe(true);
    }
  });
  it("aprueba los algoritmos LEP", () => {
    for (const a of ["AES-256-GCM", "ChaCha20-Poly1305", "ML-KEM-1024", "ML-DSA-87", "SHA3-256", "Argon2id", "TLS-1.3"]) {
      expect(classify(a)).toBe("approved");
      expect(isProhibited(a)).toBe(false);
    }
  });
  it("desconocido != aprobado", () => {
    expect(classify("FANCY-NEW-CIPHER")).toBe("unknown");
  });
  it("normalize quita separadores", () => {
    expect(normalize("AES-256-GCM")).toBe("AES256GCM");
    expect(normalize("ml_kem_1024")).toBe("MLKEM1024");
  });
  it("listas no vacías", () => {
    expect(PROHIBITED.length).toBeGreaterThan(0);
    expect(APPROVED.length).toBeGreaterThan(0);
  });
});

describe("política LEP v1", () => {
  it("la default es válida", () => {
    expect(LEP_V1.policy).toBe(LEP_V1_ID);
    expect(validatePolicy(LEP_V1)).toEqual([]);
  });
  it("rechaza primario prohibido", () => {
    const p: CryptoPolicy = structuredClone(LEP_V1);
    p.algorithms.symmetric.primary = "AES-128";
    expect(validatePolicy(p).some((m) => m.includes("PROHIBIDO"))).toBe(true);
  });
  it("rechaza downgrade de TLS", () => {
    const p: CryptoPolicy = structuredClone(LEP_V1);
    p.algorithms.transport.minimum_tls = "1.2";
    expect(validatePolicy(p).length).toBeGreaterThan(0);
  });
  it("rechaza KDF débil", () => {
    const p: CryptoPolicy = structuredClone(LEP_V1);
    p.algorithms.kdf.fallback_iterations = 1000;
    expect(validatePolicy(p).length).toBeGreaterThan(0);
  });
  it("loadPolicy parsea JSON válido y lanza con inválido", () => {
    expect(loadPolicy(JSON.stringify(LEP_V1)).algorithms.kem.primary).toBe("ML-KEM-1024");
    const bad = structuredClone(LEP_V1);
    bad.algorithms.hash.primary = "MD5";
    expect(() => loadPolicy(JSON.stringify(bad))).toThrow();
  });
});

describe("PolicyProvider (crypto-agility)", () => {
  it("reporta algoritmos activos", () => {
    const snap = new PolicyProvider().activeAlgorithms();
    expect(snap.symmetric).toBe("AES-256-GCM");
    expect(snap.kem).toBe("ML-KEM-1024");
    expect(snap.hybrid).toBe(true);
  });
  it("las ops lanzan BackendNotWired con el algoritmo activo", async () => {
    const p = new PolicyProvider();
    await expect(p.encrypt(new Uint8Array(), new Uint8Array())).rejects.toBeInstanceOf(BackendNotWiredError);
    try { await p.kemKeypair(); } catch (e) { expect((e as BackendNotWiredError).algorithm).toBe("ML-KEM-1024"); }
  });
  it("update_policy en caliente, validando", () => {
    const p = new PolicyProvider();
    const swap = structuredClone(LEP_V1);
    swap.algorithms.symmetric.primary = "ChaCha20-Poly1305";
    p.updatePolicy(swap);
    expect(p.activeAlgorithms().symmetric).toBe("ChaCha20-Poly1305");
    const bad = structuredClone(LEP_V1);
    bad.algorithms.kem.primary = "RSA-2048";
    expect(() => p.updatePolicy(bad)).toThrow();
  });
  it("descifrar con blob prohibido se rechaza", async () => {
    const p = new PolicyProvider();
    await expect(p.decrypt({ alg: "RC4", nonce: new Uint8Array(), ciphertext: new Uint8Array() }, new Uint8Array())).rejects.toThrow(/prohibido/);
  });
  it("primaryOf y snapshotOf coherentes", () => {
    expect(primaryOf(LEP_V1, "hash")).toBe("SHA3-256");
    expect(snapshotOf(LEP_V1).pqExtension).toBe("ML-KEM-1024");
  });
});
