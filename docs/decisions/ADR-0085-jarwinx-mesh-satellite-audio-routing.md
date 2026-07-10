# ADR-0085: Satélites JarWinX en el mesh — descubrimiento, enrutado por cercanía y política de audio

- **Estado**: aceptado
- **Tier afectado**: 3 (mesh + bridge de voz) + 2 (Settings / `winx-mesh-dashboard`)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-19
- **Documentos relacionados**: [ADR-0001](ADR-0001-four-tier-separation.md), [ADR-0003](ADR-0003-privacy-by-design.md), [ADR-0007](ADR-0007-rebranding-winxos-jarwinx.md), [ADR-0041](ADR-0041-mesh-postquantum-mlkem.md), [ESP32S3-JarWinX/docs/ROADMAP_JarWinX_Voice_Bridge.md §5](../../ESP32S3-JarWinX/docs/ROADMAP_JarWinX_Voice_Bridge.md)

---

## Contexto

Existe la expectativa de producto de que el **orbe JarWinX** detecte los módulos
**ESP32-S3-JarWinX** activos en la red, reconduzca cada mensaje al **dispositivo más
cercano**, replique la acción en pantalla y reproduzca el audio en **un dispositivo o en
todos** según un ajuste. Una auditoría del código (2026-06-19) confirma que **esa
funcionalidad no está implementada como flujo coherente**; los bloques existen pero
desconectados y, en parte, con el sentido del flujo invertido:

1. **El orbe es solo UI local.** `apps/winx-panel/src/components/orb/JarWinXOrb.tsx` +
   `hooks/useOrbState.ts` dibujan partículas que reflejan el estado del agente *local*
   (`idle/thinking/working…`) suscritas al canal IPC `org.winx.intelligence:state.changed`.
   No tiene red, descubrimiento de dispositivos ni enrutado de audio. **Es Tier 2 y debe
   seguir siéndolo** (ADR-0001: Tier 2 no abre sockets de red ni orquesta flota).
2. **El mesh descubre PCs WinX, no satélites.** `apps/jarwinx-mesh` (`discovery.rs`)
   anuncia/busca `_jarwinx-mesh._tcp.local.` entre nodos WinX. El ESP32 no se anuncia ahí.
   `PeerTable` (`peer.rs`) **no guarda métrica de proximidad**; `mesh.ping` da latencia TCP
   pero nada selecciona "el más cercano".
3. **El flujo ESP32 va al revés.** El dispositivo es el iniciador: push-to-talk →
   `POST /voice` a una **IP de bridge fija flasheada a mano** → `jarwinx_aki_bridge.py`
   (STT→AKI→TTS) **devuelve el WAV al mismo dispositivo**. El auto-descubrimiento mDNS es un
   pendiente (roadmap §5.5) y, aun así, sería dispositivo→bridge.
4. **El audio "uno vs todos" no existe como ajuste.** El bridge dispara `aki.speech_speak()`
   en el PC en paralelo (hardcodeado); el "Toggle dual output" sigue pendiente (roadmap §5.2).
   No hay fan-out a N dispositivos ni política configurable.

Además el bridge de voz es hoy un **script Python externo** (`ESP32S3-JarWinX/scripts/`),
no un servicio Tier 3 nativo. No hay un lugar arquitectónico donde vivan el descubrimiento
de satélites, el enrutado por cercanía y la política de audio.

## Decisión

Se introduce la noción de **satélite JarWinX**: un dispositivo de voz (ESP32-S3-JarWinX, u
otro endpoint de audio) que participa en el mesh como **clase de peer de primera categoría,
distinta de un nodo WinX completo**. La lógica de flota vive en **Tier 3 (`jarwinx-mesh`)**;
el orbe y el resto de la UI son solo *control surface*.

### 1. Descubrimiento de satélites (Tier 3)

- El bridge de voz se promueve a **servicio Tier 3 nativo `winx-voiced`** (cierra roadmap
  §5.7) y se anuncia por mDNS como **`_jarwinx-sat._tcp.local.`** (tipo de servicio nuevo,
  separado de `_jarwinx-mesh._tcp` para no confundir satélites con nodos WinX).
- TXT records mínimos: `kind=voice`, `device_id=<estable>`, `name=<amigable>`,
  `caps=mic,spk,screen?`, `version=<n>`.
- `jarwinx-mesh` navega ambos servicios y mantiene los satélites en una tabla análoga a
  `PeerTable` con un campo `kind` (`node` | `satellite`). **Se mantiene deny-all
  (ADR-0003): solo LAN, sin salida a Internet, handshake PQC (ADR-0041) reutilizado.**

### 2. Métrica de cercanía y `mesh.route_nearest`

`Peer`/satélite gana una señal de proximidad. **No se inventa hardware**: se usa una métrica
compuesta y degradable, en orden de preferencia según lo disponible:

1. **RSSI** reportado por el satélite en su TXT/heartbeat (cuando el firmware lo exponga).
2. **Última interacción** (el satélite que originó la última petición de voz es, por
   definición, el cercano al usuario en ese momento) — proxy barato y robusto.
3. **Latencia** (`mesh.ping` existente) como desempate.

Nuevo método JSON-RPC en `jarwinx-mesh` (socket `/run/winx/mesh.sock`):

```
mesh.route_nearest
  params: { "intent": "speak" | "notify" | "act", "payload": <opaco>, "exclude": [id?] }
  result: { "target": "<satellite_id>", "score": <number>, "reason": "rssi|recency|latency" }
```

Selecciona el satélite con mejor score y devuelve el destino (no ejecuta el envío; el
llamante —`winx-voiced`/JarWinX Shell— hace el `dispatch`). Si no hay satélites:
`{ "target": null, "reason": "no_satellites" }` (degradar, nunca crash).

### 3. Política de audio (setting persistido)

Ajuste **`audio.routing`** persistido (no hardcodeado en el bridge), con valores:

- **`single`** (por defecto): el audio se reproduce **solo en el dispositivo destino**
  (el más cercano, o el que originó la interacción).
- **`broadcast`**: fan-out del WAV a **todos** los satélites con `caps=spk` + opcional PC.
- **`follow`** (futuro): sigue al usuario entre satélites según `recency`.

Se expone en **Settings (Tier 2)** y se refleja en **`winx-mesh-dashboard`**; el motor que lo
aplica es `winx-voiced` (Tier 3). La pantalla ("replicar acciones") es ortogonal al audio:
se modela como `intent=act|notify` enviado al destino y, si la política es `broadcast`,
también a los demás con `caps=screen`.

### 4. Frontera de responsabilidades

| Pieza | Responsabilidad | Tier |
| ----- | --------------- | ---- |
| Orbe (`winx-panel`) | Solo reflejar estado y abrir/pausar; **sin red** | 2 |
| Settings / `winx-mesh-dashboard` | Elegir `audio.routing`, ver satélites | 2 |
| `jarwinx-mesh` | Descubrir satélites + `mesh.route_nearest` | 3 |
| `winx-voiced` (ex-bridge) | STT/TTS, dispatch según política, fan-out | 3 |
| Firmware ESP32 | Anunciar `_jarwinx-sat._tcp`, reportar RSSI, reproducir | dispositivo |

## Alternativas consideradas

### Alternativa A — Meter el descubrimiento/routing en el orbe (Tier 2)
- Pros: "todo en el orbe", aparentemente simple.
- Contras: **viola ADR-0001** (Tier 2 abriría sockets de red y orquestaría flota) y acopla
  UI con transporte. **Descartada.**

### Alternativa B — Dejar el bridge Python como está y añadirle el routing
- Pros: cero promoción a Tier 3.
- Contras: script externo fuera de la ISO, sin PQC ni ciclo de vida gestionado; el routing
  quedaría invisible para el resto del sistema. **Descartada** (roadmap §5.7 ya pide el ADR).

### Alternativa C — Tratar el satélite como un nodo WinX más (`_jarwinx-mesh._tcp`)
- Pros: reutiliza la tabla existente sin tipo nuevo.
- Contras: confunde capacidades (un ESP32 no expone tools AKI ni acepta sesiones de nodo);
  rompe supuestos de `mesh.connect`. **Descartada** a favor del tipo `kind=satellite`.

## Consecuencias

### Positivas
- El comportamiento esperado (cercanía + audio uno/todos) pasa a tener un hogar arquitectónico
  claro, reutilizando mDNS + PQC ya existentes (ADR-0041) y respetando tiers (ADR-0001).
- El orbe permanece simple y testeable; la flota es observable desde `winx-mesh-dashboard`.

### Negativas / riesgos
- Requiere **cambio de firmware** (anunciar `_jarwinx-sat._tcp`, reportar RSSI) — degradar a
  la métrica `recency` mientras el firmware no lo soporte.
- `broadcast` multiplica tráfico de audio en LAN; limitar por `caps=spk` y tamaño de flota.
- Promover el bridge a `winx-voiced` Tier 3 es trabajo no trivial (ciclo de vida, PQC, ISO).

### Acciones derivadas
- [x] `jarwinx-mesh`: navegar `_jarwinx-sat._tcp`, campo `kind`, `mesh.route_nearest`. *(2026-06-19)*
- [x] `Peer`/satélite: señal de proximidad compuesta (rssi|recency|latency). *(2026-06-19)*
- [x] `winx-voiced` (Tier 3, **Rust**): routing + política de audio; fan-out de push pendiente de #6. *(2026-06-19)*
- [x] Setting `audio.routing` en Settings (sección JarWinX + `voicePolicy.ts`) + satélites/routing en `winx-mesh-dashboard`. *(2026-06-19)*
- [x] Firmware ESP32 (2026-06-19): módulo `winx_sat_mesh.h` (mDNS `_jarwinx-sat._tcp` + RSSI + `device_id`) + 4 enganches **aplicados en v3 y v4** (include + `winxsat::begin` + `loopTick` + cabecera `X-Device-Id`). v5 queda sin parchear: está truncado/untracked → regenerar v6 desde v4.
- [ ] Tests LAN (análogo a `apps/jarwinx-mesh/tests/lan-test.sh`) con 2 satélites simulados.

## Estado de implementación (2026-06-19)

**Incremento 1 — `jarwinx-mesh` (Tier 3) implementado.** `src/peer.rs` (`PeerKind`,
métrica `nearest` rssi→recencia→latencia, `touch`/`set_latency`, 7 tests unitarios),
`src/discovery.rs` (browse dual `_jarwinx-mesh._tcp` + `_jarwinx-sat._tcp`, parseo TXT
`device_id/name/caps/rssi`), `src/ipc.rs` (`mesh.route_nearest`, `mesh.list_satellites`,
`mesh.touch`, latencia en `mesh.ping`), `src/main.rs` y `src/cli.rs` (`route`, `list-sats`).
Lógica del scoring validada (8/8) por port de referencia; `cargo test` real pendiente en
WSL (sin toolchain Rust en el entorno Cowork).

**Incremento 2 — `winx-voiced` (Tier 3, Rust) implementado.** Crate `apps/winx-voiced/`
(`policy.rs` política `single`/`broadcast`/`follow` + `plan_dispatch`; `mesh_client.rs`
`MeshApi`/cliente JSON-RPC del mesh; `dispatcher.rs` `decide`/`dispatch_audio`; `main.rs`
CLI `decide`/`satellites`; tests inline de `policy` y `dispatcher`). Reescrito de un primer
borrador Python a **Rust** por la convención de lenguajes Tier 3 (NOTAS-INGENIERIA.md §8.1). Lógica
validada por port de referencia (14/14); `cargo test` pendiente en WSL. El push del audio a
otros satélites (broadcast) degrada hasta el endpoint de altavoz del firmware (#6).

**Incremento 3 — Settings + dashboard (Tier 2) implementado.** `winxos-settings`: helper puro
`voicePolicy.ts` ((de)serializa `voice.toml`) + control en la sección JarWinX (selector
`single`/`broadcast`/`follow` + switch PC; persiste `~/.config/winx/voice.toml`) + test
`voicePolicy.test.ts`. `winx-mesh-dashboard`: lista de satélites + indicador de routing.
(De)serialización validada por port (10/10); `bun test`/`tsc` pendientes en WSL.

**Incremento 4 — firmware ESP32 (parcial).** `ESP32S3-JarWinX/arduino/winx_sat_mesh.h`
(autocontenido: anuncia `_jarwinx-sat._tcp` con TXT `device_id/name/caps/rssi`, refresca
RSSI, expone `device_id`) + `WINX_SAT_INTEGRATION.md` (4 enganches). No se editaron los
`.ino` in situ: el sketch v5 está **truncado** (sin `setup()`/`loop()`) y toda `arduino/`
está **untracked en git** → cablear sobre v4/v6 tras commitear. **Nota:** los scripts Python
de `ESP32S3-JarWinX/scripts/` deben migrarse a Rust/Node (NOTAS-INGENIERIA.md §8.1), destino `winx-voiced`.

## Verificación

- Con 2 satélites en la LAN, `mesh.route_nearest` devuelve el de mejor RSSI; al forzar
  `recency` (uno acaba de hablar), conmuta el destino y `reason` lo refleja.
- `audio.routing=single`: el WAV suena **solo** en el destino. `broadcast`: suena en todos
  los `caps=spk`. El cambio se persiste y sobrevive a reinicio del servicio.
- Sin satélites, `route_nearest` degrada (`target:null`) sin crash; el orbe no se ve afectado.
- El orbe sigue sin abrir sockets de red (revisión estática: 0 imports de transporte en
  `winx-panel`).

## Referencias

- ADRs relacionados: ADR-0001 (tiers), ADR-0003 (privacidad/deny-all), ADR-0041 (mesh PQC),
  ADR-0007 (naming JarWinX).
- Roadmap del bridge de voz: `ESP32S3-JarWinX/docs/ROADMAP_JarWinX_Voice_Bridge.md` §5.2,
  §5.5, §5.7.
- Código auditado: `apps/jarwinx-mesh/src/{discovery,peer,ipc}.rs`,
  `apps/winx-panel/src/components/orb/JarWinXOrb.tsx`,
  `ESP32S3-JarWinX/scripts/jarwinx_aki_bridge.py`.
