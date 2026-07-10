// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// @winxos/crypto-provider — interfaz de CRYPTO-AGILITY de WinXOS para TypeScript
// (ADR-0091 LEP). Espeja el crate Rust `winxos-crypto-provider`: tipos de política,
// clasificación aprobado/prohibido y el contrato `WinXCryptoProvider`. Ningún
// componente debe llamar a librerías crypto directamente: todos consumen esta
// interfaz. El backend real (FFI a `winxos-crypto-provider` / WebCrypto/liboqs-wasm)
// implementa el contrato; aquí va la política + una implementación de referencia.

// ── Categorías y clasificación de algoritmos (ADR-0091 §4.2) ──────────────────

export type Category = "symmetric" | "kem" | "signature" | "kdf" | "hash" | "transport";

export type AlgoClass = "approved" | "prohibited" | "unknown";

/** Algoritmos PROHIBIDOS por LEP v1 (vulnerables a Shor/Grover o rotos). */
export const PROHIBITED: readonly string[] = [
  "MD5", "SHA-1", "SHA1", "DES", "3DES", "TRIPLEDES", "RC4", "AES-128", "AES128",
  "RSA-2048", "RSA2048", "ECDH-P256", "ECDHP256", "ECDSA", "RSA-PKCS1V15",
  "PBKDF2-MD5", "SSL", "TLS-1.0", "TLS1.0", "TLS-1.1", "TLS1.1", "TLS-1.2", "TLS1.2",
];

/** Algoritmos APROBADOS por LEP v1 (primarios + secundarios). */
export const APPROVED: readonly string[] = [
  "AES-256-GCM", "CHACHA20-POLY1305",
  "ML-KEM-1024", "ML-KEM-768", "ML-KEM-X25519", "X25519",
  "ML-DSA-87", "ML-DSA", "SLH-DSA-SHA2-256F", "SLH-DSA",
  "SHA3-256", "SHA3-512", "SHA-512", "SHA512",
  "ARGON2ID", "PBKDF2-SHA512",
  "TLS-1.3", "TLS1.3", "QUIC", "AES-256-XTS", "AES-256", "SERPENT", "TWOFISH",
];

/** Normaliza un nombre: mayúsculas y sin separadores (`-`/`_`/espacio). */
export function normalize(name: string): string {
  return name.replace(/[-_ ]/g, "").toUpperCase();
}

/** Clasifica un algoritmo frente a LEP. Prohibido tiene prioridad. */
export function classify(name: string): AlgoClass {
  const n = normalize(name);
  if (PROHIBITED.some((a) => normalize(a) === n)) return "prohibited";
  if (APPROVED.some((a) => normalize(a) === n)) return "approved";
  return "unknown";
}

export function isProhibited(name: string): boolean {
  return classify(name) === "prohibited";
}

// ── Política (modelo de crypto-policy.json, ADR-0091 §6.1) ─────────────────────

export const LEP_V1_ID = "WINXOS_LEP_V1";

export interface CryptoPolicy {
  version: string;
  policy: string;
  algorithms: {
    symmetric: { primary: string; fallback: string; minimum_keysize: number };
    kem: { primary: string; hybrid?: boolean; hybrid_classical?: string; prohibited?: string[] };
    signatures: { primary: string; fallback: string };
    kdf: { primary: string; params?: { m: number; t: number; p: number }; fallback: string; fallback_iterations?: number };
    hash: { primary: string; fallback: string };
    transport: { minimum_tls: string; pq_extension: string; prohibited_tls?: string[] };
  };
  rotation?: { session_keys: string; prekeys: string; volume_keys: string };
}

/** Política por defecto incorporada (LEP v1). Respaldo si falta el fichero. */
export const LEP_V1: CryptoPolicy = {
  version: "1.0",
  policy: LEP_V1_ID,
  algorithms: {
    symmetric: { primary: "AES-256-GCM", fallback: "ChaCha20-Poly1305", minimum_keysize: 256 },
    kem: { primary: "ML-KEM-1024", hybrid: true, hybrid_classical: "X25519", prohibited: ["RSA-2048", "ECDH-P256"] },
    signatures: { primary: "ML-DSA-87", fallback: "SLH-DSA-SHA2-256f" },
    kdf: { primary: "Argon2id", params: { m: 65536, t: 3, p: 4 }, fallback: "PBKDF2-SHA512", fallback_iterations: 600000 },
    hash: { primary: "SHA3-256", fallback: "SHA-512" },
    transport: { minimum_tls: "1.3", pq_extension: "ML-KEM-1024", prohibited_tls: ["1.0", "1.1", "1.2"] },
  },
  rotation: { session_keys: "per_session", prekeys: "weekly", volume_keys: "on_password_change" },
};

/** Valida una política frente a LEP. Devuelve la lista de violaciones (vacía = válida). */
export function validatePolicy(p: CryptoPolicy): string[] {
  const v: string[] = [];
  if (p.policy !== LEP_V1_ID) v.push(`policy id desconocido: '${p.policy}'`);
  const a = p.algorithms;
  const refs: Array<[string, string]> = [
    ["symmetric.primary", a.symmetric.primary],
    ["symmetric.fallback", a.symmetric.fallback],
    ["kem.primary", a.kem.primary],
    ["signatures.primary", a.signatures.primary],
    ["signatures.fallback", a.signatures.fallback],
    ["kdf.primary", a.kdf.primary],
    ["kdf.fallback", a.kdf.fallback],
    ["hash.primary", a.hash.primary],
    ["hash.fallback", a.hash.fallback],
    ["transport.pq_extension", a.transport.pq_extension],
  ];
  for (const [label, name] of refs) {
    const c = classify(name);
    if (c === "prohibited") v.push(`${label} usa algoritmo PROHIBIDO: ${name}`);
    else if (c === "unknown") v.push(`${label} usa algoritmo desconocido (no LEP): ${name}`);
  }
  if (a.symmetric.minimum_keysize < 256) v.push(`symmetric.minimum_keysize ${a.symmetric.minimum_keysize} < 256`);
  if ((a.kdf.fallback_iterations ?? 0) < 600000) v.push(`kdf.fallback_iterations < 600000`);
  if (a.transport.minimum_tls !== "1.3") v.push(`transport.minimum_tls debe ser 1.3 (es ${a.transport.minimum_tls})`);
  return v;
}

/** Parsea + valida una política desde el JSON de crypto-policy.json. */
export function loadPolicy(json: string): CryptoPolicy {
  const p = JSON.parse(json) as CryptoPolicy;
  const v = validatePolicy(p);
  if (v.length) throw new Error(`crypto-policy inválida: ${v.join("; ")}`);
  return p;
}

// ── Contrato WinXCryptoProvider (ADR-0091 §6.2) ───────────────────────────────

export interface EncryptedBlob { alg: string; nonce: Uint8Array; ciphertext: Uint8Array }
export interface KemKeypair { alg: string; publicKey: Uint8Array; secretKey: Uint8Array }
export interface Encapsulation { ciphertext: Uint8Array; sharedSecret: Uint8Array }
export interface Sig { alg: string; bytes: Uint8Array }

export interface CryptoPolicySnapshot {
  policy: string; version: string;
  symmetric: string; kem: string; signature: string; kdf: string; hash: string;
  transportMinTls: string; pqExtension: string; hybrid: boolean;
}

export class BackendNotWiredError extends Error {
  constructor(public readonly algorithm: string) {
    super(`backend crypto no enlazado (algoritmo activo: ${algorithm})`);
    this.name = "BackendNotWiredError";
  }
}

export interface WinXCryptoProvider {
  encrypt(data: Uint8Array, key: Uint8Array): Promise<EncryptedBlob>;
  decrypt(blob: EncryptedBlob, key: Uint8Array): Promise<Uint8Array>;
  kemKeypair(): Promise<KemKeypair>;
  kemEncapsulate(publicKey: Uint8Array): Promise<Encapsulation>;
  kemDecapsulate(ciphertext: Uint8Array, secretKey: Uint8Array): Promise<Uint8Array>;
  deriveKey(password: Uint8Array, salt: Uint8Array): Promise<Uint8Array>;
  sign(data: Uint8Array, signingKey: Uint8Array): Promise<Sig>;
  verify(data: Uint8Array, sig: Sig, verifyKey: Uint8Array): Promise<boolean>;
  activeAlgorithms(): CryptoPolicySnapshot;
  updatePolicy(policy: CryptoPolicy): void; // requiere K2 en el sistema
}

/** Primario de una categoría según la política (crypto-agility, nunca hardcoded). */
export function primaryOf(p: CryptoPolicy, cat: Category): string {
  const a = p.algorithms;
  switch (cat) {
    case "symmetric": return a.symmetric.primary;
    case "kem": return a.kem.primary;
    case "signature": return a.signatures.primary;
    case "kdf": return a.kdf.primary;
    case "hash": return a.hash.primary;
    case "transport": return a.transport.pq_extension;
  }
}

export function snapshotOf(p: CryptoPolicy): CryptoPolicySnapshot {
  const a = p.algorithms;
  return {
    policy: p.policy, version: p.version,
    symmetric: a.symmetric.primary, kem: a.kem.primary, signature: a.signatures.primary,
    kdf: a.kdf.primary, hash: a.hash.primary,
    transportMinTls: a.transport.minimum_tls, pqExtension: a.transport.pq_extension,
    hybrid: !!a.kem.hybrid,
  };
}

/**
 * Implementación de referencia: resuelve toda la política (agility real) y reporta
 * el algoritmo activo; las operaciones crypto lanzan `BackendNotWiredError` hasta
 * que se enlaza el backend real (FFI al crate Rust / WebCrypto). Espeja `PolicyProvider`.
 */
export class PolicyProvider implements WinXCryptoProvider {
  private policy: CryptoPolicy;
  constructor(policy: CryptoPolicy = LEP_V1) {
    const v = validatePolicy(policy);
    if (v.length) throw new Error(`política inválida: ${v.join("; ")}`);
    this.policy = policy;
  }
  private notWired(cat: Category): never { throw new BackendNotWiredError(primaryOf(this.policy, cat)); }
  async encrypt(): Promise<EncryptedBlob> { return this.notWired("symmetric"); }
  async decrypt(blob: EncryptedBlob): Promise<Uint8Array> {
    if (isProhibited(blob.alg)) throw new Error(`algoritmo prohibido: ${blob.alg}`);
    throw new BackendNotWiredError(blob.alg);
  }
  async kemKeypair(): Promise<KemKeypair> { return this.notWired("kem"); }
  async kemEncapsulate(): Promise<Encapsulation> { return this.notWired("kem"); }
  async kemDecapsulate(): Promise<Uint8Array> { return this.notWired("kem"); }
  async deriveKey(): Promise<Uint8Array> { return this.notWired("kdf"); }
  async sign(): Promise<Sig> { return this.notWired("signature"); }
  async verify(_d: Uint8Array, sig: Sig): Promise<boolean> {
    if (isProhibited(sig.alg)) throw new Error(`algoritmo prohibido: ${sig.alg}`);
    throw new BackendNotWiredError(sig.alg);
  }
  activeAlgorithms(): CryptoPolicySnapshot { return snapshotOf(this.policy); }
  updatePolicy(policy: CryptoPolicy): void {
    const v = validatePolicy(policy);
    if (v.length) throw new Error(`política inválida: ${v.join("; ")}`);
    this.policy = policy;
  }
}
