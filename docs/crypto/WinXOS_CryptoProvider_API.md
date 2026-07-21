# WinXCryptoProvider — API de crypto-agility de WinXOS

> Fuente: ADR-0091 §6. Implementación: crate Rust `subsystems/winxos-crypto-provider` +
> binding TS `apps/SDK/packages/@winxos/crypto-provider`. **Principio central**: ningún
> componente de WinXOS llama a librerías criptográficas directamente — **todos consumen
> `WinXCryptoProvider`**. Los algoritmos NO se hardcodean: se leen de la política activa.

## Política (`/etc/winxos/crypto-policy.json`)

Define qué algoritmo usa cada categoría. Cambiar el JSON cambia los algoritmos **sin recompilar**
(crypto-agility). Política por defecto `WINXOS_LEP_V1` (post-cuántica):

| Categoría | Primario | Fallback |
| --- | --- | --- |
| Simétrico | AES-256-GCM | ChaCha20-Poly1305 |
| KEM | ML-KEM-1024 (híbrido + X25519) | — |
| Firma | ML-DSA-87 | SLH-DSA-SHA2-256f |
| Hash | SHA3-256 | SHA-512 |
| KDF | Argon2id (m=65536,t=3,p=4) | PBKDF2-SHA512 (≥600k) |
| Transporte | TLS 1.3 + ML-KEM | QUIC + ML-KEM |

**Prohibidos** (bloqueados por el linter de política): MD5, SHA-1, DES, 3DES, RC4, AES-128,
RSA-2048 standalone, ECDH-P256 standalone, ECDSA, TLS ≤ 1.2, SSL.

## Interfaz (ADR-0091 §6.2)

```rust
pub trait WinXCryptoProvider {
    fn encrypt(&self, data: &[u8], key: &[u8]) -> Result<EncryptedBlob, CryptoError>;
    fn decrypt(&self, blob: &EncryptedBlob, key: &[u8]) -> Result<Vec<u8>, CryptoError>;
    fn kem_keypair(&self) -> Result<KemKeypair, CryptoError>;        // ML-KEM-1024
    fn kem_encapsulate(&self, pk: &[u8]) -> Result<Encapsulation, CryptoError>;
    fn kem_decapsulate(&self, ct: &[u8], sk: &[u8]) -> Result<Vec<u8>, CryptoError>;
    fn derive_key(&self, password: &[u8], salt: &[u8]) -> Result<Vec<u8>, CryptoError>; // Argon2id
    fn sign(&self, data: &[u8], sk: &[u8]) -> Result<Signature, CryptoError>;           // ML-DSA
    fn verify(&self, data: &[u8], sig: &Signature, pk: &[u8]) -> Result<bool, CryptoError>;
    fn active_algorithms(&self) -> CryptoPolicySnapshot;   // crypto-agility
    fn update_policy(&mut self, policy: CryptoPolicy) -> Result<(), CryptoError>; // K2
}
```

El binding TS (`@winxos/crypto-provider`) expone el mismo contrato (`Promise`-based) + los tipos
de política, `classify()`/`isProhibited()` y `PolicyProvider`.

## Patrón de implementación (ADR-0088)

Igual que `winx-audio` (política pura) + Audiosrv (puente PipeWire):

- **Núcleo puro** (`winxos-crypto-provider`): política, registro, clasificación aprobado/prohibido,
  `update_policy` en caliente. **Sin librerías crypto, 100 % `cargo test` en host.**
- **Puente (backend)**: implementa las operaciones reales sobre la resolución de política —
  liboqs (ML-KEM/ML-DSA), RustCrypto (AES-256-GCM/Argon2id/SHA-3), cryptsetup (LUKS2). Feature-gated.
- `PolicyProvider` (impl de referencia) resuelve la política y, hasta enlazar el backend, devuelve
  `BackendNotWired(<algoritmo activo>)` — así los consumidores ya pueden integrarse contra el contrato.

## Uso (consumidores)

```ts
import { PolicyProvider } from "@winxos/crypto-provider";
const crypto = new PolicyProvider();              // carga LEP v1 (o crypto-policy.json)
crypto.activeAlgorithms();                         // { kem: "ML-KEM-1024", hybrid: true, ... }
// const blob = await crypto.encrypt(data, key);   // usa el algoritmo de la política, no hardcoded
```

Tools AKI asociadas (catálogo, pendiente §8.3): grupo `crypto.*`
(`generate_keypair`/`encrypt_file`/`sign`/`derive_key`/`audit_policy`/`update_policy`…).
