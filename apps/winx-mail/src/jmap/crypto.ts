// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Frontera criptográfica de correo E2E (S/MIME y OpenPGP). Aquí SÓLO se define
// la interfaz inyectable; la implementación real NO se escribe a mano.
//
// TODO(ADR-0091): enlazar la implementación real a `winxos-crypto-provider`
// (PQC/cifrado transversal). No implementar S/MIME ni OpenPGP en TS aquí — este
// módulo es únicamente el contrato y un stub para tests. El proveedor real vive
// en el host y se resuelve por el keyring cifrado (ADR-0068).

/** Esquema de cifrado/firma de correo soportado por el proveedor. */
export type MailCryptoScheme = "smime" | "openpgp";

/** Resultado de verificar una firma. */
export interface VerifyResult {
  valid: boolean;
  /** Identidad del firmante si la firma es válida (email/keyid). */
  signer?: string;
  /** Motivo cuando `valid` es false. */
  reason?: string;
}

/**
 * Proveedor criptográfico de correo. Inyectable: en producción lo implementa
 * `winxos-crypto-provider` (ADR-0091); en tests, un stub.
 *
 * Todas las operaciones son sobre bytes MIME ya construidos/parseados por capas
 * superiores; este contrato no asume ni codifica formato de mensaje.
 */
export interface MailCryptoProvider {
  readonly scheme: MailCryptoScheme;
  /** Cifra `plaintext` para los destinatarios indicados. */
  encrypt(plaintext: Uint8Array, recipients: string[]): Promise<Uint8Array>;
  /** Descifra `ciphertext` con la clave de la identidad activa. */
  decrypt(ciphertext: Uint8Array): Promise<Uint8Array>;
  /** Firma `data` con la identidad activa (firma separada/inline según esquema). */
  sign(data: Uint8Array, signerIdentity: string): Promise<Uint8Array>;
  /** Verifica `signature` sobre `data`. */
  verify(data: Uint8Array, signature: Uint8Array): Promise<VerifyResult>;
}

/**
 * Stub de proveedor criptográfico para tests y para el arranque sin credenciales.
 * NO cifra: marca los datos con un prefijo reconocible y verifica esa marca. No
 * usar en producción. La implementación real la aporta `winxos-crypto-provider`.
 */
export class StubMailCryptoProvider implements MailCryptoProvider {
  constructor(public readonly scheme: MailCryptoScheme = "openpgp") {}

  private static PREFIX = "STUB-CRYPTO:";

  async encrypt(plaintext: Uint8Array, _recipients: string[]): Promise<Uint8Array> {
    return new TextEncoder().encode(StubMailCryptoProvider.PREFIX).length
      ? concat(new TextEncoder().encode(StubMailCryptoProvider.PREFIX), plaintext)
      : plaintext;
  }

  async decrypt(ciphertext: Uint8Array): Promise<Uint8Array> {
    const prefix = new TextEncoder().encode(StubMailCryptoProvider.PREFIX);
    if (startsWith(ciphertext, prefix)) return ciphertext.slice(prefix.length);
    return ciphertext;
  }

  async sign(_data: Uint8Array, signerIdentity: string): Promise<Uint8Array> {
    return new TextEncoder().encode(`${StubMailCryptoProvider.PREFIX}sig:${signerIdentity}`);
  }

  async verify(_data: Uint8Array, signature: Uint8Array): Promise<VerifyResult> {
    const s = new TextDecoder().decode(signature);
    if (s.startsWith(`${StubMailCryptoProvider.PREFIX}sig:`)) {
      return { valid: true, signer: s.slice(`${StubMailCryptoProvider.PREFIX}sig:`.length) };
    }
    return { valid: false, reason: "firma stub no reconocida" };
  }
}

function concat(a: Uint8Array, b: Uint8Array): Uint8Array {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

function startsWith(buf: Uint8Array, prefix: Uint8Array): boolean {
  if (buf.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i++) if (buf[i] !== prefix[i]) return false;
  return true;
}
