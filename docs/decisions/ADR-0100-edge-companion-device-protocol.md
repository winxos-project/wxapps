# ADR-0100: Protocolo de dispositivos companion de borde (satélites JarWinX) — aprovisionamiento, identidad, capacidades, transporte y OTA

- **Estado**: aceptado (2026-06-29)
- **Tier afectado**: 3 (`winx-voiced` / `winx-satd`, catálogo AKI) + **firmware companion** (sister-repo `ESP32S3-JarWinX`, **no es Tier 0–4**, análogo a la infra del [ADR-0044](ADR-0044-store-and-update-server.md))
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-27
- **Aprobación §8.3**: **requerida** — introduce material criptográfico de dispositivo y una nueva superficie de red. Debe pasar revisión de seguridad antes de producción (alinea con [ADR-0091](ADR-0091-cryptopolicy-winxos.md)).
- **Documentos relacionados**: [ADR-0085](ADR-0085-jarwinx-mesh-satellite-audio-routing.md) (satélites: descubrimiento/routing/audio — **este ADR provee el contrato de dispositivo que 0085 asume**), [ADR-0041](ADR-0041-mesh-postquantum-mlkem.md) (handshake PQC del mesh), [ADR-0091](ADR-0091-cryptopolicy-winxos.md) (política de criptografía), [ADR-0003](ADR-0003-privacy-by-design.md) (privacidad), [ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md) (catálogo AKI), [ADR-0016](ADR-0016-aki-hardened-isolation.md) (AuditLog encadenado), [ADR-0070](ADR-0070-config-sync-hosts.md) (emparejamiento fuera de banda), [ADR-0045](ADR-0045-reproducible-builds-and-signing.md) (firma minisign)

> No toca superficie congelada (`syscalls.def`): el plano de control vive en **userspace Tier 3** y el dispositivo es **companion**, no un port del OS. WinXOS **no corre** en el ESP32-S3.

---

## Contexto

El [ADR-0085](ADR-0085-jarwinx-mesh-satellite-audio-routing.md) ya introdujo la noción de **satélite JarWinX** y resolvió el descubrimiento por mDNS (`_jarwinx-sat._tcp.local.`), el enrutado por cercanía (`mesh.route_nearest`), la promoción del puente de voz a servicio Tier 3 (`winx-voiced`) y la política de audio «uno vs todos». Pero **0085 asume un contrato de dispositivo que no existe formalmente**. La auditoría que cita el propio 0085 lo confirma: hoy el ESP32-S3 funciona contra **una IP de bridge fija flasheada a mano**, el puente es un **script Python externo**, y **no hay**:

- identidad criptográfica del dispositivo,
- aprovisionamiento / emparejamiento,
- handshake cifrado satélite↔host,
- esquema de capacidades declarado,
- OTA firmado con rollback.

Restricciones de partida:

- **WinXOS no puede correr en el ESP32-S3**: sin MMU, ~512 KB SRAM, Xtensa LX7 (PSRAM opcional). El dispositivo es **companion/satélite**, no un port del sistema. Necesita un **protocolo de contrato**, no un tier.
- **Privacidad** ([ADR-0003](ADR-0003-privacy-by-design.md)): solo LAN, deny-all egress, sin nube, sin telemetría.
- **Crypto-agility** ([ADR-0091](ADR-0091-cryptopolicy-winxos.md)) con recursos de MCU: ML-KEM-768 (mbedTLS/PQClean) es viable en el S3; ML-KEM-1024 es pesado en RAM/latencia.

## Decisión

Se define **`wxsat/1`**, el protocolo de contrato de los dispositivos companion de borde. Provee la capa que el [ADR-0085](ADR-0085-jarwinx-mesh-satellite-audio-routing.md) da por hecha.

### 1. Clase de dispositivo y ubicación arquitectónica

- Un **satélite** es un endpoint companion (voz / sensor / actuador) que participa como **peer de primera clase distinto de un nodo WinX** (coherente con [ADR-0085](ADR-0085-jarwinx-mesh-satellite-audio-routing.md)).
- El **firmware** vive en el sister-repo `ESP32S3-JarWinX` (**no es Tier 0–4**, igual que la infra de servidores del [ADR-0044](ADR-0044-store-and-update-server.md)).
- El **plano de control** vive en Tier 3: `winx-voiced` (ya previsto en 0085) más un componente de emparejamiento/gestión `winx-satd` (o su extensión). El orbe y la UI son **control surface**; nunca hablan directo con el satélite ([ADR-0085](ADR-0085-jarwinx-mesh-satellite-audio-routing.md): Tier 2 no abre red).

### 2. Identidad de dispositivo

- Cada satélite genera en **primer arranque** un par de claves **Ed25519** y lo guarda en almacenamiento seguro del S3 (**eFuse + flash encryption**, secure boot).
- `device_id` = derivado (hash) de la clave pública. **Inmutable** y estable durante toda la vida del dispositivo.

### 3. Aprovisionamiento y emparejamiento (OOB)

- Emparejamiento **fuera de banda** reutilizando el patrón del [ADR-0070](ADR-0070-config-sync-hosts.md): código corto / QR mostrado por el host (o por el dispositivo en su AP/serial de setup).
- El emparejamiento establece confianza mutua y añade el satélite a la **lista de pares de confianza** del mesh. **Sin directorio central**, sin cuenta, sin nube.

### 4. Transporte y handshake

- El canal satélite↔host **reutiliza el handshake PQC del mesh** ([ADR-0041](ADR-0041-mesh-postquantum-mlkem.md): **X25519 + ML-KEM-768**, `wxmesh/1`). Canal cifrado, **solo LAN**, deny-all egress ([ADR-0003](ADR-0003-privacy-by-design.md)).
- **Crypto-agility** ([ADR-0091](ADR-0091-cryptopolicy-winxos.md)): el perfil de dispositivo se documenta como **excepción acotada** a la preferencia de ML-KEM-1024, justificada por los recursos del MCU. La elección 768 vs 1024 es un parámetro intercambiable, no estructural — **a revisar en §8.3**.

### 5. Esquema de capacidades

- El satélite anuncia capacidades en los **TXT records mDNS** (coherente con 0085: `kind`, `device_id`, `name`, `caps`, `version`) y en un **descriptor de capacidades firmado**: `caps = {mic, spk, screen?, sensors[], actuators[]}`, `version`, `fw_hash`.
- Las capacidades se exponen al **AKI** ([ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md)) como **tools con namespace por dispositivo** (`sat.<id>.speak`, `sat.<id>.sensor.read`, `sat.<id>.act`), sujetas a los permisos del catálogo. El satélite **no accede a AKI por su cuenta**: pasa por `winx-voiced`/`winx-satd` con whitelist (regla «no exponer AKI a la red», [ADR-0037](ADR-0037-jarwinx-server-remote-browser-access.md)).

### 6. Formato de mensajería (`wxsat/1`)

- **Framed binario** sobre el canal cifrado: cabecera de tamaño fijo (`version`, `msg_type`, `device_id`, `len`) + payload.
- Tipos mínimos: `HELLO`/`CAPS`, `PING`/`PONG` (heartbeat + **RSSI** que alimenta `mesh.route_nearest` de 0085), `VOICE_REQ`/`VOICE_RESP` (PTT → STT → AKI → TTS), `ACT` (ejecutar capacidad), `NOTIFY`, `OTA_*`.
- El plano de control usa **JSON-RPC sobre el frame** (consistente con `mesh.sock` y el LPC de `csrss`).

### 7. OTA firmado

- Las actualizaciones de firmware las sirve **el host** (no la nube), firmadas con **minisign/Ed25519** (mismo patrón que `release.key`, [ADR-0045](ADR-0045-reproducible-builds-and-signing.md)).
- El dispositivo **verifica la firma antes de flashear**, usa **particiones A/B del S3** con rollback automático ante fallo de arranque, y aplica **versión monotónica** anti-rollback.

### 8. Auditoría

- Toda acción del satélite (emparejamiento, OTA, llamada AKI, acción de capacidad) se registra en el **AuditLog encadenado BLAKE2s** ([ADR-0016](ADR-0016-aki-hardened-isolation.md)).

### 9. Privacidad

- Sin telemetría. El satélite **no abre Internet**. Captura de audio/datos **solo bajo intención explícita** (PTT). Datos cifrados en tránsito; nada persiste en nube.

## Alternativas consideradas

### Alternativa A — Portar WinXOS (o un Linux reducido) al ESP32-S3

- Pros: «un único OS» conceptual.
- Contras: **físicamente inviable** (sin MMU, 512 KB SRAM); no aporta valor — el interés del S3 es edge AI barato y de bajo consumo.
- **Descartada**.

### Alternativa B — Mantener la IP de bridge fija flasheada a mano (status quo)

- Pros: ya funciona en banco.
- Contras: sin identidad, sin seguridad, sin OTA, no escala; el propio [ADR-0085](ADR-0085-jarwinx-mesh-satellite-audio-routing.md) lo señala como flujo invertido y frágil.
- **Descartada**.

### Alternativa C — Protocolo propietario nuevo desde cero

- Pros: control total del diseño.
- Contras: reinventaría criptografía ya resuelta; reutilizar el handshake mesh ([ADR-0041](ADR-0041-mesh-postquantum-mlkem.md)) y minisign ([ADR-0045](ADR-0045-reproducible-builds-and-signing.md)) mantiene la crypto-agility del [ADR-0091](ADR-0091-cryptopolicy-winxos.md) con menos superficie nueva.
- **Descartada**.

### Alternativa D — Exponer AKI directamente al dispositivo

- Pros: menos indirección.
- Contras: viola «no exponer AKI a la red» ([ADR-0037](ADR-0037-jarwinx-server-remote-browser-access.md), `01_Arquitectura_Kernel.md §4`).
- **Descartada**: el satélite pasa por `winx-voiced`/`winx-satd` con whitelist.

## Consecuencias

### Positivas

- Cierra el contrato de dispositivo que el [ADR-0085](ADR-0085-jarwinx-mesh-satellite-audio-routing.md) asumía sin especificar.
- Identidad, OTA y capacidades formales; reutiliza la criptografía existente.
- El ESP32-S3 queda integrado **sin portar el OS**; el patrón es extensible a otros satélites (no solo voz).

### Negativas / riesgos

- **ML-KEM-768 en MCU**: coste de RAM/latencia a validar empíricamente en el S3.
- Gestión del ciclo de vida de claves de dispositivo (pérdida, rotación, des-emparejado).
- OTA A/B exige planificar el esquema de particiones del S3.
- Nueva superficie de red → **revisión §8.3** obligatoria.

### Acciones derivadas

- [ ] Spec formal `wxsat/1` (wire format + handshake).
- [ ] `winx-satd` (o extensión de `winx-voiced`) para emparejamiento y gestión.
- [ ] Firmware: identidad en eFuse + handshake X25519+ML-KEM-768 (mbedTLS / PQClean).
- [ ] Emparejamiento OOB (QR) en WinX Settings.
- [ ] Descriptor de capacidades + registro de tools AKI con namespace `sat.<id>.*`.
- [ ] OTA firmado con particiones A/B y anti-rollback.
- [ ] Integración con AuditLog ([ADR-0016](ADR-0016-aki-hardened-isolation.md)).
- [ ] **Benchmark** ML-KEM-768 en S3 (RAM y latencia de handshake).
- [ ] Revisión de seguridad §8.3.

## Verificación

- Emparejar un S3 por QR establece un canal PQC y lo añade a la lista de confianza.
- El satélite aparece en el mesh como peer `kind=satellite` con sus `caps`.
- `sat.<id>.speak` reproduce TTS en el dispositivo correcto vía `mesh.route_nearest` (0085).
- Un OTA con **firma inválida** se rechaza y no flashea.
- El egress a Internet del satélite está **bloqueado**.
- Toda acción del satélite queda en el **AuditLog** encadenado.

## Referencias

- [ADR-0085](ADR-0085-jarwinx-mesh-satellite-audio-routing.md) — satélites en el mesh (descubrimiento, routing, audio) — capa que consume este contrato.
- [ADR-0041](ADR-0041-mesh-postquantum-mlkem.md) — handshake PQC del mesh (`wxmesh/1`, X25519+ML-KEM-768).
- [ADR-0091](ADR-0091-cryptopolicy-winxos.md) — política de criptografía y crypto-agility.
- [ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md) — catálogo AKI / MCP.
- [ADR-0016](ADR-0016-aki-hardened-isolation.md) — AuditLog encadenado BLAKE2s.
- [ADR-0070](ADR-0070-config-sync-hosts.md) — emparejamiento fuera de banda.
