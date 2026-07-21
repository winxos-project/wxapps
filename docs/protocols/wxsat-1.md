<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 WinX OS Project Contributors -->

# `wxsat/1` — Protocolo de dispositivos companion de borde (satélites JarWinX)

> Spec formal del contrato definido en **[ADR-0100](../decisions/ADR-0100-edge-companion-device-protocol.md)**.
> Implementación de referencia (plano de control, host): **`apps/winx-satd`**.
> Firmware del dispositivo: sister-repo `ESP32S3-JarWinX` (no es Tier 0–4).
>
> **§8.3 ✅ aprobada (2026-07-02)**: material criptográfico de dispositivo + nueva superficie
> de red autorizados (alinea con [ADR-0091](../decisions/ADR-0091-cryptopolicy-winxos.md)).
> Restan los pasos técnicos (binding cripto real, firmware, socket), no de aprobación.

## 1. Alcance y modelo

Un **satélite** es un endpoint companion (voz / sensor / actuador) que participa en el
mesh como **peer de primera clase** distinto de un nodo WinX (ADR-0085). No corre WinXOS
(sin MMU, ~512 KB SRAM). El **plano de control** vive en Tier 3 (`winx-satd`/`winx-voiced`);
el orbe y la UI son *control surface* y **nunca** hablan directo con el satélite ni exponen
el AKI a la red (ADR-0037).

## 2. Identidad de dispositivo

- El satélite genera en primer arranque un par **Ed25519** (eFuse + flash encryption,
  secure boot). La clave privada nunca sale del dispositivo.
- `device_id = SHA-256(pubkey)[0..16]` (128 bits). **Inmutable** durante la vida del
  dispositivo. Forma canónica: hex de 32 caracteres.

## 3. Aprovisionamiento y emparejamiento (OOB)

Emparejamiento **fuera de banda** (patrón ADR-0070), sin directorio central ni nube:

1. **host** → `PairingSession::begin(host_pubkey, now, entropía)` genera un **código de 6
   dígitos** + un **nonce** de 16 bytes. Se muestra como QR: `wxsat-pair:<code>?n=<nonce_hex>`.
   TTL = 120 s.
2. **satélite** presenta: `code`, su `pubkey`, y una **prueba de posesión** = firma Ed25519
   del `nonce`.
3. **host** → `complete()` valida: vigencia (TTL), `code` (comparación en tiempo constante),
   y la firma del nonce (seam `winxos-crypto-provider`). Si OK, deriva `device_id` y añade
   el dispositivo a la **lista de confianza** (`TrustStore`). Todo emparejamiento se audita.

## 4. Transporte y handshake

El canal satélite↔host **reutiliza el handshake PQC del mesh** (ADR-0041): **X25519 +
ML-KEM-768** (`wxmesh/1`). Canal cifrado, **solo LAN**, deny-all egress (ADR-0003). La
elección 768 vs 1024 es un parámetro (crypto-agility, ADR-0091) — excepción acotada por los
recursos del MCU, **a revisar en §8.3**. `wxsat/1` corre **dentro** de ese canal cifrado;
este documento define el framing de aplicación, no el cifrado del transporte.

## 5. Esquema de capacidades

El satélite anuncia capacidades en los TXT records mDNS (`kind`, `device_id`, `name`,
`caps`, `version`; coherente con ADR-0085) y en un **descriptor firmado**:

```json
{ "mic": true, "spk": true, "screen": false,
  "sensors": ["temp"], "actuators": ["relay"],
  "version": "1.0.0", "fw_hash": "…" }
```

winx-satd verifica la firma del descriptor con la clave del par de confianza y publica las
capacidades al AKI como **tools con namespace por dispositivo** (ADR-0071):

| Capacidad | Tool AKI | Nivel |
| --- | --- | --- |
| `spk` | `sat.<id>.speak` | L2 (acción) |
| `mic` | `sat.<id>.listen` | L2 (acción) |
| `sensors[]` | `sat.<id>.sensor.read` | L1 (lectura) |
| `actuators[]` | `sat.<id>.act` | L2 (acción) |

## 6. Formato de mensajería (framed binario)

Cabecera fija (22 bytes, big-endian) + payload:

```
 offset  size  campo
 0       1     version      (=1)
 1       1     msg_type
 2       16    device_id
 18      4     len (u32)    longitud del payload
 22      len   payload
```

Límite defensivo del payload: **16 MiB**. Tipos de mensaje:

| `msg_type` | Nombre | Payload |
| --- | --- | --- |
| 1 | `HELLO` | JSON `{pubkey, nonce, proto}` (arranque de handshake) |
| 2 | `CAPS` | JSON `{descriptor, sig}` |
| 3 / 4 | `PING` / `PONG` | JSON `{seq}` / `{seq, rssi}` (RSSI alimenta `mesh.route_nearest`) |
| 5 / 6 | `VOICE_REQ` / `VOICE_RESP` | audio binario (PTT → STT → AKI → TTS) |
| 7 | `ACT` | JSON `{capability, args}` |
| 8 | `NOTIFY` | JSON `{text, level}` |
| 9 / 10 / 11 | `OTA_OFFER` / `OTA_CHUNK` / `OTA_ACK` | ver §7 |
| 255 | `ERROR` | JSON `{code, message}` |

El plano de control (HELLO/CAPS/ACT/NOTIFY/OTA) usa **JSON-RPC 2.0** en el payload
(consistente con `mesh.sock` y el LPC de csrss). Los frames de voz llevan audio crudo.

## 7. OTA firmado (A/B, anti-rollback)

- Las actualizaciones las sirve **el host** (no la nube), firmadas con **minisign/Ed25519**
  (patrón `release.key`, ADR-0045). Oferta: `{version, fw_sha256, size, signature, slot}`.
- El dispositivo verifica **antes de flashear**: (a) `version` estrictamente mayor que la
  instalada (**anti-rollback monotónico**), (b) firma válida sobre `version‖fw_sha256‖size`,
  (c) hash del binario recibido == `fw_sha256`.
- Escribe en la **partición contraria** (A/B) a la activa; rollback automático ante fallo
  de arranque.

## 8. Auditoría

Toda acción (emparejamiento, OTA, llamada AKI, acción de capacidad) se registra en un
**AuditLog encadenado** (`this = SHA-256(seq‖ts‖kind‖device‖detail‖prev)`), verificable
offline. Se consolida en el AuditLog canónico BLAKE2s del sistema (ADR-0016).

## 9. Privacidad

Sin telemetría. El satélite **no abre Internet** (deny-all egress). Captura de audio/datos
**solo bajo intención explícita** (PTT). Datos cifrados en tránsito; nada persiste en nube.

## 10. Verificación (ADR-0100)

- Emparejar por QR establece canal PQC y añade el dispositivo a la lista de confianza. ✔ (`pairing`, `manager`)
- El satélite aparece como peer `kind=satellite` con sus `caps`. ✔ (`mesh_client`, `caps`)
- `sat.<id>.speak` reproduce TTS en el dispositivo correcto vía `mesh.route_nearest`. ⏳ (integra con `winx-voiced`)
- Un OTA con **firma inválida** se rechaza y no flashea. ✔ (`ota`)
- El egress a Internet del satélite está **bloqueado**. ⏳ (Privacy Firewall, ADR-0003)
- Toda acción queda en el AuditLog encadenado. ✔ (`audit`)
