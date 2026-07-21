# ROADMAP-SEGURIDAD — WinXOS (ADR-0091 · Layered Encryption Policy)

> **Roadmap transversal y prioritario** que materializa **[ADR-0091](decisions/ADR-0091_CryptoPolicy_WinXOS.md)**
> (Layered Encryption Policy — LEP v1.0). **Condiciona todo el desarrollo de los Tiers 0–3** hasta que cada
> uno cumpla la política de cifrado. Complementa (no reemplaza) a [ROADMAP.md](ROADMAP.md).
>
> **Origen**: ADR-0091 (ACEPTADO 2026-06-26). **Catálogo**: [10_Catalogo_Servicios.md](10_Catalogo_Servicios.md) v1.1.
> **Convenciones**: ✅ completo · 🟡 parcial · 🟧 stub · ⬜ sin empezar · ⛔ gateado §8.3
> **Corte**: 2026-06-27 · **Objetivo**: WinXOS = sistema seguro y cifrado por defecto (Zero-Plaintext Mode).

---

## 0. Principios rectores (no negociables)

1. **Crypto-agility**: ningún algoritmo hardcoded. Todo componente consume `winxos-crypto-provider`
   (interfaz `WinXCryptoProvider`), nunca librerías crypto directamente. Política en
   `/etc/winxos/crypto-policy.json`, actualizable en caliente.
2. **Post-cuántico por defecto**: KEM = ML-KEM-1024 (híbrido con X25519 en transición). Firmas = ML-DSA-87.
   Mitigación **HNDL** ("harvest now, decrypt later") desde el primer handshake.
3. **Zero-Plaintext Mode (ZPM)**: ningún dato de usuario en claro en reposo ni en tránsito.
4. **Algoritmos prohibidos** (bloqueados en compilación): MD5, SHA-1, DES, 3DES, RC4, AES-128,
   RSA-2048 standalone, ECDH-P256 standalone, TLS ≤ 1.2, SSL.
5. **Defensa en capas**: FDE (LUKS2) ⊂ volúmenes VeraCrypt ⊂ WinX Vault ⊂ E2EE comms.

---

## 1. La pieza clave — `winxos-crypto-provider`

Es la **dependencia raíz**: sin ella, ningún otro trabajo de seguridad puede cumplir crypto-agility.
**Debe construirse primero** (Fase 0).

> **Patrón (ADR-0088)**: igual que `winx-audio` (estado/política puro, host-testable, sin HW) +
> Audiosrv (puente), el provider se parte en **crate de política puro `winxos-crypto-provider`
> (100 % `cargo test` en host)** + un puente que *aplica* (liboqs/libsignal/cryptsetup). La fuente de
> verdad es la política; el backend solo la ejecuta. Así la Fase 0 es validable sin hardware.

- **Crate Rust** `winxos-crypto-provider` + binding TS (consumible desde el SDK `@winxos/*`).
- Implementa `WinXCryptoProvider` (ADR-0091 §6.2): `encrypt/decrypt`, `kemKeypair/encapsulate/decapsulate`,
  `deriveKey` (Argon2id), `sign/verify` (ML-DSA), `activeAlgorithms/updatePolicy`.
- Backend PQC: **liboqs** (ML-KEM/ML-DSA) + `ring`/`RustCrypto` (AES-256-GCM, ChaCha20-Poly1305, SHA-3, Argon2id).
- Lee/valida `/etc/winxos/crypto-policy.json` (schema + versión `WINXOS_LEP_V1`).
- **Linter de política** (CI): falla el build si detecta uso directo de un algoritmo prohibido o de una
  librería crypto fuera del provider.

---

## 2. Gap analysis por Tier (estado actual → requerido por LEP)

### Tier 0 — Kernel (WinX-NT / Linux 6.18-winx1)

| Requisito LEP | Estado actual | Gap / trabajo |
| --- | --- | --- |
| FDE dm-crypt + LUKS2 (AES-256-XTS) | dm-verity activo; dm-crypt en mainline | ⬜ Habilitar dm-crypt/LUKS2 en config kernel + initramfs unlock |
| Módulo `veracrypt.ko` (volúmenes usuario) | no existe | ⬜ Portar/empaquetar módulo out-of-tree contra WinX-NT |
| Keyring kernel sellado en TPM 2.0 | TPM presente (dm-verity) | 🟧 Sellado de master key en TPM 2.0 (PCR policy) |
| Swap + hibernación cifrados | — | ⬜ Swap sobre dm-crypt; imagen de hibernación AES-256 |
| Entropía/RNG robusto para PQC | kernel RNG | 🟡 Verificar `getrandom`/jitterentropy para keygen ML-KEM |

### Tier 1 — Base (userspace mínimo / Win32 compat)

| Requisito LEP | Estado actual | Gap / trabajo |
| --- | --- | --- |
| `winxos-crypto-provider` (raíz crypto-agility) | 🟡 **núcleo hecho** (crate+binding+linter, 49 tests) | backend real (liboqs/RustCrypto) pendiente |
| `winxos-veracrypt-service` (daemon + `winx-vault-bridge.so`) | no existe | ⬜ daemon systemd + bridge a `vault.volume.*` |
| Win32 CNG/CAPI → `winxos-crypto-provider` | DLLs Win32 (ADR-0088) | ⬜ Mapear bcrypt/ncrypt/advapi32 al provider; **ninguna DLL ve claves del sistema** |
| IPC entre daemons: TLS 1.3 + ML-KEM | sockets locales | 🟧 Canalizar IPC sensible por TLS 1.3 + ML-KEM |
| `cryptsetup`/LUKS2 tooling en el live | — | ⬜ Empaquetar cryptsetup + integración instalador |

### Tier 2 — Desktop (Wayland / Glass)

| Requisito LEP | Estado actual | Gap / trabajo |
| --- | --- | --- |
| Plugin VeraCrypt en `jarwinx-files` (`VCVolumeProvider` + `VCMountDialog`) | files sin crypto | ⬜ Provider de volúmenes + diálogo de montaje (Glass) |
| `winx-vault` GUI → `vault.*` + `vault.volume.*` | app existe (datos demo) | 🟡 Cablear a tools reales del vault + estado de volúmenes |
| Instalador: pantalla "Seguridad" (FDE, VeraCrypt, ZPM) | instalador sin ZPM | ⬜ Pantalla ZPM (niveles 1–4) + passphrase + TPM opt-in |
| `winxos-settings`: política crypto + selector de canal (Signal/SimpleX) + perfil de riesgo | settings sin crypto | ⬜ Sección Seguridad/Mensajería |
| `jarwinx-meet`: SRTP + DTLS con ML-KEM (señalización) | meet 🟡 v1.2 | 🟧 PQC en señalización |

### Tier 3 — AI / Servicios (JarWinX / winx-akid)

| Requisito LEP | Estado actual | Gap / trabajo |
| --- | --- | --- |
| `@winxos/signal-protocol` (PQXDH + SPQR) | no existe | ⬜ wrapper `libsignal` + bindings Node/WASM + `ALIAProviderAdapter` |
| `@winxos/simplex-adapter` (sin IDs + Tor) | no existe | ⬜ canal anónimo + `TorBridge` + QR invite (Glass) |
| `jarwinx-mesh`: ML-KEM-1024 + ChaCha20-Poly1305 | mTLS + Noise (v1.3) | 🟧 Sustituir handshake por ML-KEM; data por ChaCha20-Poly1305 |
| `winx-akid`: TLS 1.3 + ML-KEM (FIPS 203) | broker userspace (ADR-0071) | 🟧 Transporte PQC del broker |
| `vault.*`: AES-256-GCM + Argon2id | tools en catálogo | 🟡 Asegurar provider + KDF Argon2id |
| AKI tools `crypto.*`/`vault.volume.*`/`messaging.*` | catalogados (v1.4) | ⛔ Alta en `syscalls.def`/OpenAPI **gateada §8.3** |
| RAG crypto (dominio del RAG sistema) + system prompt | 🟡 estructura + docs (`docs/crypto/`) | ingesta efectiva (Fase 1) |

### Tier 4 — Addons (Store)

| Requisito LEP | Estado actual | Gap / trabajo |
| --- | --- | --- |
| Manifest `.wxapp` declara nivel de cifrado requerido | manifest sin campo | ⬜ Campo `encryption.level` + validación en Store |
| Apps de terceros: datos solo vía WinX Vault API | sandbox parcial | 🟡 Forzar acceso a datos por Vault API (sin claves directas) |

---

## 3. Fases de desarrollo

> Las fases 0–1 son **independientes de los blockers de Tier 0/1** (Wine 11, fork kernel) salvo la parte de
> kernel-config de FDE — pueden avanzar en paralelo (ADR-0091 §10, nota).

### Fase 0 — Fundamentos crypto-agility (P0) · *bloquea todo lo demás* — **núcleo HECHO (2026-06-27)**

- [x] `winxos-crypto-provider` (crate Rust, `subsystems/`) + binding TS `@winxos/crypto-provider` —
      interfaz `WinXCryptoProvider`, registro de agility, clasificación aprobado/prohibido. **24 `cargo test` + 15 bun, verde.**
- [x] `/etc/winxos/crypto-policy.json` (`subsystems/winxos-crypto-provider/`) + `crypto-policy.schema.json` +
      validador (`CryptoPolicy::validate`) + **carga en caliente** (`update_policy`, validada).
- [x] **Linter de política** (`@winxos/crypto-provider` `bin/crypto-policy-lint.ts`): bloquea algoritmos
      prohibidos + imports crypto directos. **10 tests + CLI (0 infracciones en 82 ficheros de `subsystems/`).**
- [x] Dominio crypto en el **RAG del sistema** (ADR-0092 §2.5, **no un RAG aparte**): estructura +
      docs WinXOS (`docs/crypto/`) + extensión del system prompt. *(Ingesta efectiva = Fase 1.)*
- [x] **Revisión §8.3 FIRMADA** (diseño, 2026-06-27 · `docs/security/aki-crypto-tools-8.3-review.md`):
      `crypto.*`/`vault.volume.*` aditivos → AKI v1.4 (+14); `messaging.*` por IPC del shell. El alta
      efectiva en `syscalls.def`/OpenAPI queda sujeta al **check §8.3 de implementación**.
- [ ] **Puente (backend) real**: liboqs (ML-KEM/ML-DSA) + RustCrypto (AES-256-GCM/Argon2id/SHA-3) +
      cryptsetup — feature-gated sobre el núcleo. *(El núcleo ya expone el contrato; esto lo "enchufa".)*

### Fase 1 — Datos en reposo / Zero-Plaintext niveles 1–3 (P1)

- [ ] Tier 0: dm-crypt + LUKS2 (AES-256-XTS) en config kernel + initramfs; sellado TPM 2.0; swap/hibernación cifrados.
- [ ] Tier 1: `winxos-veracrypt-service` + `winx-vault-bridge.so`; `cryptsetup` en el live.
- [ ] Tier 2: plugin VeraCrypt en `jarwinx-files`; pantalla "Seguridad" del instalador (niveles 1–2); `winx-vault` cableado.
- [ ] Tier 3: `vault.*` sobre `winxos-crypto-provider` (AES-256-GCM + Argon2id).
- [ ] AKI ⛔: alta de `vault.volume.*` (5) — **gateada §8.3** (diff explícito antes de aplicar).

### Fase 2 — Comunicaciones E2EE post-cuánticas / ZPM nivel 4 (P1–P2)

- [ ] Tier 3: `@winxos/signal-protocol` (PQXDH + Triple Ratchet SPQR) + `ALIAProviderAdapter`.
- [ ] `jarwinx-mesh`: handshake ML-KEM-1024 + datos ChaCha20-Poly1305.
- [ ] `winx-akid`: transporte TLS 1.3 + ML-KEM.
- [ ] Tier 2: `jarwinx-meet` SRTP/DTLS + ML-KEM en señalización.
- [ ] AKI ⛔: alta de `crypto.*` (9) + subset Signal de `messaging.*` — **gateada §8.3**.

### Fase 3 — Anonimato + ZPM completo (P2)

- [ ] `@winxos/simplex-adapter` + `TorBridge` + QR invite (Glass).
- [ ] AKI ⛔: subset SimpleX de `messaging.*`.
- [ ] ZPM niveles 3–4 en instalador (cifrado de `/tmp`, swap, logs).
- [ ] `winxos-settings`: UI de política crypto + selector de canal + perfil de riesgo.
- [ ] Tier 4: campo `encryption.level` en manifest `.wxapp` + validación en Store.

### Fase 4 — Cifrado de RAM (P3 · futuro post-v1.0)

- [ ] AMD SME / Intel TME (ZPM nivel 5) según soporte de hardware.

---

## 4. Gating y aprobaciones

- **§8.3 — Catálogo AKI congelado**: el **core de 43 tools (v1.2) NO se modifica** (ADR-0008/0089).
  Los grupos nuevos se añaden como **grupos aditivos por semver-minor** (precedentes `clipboard.*`
  ADR-0017, `mcp.*` ADR-0089), nunca tocando el core. Reparto recomendado:
  - `crypto.*` (9) y `vault.volume.*` (5) → **grupos aditivos del catálogo AKI** (sistema, K1/K2).
    **Aprobados (firma §8.3 de diseño, 2026-06-27)** → catálogo AKI **v1.4 (+14)**. El alta efectiva en
    `syscalls.def`/OpenAPI requiere el **diff explícito** + check de implementación (difícil de revertir).
  - `messaging.*` (8) → **tools dinámicas de Tier 3** (Signal/SimpleX). **Decidido (firma §8.3, 2026-06-27):
    superficie IPC de `jarwinx-shell`** (`tools.list`/`tools.call`, ADR-0092 §2.3), **fuera** del catálogo.
  - Servidores MCP externos relacionados (si los hubiera) seguirían el namespace federado
    `mcp.<srv>.<tool>` (ADR-0089), disjunto del core.
- **§8.3 — Revisión de seguridad**: ADR-0091 requiere revisión de seguridad antes de producción.
  La Fase 0 incluye esa revisión para los grupos AKI; cada fase posterior pasa una **auditoría LEP** del tier.
- **Diseño aprobado**: ADR-0091 está ACEPTADO; la implementación procede sin sign-off por feature
  (gates aprobados, [ROADMAP.md §7](ROADMAP.md)).

---

## 5. Criterios de aceptación (de ADR-0091 §11)

- [ ] `winxos-veracrypt-service`, `@winxos/signal-protocol`, `@winxos/simplex-adapter`, `winxos-crypto-provider`
      registrados en catálogo ✅ (hecho, 10_ v1.1).
- [ ] `WinXCryptoProvider` definido y documentado en el SDK.
- [ ] `crypto-policy.json` con schema validado; algoritmos prohibidos bloqueados en compilación.
- [ ] Corpus RAG `jarwinx-crypto-rag` indexado; system prompt JarWinX con dominio crypto.
- [ ] Grupos AKI `crypto.*`/`vault.volume.*`/`messaging.*` dados de alta (post-§8.3).
- [ ] Integración: ciclo cifrado/descifrado completo en ZPM; handshake PQXDH entre dos JarWinX.
- [ ] Guía ZPM en el instalador.

---

## 6. Alineación con ADRs recientes (0088–0092)

Restricciones y patrones de los últimos ADR que **condicionan** este roadmap:

- **ADR-0088 (audio)** — patrón de subsistema: **crate de política puro host-testable + puente que aplica**.
  `winxos-crypto-provider` lo replica (ver §1). Precedente de "todo userspace, nada en `syscalls.def`".
- **ADR-0089 (MCP federation)** — el **catálogo core (43 tools) está congelado**; se amplía con **grupos
  aditivos semver-minor** y/o el namespace federado `mcp.<srv>.<tool>`. **Deny-all por tool**, secretos en
  **`winx-vault`**, **egress solo declarado** vía Privacy Firewall, auditoría hash-chain. Aplica a `crypto.*`/
  `vault.volume.*` (grupos aditivos) y a cualquier mensajería con red (egress declarado, nunca por defecto).
- **ADR-0090 (menu bar)** — las UIs crypto nuevas (`VCMountDialog`, sección Seguridad de Settings) publican
  su menú por la superficie global (`window.setMenu`), como el resto de apps.
- **ADR-0092 (memoria/RAG/autonomía JarWinX)**:
  - **Naming**: `@winxos/*` es el scope **canónico**; `@winxos/*` son alias legados en transición (ya aplicado).
  - **RAG unificado**: el corpus crypto de ADR-0091 §8 **no es un RAG aparte** — es un **dominio del RAG del
    sistema** (ADR-0092 §2.5), que ya ingiere el SDK `@winxos/*`. El provider crypto se indexa automáticamente.
  - **Tools dinámicas Tier 3 por IPC del shell** (`tools.list`/`tools.call`): vía recomendada para `messaging.*`
    sin tocar el catálogo congelado (ver §4).
  - **Autonomía + claves**: la autonomía de JarWinX (build/aprendizaje en reposo) **se detiene en §8.3** ante
    claves criptográficas, kernel, loader PE, catálogo AKI y OpenAPI. La crypto-policy y las claves son zona gateada.
  - **Privacidad (ADR-0003)**: memoria/RAG/idle y la propia crypto son **100 % locales, cero red**; Signal/SimpleX
    son **egress opt-in declarado**, nunca activado por defecto.

---

## 7. Referencias

- [ADR-0091 — Layered Encryption Policy](decisions/ADR-0091_CryptoPolicy_WinXOS.md)
- [10_Catalogo_Servicios.md](10_Catalogo_Servicios.md) (v1.1, grupos AKI v1.4)
- [ROADMAP.md](ROADMAP.md) (roadmap general · §7 gates) · [08 InterWinX/Mesh](08_InterWinX_com.md)
- ADRs relacionados: ADR-0062 (clipboard/data-control), ADR-0071 (winx-akid userspace), ADR-0078 (nativización), ADR-0088 (audio/PipeWire · patrón crate+puente), ADR-0089 (MCP federation · grupos aditivos/freeze), ADR-0092 (memoria/RAG/autonomía · RAG unificado, IPC tools, §8.3 claves)
