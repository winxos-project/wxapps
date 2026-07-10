# ADR-0088: Subsistema de audio — núcleo `winx-audio` + Audiosrv sobre puente PipeWire

- **Estado**: aceptado
- **Tier afectado**: 1 (`subsystems/winx-audio`, Audiosrv) — transversal con Tier 2 (WinMM/DirectSound)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-19
- **Documentos relacionados**: [ADR-0086](ADR-0086-winx-nt-executive-architecture.md) (ejecutivo), [ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md) (catálogo AKI incluye tools `audio.*`), [ADR-0085](ADR-0085-jarwinx-mesh-satellite-audio-routing.md) (enrutado de audio del mesh JarWinX), [ADR-0002](ADR-0002-multi-architecture.md) (multi-arch)

> No toca superficie congelada (`syscalls.def`): todo el audio vive en **userspace**.
> Define el subsistema de audio de WinX (estado/política + puente PipeWire).

---

## Contexto

El audio era la única área del **Apéndice A** sin subsistema activo (solo copias archivadas):
no existía `apps/winx-audiod/`, `winmm.dll`/`dsound.dll` no estaban en la lista de DLLs, y PipeWire
estaba en el rootfs **sin wiring** a WinX-NT. El builtin `Audiosrv` de `subsystems/services`
registraba literalmente *"PipeWire bridge not yet wired"*. Hacía falta decidir **dónde** vive la
política de audio (volumen/mute/dispositivo por defecto/sesiones) y **cómo** se conecta al backend.

Windows separa: el **MMDevice enumerator** + `IAudioEndpointVolume` (estado de endpoints), el
**AudioSrv** (servicio), y las APIs cliente (WASAPI/WinMM/DirectSound). WinX necesita el equivalente,
pero apoyado en **PipeWire** como backend real en Linux.

Estado actual (desde 2026-06-19): existe la crate **`subsystems/winx-audio`** (Rust, sin deps) con el
modelo de mixer/endpoints (Render/Capture, volumen *clamped* `[0,1]`, mute/toggle, default por
dirección, `effective_volume`), análoga a MMDevice + `IAudioEndpointVolume`, con 7 `cargo test`. Esta
ADR fija la arquitectura completa.

## Decisión

El subsistema de audio de WinX se estructura en **tres capas userspace**, sin código en el kernel:

### 1. `winx-audio` — núcleo de estado y política (Tier 1)
- Crate Rust (`subsystems/winx-audio`, MIT, sin dependencias de audio) que **posee el estado y la
  política**: registro de **endpoints** (Render/Capture), volumen por endpoint (escalar `[0.0,1.0]`,
  *clamped*), mute, **default por dirección** (con reasignación al quitar el default), y
  `effective_volume` (0 si muteado). Es el análogo de **MMDevice + `IAudioEndpointVolume`**.
- **No habla con el hardware**: por eso es 100 % testeable en host (`cargo test`). Es la *fuente de
  verdad* de la política; el backend solo la *aplica*.
- Evolución prevista: volúmenes **por sesión/aplicación** (análogo de `AudioSessionManager`).

### 2. Audiosrv — servicio (Tier 1) + puente PipeWire
- El builtin **`Audiosrv`** de `subsystems/services` (gestionado por el SCM, depende de `EventLog`)
  es el **servicio** que: (a) mantiene una instancia de `winx-audio::Mixer`, (b) enumera nodos de
  **PipeWire** y los mapea a endpoints, (c) **aplica** los cambios de política al grafo PipeWire
  (volumen/mute/ruta) y (d) expone el control por **IPC** (JSON-RPC sobre el socket de WinX).
- El backend es **PipeWire** (no PulseAudio nativo, no ALSA directo): PipeWire ya está en el rootfs y
  da compatibilidad Pulse/JACK. El puente es la **única** pieza con dependencia de audio.

### 3. APIs cliente Win32 (Tier 2, posterior)
- `winmm.dll`/`dsound.dll` (y, más adelante, un shim WASAPI) se implementan **sobre el IPC de
  Audiosrv**, no contra PipeWire directamente. Así toda la política pasa por `winx-audio`.

### 4. Reglas transversales
- **Solo local, cero red**: el audio no hace telemetría. El enrutado a satélites de voz del mesh es
  competencia de [ADR-0085](ADR-0085-jarwinx-mesh-satellite-audio-routing.md), que consume este
  subsistema, no al revés.
- Las tools `audio.*` del catálogo AKI ([ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md))
  se sirven a través de Audiosrv (no acceden a PipeWire por su cuenta).
- Multi-arch ([ADR-0002](ADR-0002-multi-architecture.md)): `winx-audio` no depende de arquitectura.

## Alternativas consideradas

### Alternativa A — Audio in-kernel / driver propio
- Pros: latencia teórica mínima.
- Contras: enorme superficie en Ring 0; reinventar drivers que ALSA/PipeWire ya dan; contradice la
  política WinX de mínimo kernel.
- Descartada porque: la latencia de PipeWire es suficiente y el coste/riesgo en kernel es inasumible.

### Alternativa B — Clientes Win32 directamente sobre PipeWire (sin capa de política)
- Pros: menos indirección.
- Contras: no hay fuente única de política (volumen/mute/default/sesiones), difícil de testear,
  duplica lógica en cada DLL cliente.
- Descartada porque: se pierde el equivalente a MMDevice/EndpointVolume y la testabilidad.

### Alternativa C — Backend PulseAudio o ALSA directo
- Pros: APIs muy conocidas.
- Contras: PipeWire ya está en el rootfs y subsume Pulse/JACK con mejor modelo de grafo y
  aislamiento; mantener dos backends es coste extra.
- Descartada porque: PipeWire es el estándar del rootfs WinX.

## Consecuencias

### Positivas
- Política de audio **única, testeable y desacoplada** del backend (`winx-audio` puro).
- El kernel no toca audio; toda la complejidad de HW queda en un único puente PipeWire.
- Camino claro para WinMM/DirectSound/WASAPI y para el enrutado del mesh (ADR-0085).

### Negativas / riesgos
- El puente PipeWire (enumeración de nodos, `set_param` de volumen, manejo de hot-plug) está **por
  implementar** y requiere PipeWire en ejecución para validar E2E.
- Latencia/*glitching* dependerá de la configuración de PipeWire (quantum/rate); a vigilar.

### Acciones derivadas
- [ ] Puente PipeWire en Audiosrv: enumerar nodos → endpoints, aplicar volumen/mute/ruta.
- [ ] IPC JSON-RPC de Audiosrv (set/get volumen, mute, default, enumerar) + tools `audio.*` (AKI).
- [ ] Volúmenes por sesión/aplicación en `winx-audio`.
- [ ] `winmm.dll`/`dsound.dll` (Tier 2) sobre el IPC de Audiosrv.

## Verificación

- `cargo test` de `winx-audio` (estado/política) **debe** pasar (hoy 7 tests).
- Cuando exista el puente: prueba E2E con PipeWire (set volumen → refleja en `wpctl`/grafo).
- Auditoría: ningún símbolo de audio en el kernel; clientes Win32 no enlazan PipeWire directamente.

## Referencias

- ADRs relacionados: [ADR-0086](ADR-0086-winx-nt-executive-architecture.md), [ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md), [ADR-0085](ADR-0085-jarwinx-mesh-satellite-audio-routing.md), [ADR-0002](ADR-0002-multi-architecture.md)
- Código: `subsystems/winx-audio/`, `subsystems/services/src/builtin/audiosrv.rs`
