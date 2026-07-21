<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 WinX OS Project Contributors -->

# winx-satd — plano de control de satélites JarWinX (`wxsat/1`)

Implementa **ADR-0100**: el contrato de los dispositivos companion de borde (satélites
JarWinX, p. ej. ESP32-S3) que el **ADR-0085** asumía sin especificar. Tier 3, nativo Rust
(sibling de `winx-voiced`/`jarwinx-mesh`). El firmware del dispositivo vive en el
sister-repo `ESP32S3-JarWinX` (no es Tier 0–4).

> **§8.3**: ✅ **aprobada (2026-07-02)** — material criptográfico de dispositivo + nueva
> superficie de red autorizados (alinea con ADR-0091). Quedan los pasos técnicos (binding de
> cripto real, firmware, servidor del socket), no de aprobación.

## Qué provee (ADR-0100)

| § | Capa | Módulo |
| --- | --- | --- |
| §6 | Mensajería framed `wxsat/1` (wire format) | [`wire`](src/wire.rs) |
| §2 | Identidad Ed25519 + `device_id` + lista de confianza | [`identity`](src/identity.rs) |
| §3 | Emparejamiento OOB (código/QR, prueba de posesión) | [`pairing`](src/pairing.rs) |
| §5 | Descriptor de capacidades + tools AKI `sat.<id>.*` | [`caps`](src/caps.rs) |
| §7 | OTA firmado A/B + anti-rollback monotónico | [`ota`](src/ota.rs) |
| §8 | AuditLog encadenado | [`audit`](src/audit.rs) |
| §1/§5 | Orquestación del plano de control | [`manager`](src/manager.rs) |
| §4 | Registro del satélite como peer del mesh (solo-UNIX) | [`mesh_client`](src/mesh_client.rs) |

La spec formal del protocolo: [`docs/protocols/wxsat-1.md`](../../docs/protocols/wxsat-1.md).

## Fronteras de seguridad

- **Cripto real delegada** (crypto-agility, ADR-0091): la verificación de firmas
  Ed25519/minisign es un *seam* (`crypto::SignatureVerifier`) que se cablea a
  `winxos-crypto-provider`. El canal cifrado (X25519+ML-KEM-768, `wxmesh/1`) lo aporta
  `jarwinx-mesh` (ADR-0041). Sin proveedor real → `DenyAllVerifier` (**fail-closed**).
- **El satélite nunca habla directo con el AKI** (ADR-0037): sus capacidades se publican
  como tools `sat.<id>.*` que winx-satd media; deny-all para dispositivos no emparejados.
- **Privacidad** (ADR-0003): solo LAN, sin telemetría; captura de audio solo bajo PTT.

## Build & test

```sh
cargo test          # 39 tests de protocolo (host-independiente)
cargo build --release
```

La lógica de protocolo (wire/identity/pairing/caps/ota/audit/manager) es
platform-independent y se testea en cualquier host; el `mesh_client` (UNIX socket) es
solo-Linux (cfg-gated), como en `winx-voiced`.

## Estado

- ✅ Wire format, identidad, emparejamiento OOB, capacidades→AKI, OTA anti-rollback, audit
  encadenado — implementados y testeados.
- ⏳ **Pendiente (§8.3 ✅ aprobada; trabajo técnico)**: binding de cripto real
  (`winxos-crypto-provider`), handshake PQC vía mesh, servidor del socket `/run/winx/sat.sock`,
  UI de emparejamiento (QR) en Settings, firmware S3 + benchmark ML-KEM-768.
