# ADR-0034: JarWinX Meet — reimplementación clean-room de Raven como Tier 3 local

- **Estado**: aceptado
- **Tier afectado**: 3 (servicios)
- **Autores**: @core-team
- **Fecha**: 2026-05-18
- **Supersede**: —
- **Release objetivo**: v1.2
- **Relacionado con**: [ADR-0007](ADR-0007-rebranding-winxos-jarwinx.md)
- **Referencia inspiradora**: [Laxcorp-Research/project-raven](https://github.com/Laxcorp-Research/project-raven) (MIT, Electron)

---

## Contexto

Project-Raven es un asistente de reuniones open-source (MIT) muy útil: captura audio de sistema + micrófono durante una reunión, cancela eco con WebRTC AEC3, transcribe en tiempo real y ofrece asistencia IA con contexto. Sin embargo, en su forma original depende de:

- **Deepgram Nova-3** (STT cloud, requiere API key y envío de audio a terceros).
- **LLMs cloud propietarios de terceros** (LLM cloud, requiere cuenta y envío de prompts).
- **Electron** (runtime pesado, no alineado con `winx-jr`).
- **ScreenCaptureKit (macOS) + WASAPI (Windows)** (no aplica a WinX/Linux 6.12).

Estas dependencias violan los principios de WinX: cero telemetría, cero cloud obligatorio, inferencia 100% local, sin cuentas externas.

## Decisión

Crear **`jarwinx-meet`** como servicio Tier 3 **opcional**, reimplementación clean-room del patrón de Raven, reutilizando integralmente la pila local WinX existente:

| Capacidad | Implementación WinX |
| --- | --- |
| STT en tiempo real | `winx-speech` (whisper.cpp) sobre `/run/winx/speech.sock` |
| LLM asistente | `jarwinx-shell` + Ollama local (Qwen 2.5 7B / Llama 3 8B) |
| Captura sistema + mic | PipeWire `loopback` + `capture` (módulo Rust nativo) |
| Cancelación de eco | PipeWire `module-echo-cancel` backend `webrtc` (mismo AEC3 que Chrome y Raven) |
| UI overlay | `.wxapp` sobre `winx-jr` (Bun fork) + `@winxos/desktop` |
| Overlay stealth | Wayland `wlr-layer-shell` + `wlr-screencopy` exclude region (compositor `winxos-compositor`) |
| RAG documentos locales | Embeddings locales (`bge-small-en-v1.5`) + AKI MCP `fs.search` |
| Persistencia sesiones | SQLite vía `rusqlite` |
| Modos / system prompts | TOML en `~/.config/winx/meet/modes/` |

Componentes del repo `apps/jarwinx-meet/`:

- `jarwinx-meetd` — daemon Rust (captura + AEC + IPC `/run/winx/meet.sock`).
- `jarwinx-meet` UI — `.wxapp` sobre `winx-jr`.
- `jarwinx-meet-mcp` — tools MCP (`meet.transcript_get`, `meet.session_summarize`, `meet.mode_set`) expuestas al AKI.

## Consecuencias

**Positivas**:

- Funcionalidad equivalente a Raven sin **ninguna** llamada de red saliente. Cero API keys.
- Reutiliza 100% de la pila Tier 3 ya existente: añade ~3-5 kLoC de Rust + ~2 kLoC de TS, no nuevas dependencias pesadas.
- Multi-arquitectura desde el día 1 (whisper.cpp + Ollama + PipeWire ya corren en x86_64 y aarch64).
- Demuestra la composabilidad del modelo AKI/MCP de WinX.

**Negativas / a gestionar**:

- Latencia STT local > Deepgram cloud (mitigable con `whisper.cpp` small/medium y aceleración GPU/NPU si disponible).
- Calidad de transcripción depende del modelo whisper elegido y del idioma.
- AEC en PipeWire necesita configuración por defecto del servicio en instalación del paquete.

**Reglas operativas derivadas**:

- No incluido en `WinX Basic` ni `WinX Desktop`. Solo en `WinX Workstation` a partir de v1.2 y como `.wxpkg` opcional en el Store (ver [05_ISO_v1_MVP.md](../05_ISO_v1_MVP.md)).
- Auditoría de privacidad obligatoria por release (`tests/privacy/tcpdump-egress.sh` debe registrar **cero bytes egress** durante una sesión de JarWinX Meet de 30 min).
- Captura de audio requiere consentimiento explícito por sesión con banner persistente en el overlay.
- Modo stealth documentado **explícitamente** como herramienta para notas personales del usuario en su propia llamada. La documentación debe advertir sobre legislación aplicable a grabación de terceros sin consentimiento (GDPR, leyes de wiretapping estatales).
- Transcripciones cifradas en reposo con keyfile derivado del usuario.
- Permisos AKI: scope `meet.*` aislado; sin acceso a `fs.*` ni `process.*` sin prompt explícito.

## Alternativas consideradas

### Alternativa A — Integrar project-raven directamente (fork Electron)
- Pros: código ya funcional; comunidad activa; MIT.
- Contras: Electron como runtime pesado (~100 MB); dependencias cloud hardcodeadas (Deepgram, Anthropic); plataformas no aplicables a WinX (ScreenCaptureKit macOS, WASAPI Windows); telemetría implícita; no usa la pila WinX.
- **Descartada**: incompatible con ADR-0003 (privacidad) y ADR-0035 (winx-jr como runtime). Raven es la inspiración arquitectónica, no la base de código.

### Alternativa B — Usar Jitsi Meet (AGPL) como base
- Pros: muy completo; WebRTC nativo; comunidad grande.
- Contras: AGPL 3.0 (servidor), solución cliente-servidor; no es un asistente local de reuniones; requiere servidor externo; incompatible con modelo offline.
- **Descartada**: no es el mismo tipo de herramienta; el objetivo es un asistente local, no conferencias multi-user.

### Alternativa C — Plugin JarWinX Shell (no daemon separado)
- Pros: sin daemon adicional; reutiliza todo JarWinX Shell.
- Contras: JarWinX Shell es asistente de propósito general; las sesiones de meeting requieren captura continua de audio, AEC y contexto persistente de sesión, que es demasiado estado para un plugin sin daemon de soporte.
- **Descartada**: la captura continua de audio + AEC justifica un daemon dedicado para no bloquear JarWinX Shell en modo general.

## Consecuencias

### Positivas

- Funcionalidad equivalente a Raven sin **ninguna** llamada de red saliente. Cero API keys.
- Reutiliza 100% de la pila Tier 3 ya existente: añade ~3-5 kLoC de Rust + ~2 kLoC de TS, no nuevas dependencias pesadas.
- Multi-arquitectura desde el día 1 (whisper.cpp + Ollama + PipeWire ya corren en x86_64 y aarch64).
- Demuestra la composabilidad del modelo AKI/MCP de WinX.

### Negativas / riesgos

- Latencia STT local > Deepgram cloud (mitigable con `whisper.cpp` small/medium y aceleración GPU/NPU si disponible).
- Calidad de transcripción depende del modelo whisper elegido y del idioma.
- AEC en PipeWire necesita configuración por defecto del servicio en instalación del paquete.
- La documentación debe advertir sobre legislación aplicable a grabación de terceros sin consentimiento (GDPR, leyes de wiretapping).

### Acciones derivadas

- No incluido en `WinX Basic` ni `WinX Desktop`. Solo en `WinX Workstation` a partir de v1.2 y como `.wxpkg` opcional en el Store (ver [05_ISO_v1_MVP.md](../05_ISO_v1_MVP.md)).
- [ ] Implementar `tests/privacy/tcpdump-egress-meet.sh` (cero bytes egress durante sesión de 30 min).
- [ ] Documentar modo stealth y sus implicaciones legales en `apps/jarwinx-meet/README.md`.
- [ ] Cifrar transcripciones en reposo con keyfile derivado del usuario.
- [ ] Scope AKI `meet.*` aislado de `fs.*` y `process.*`.

## Verificación

- `tests/privacy/tcpdump-egress-meet.sh` devuelve cero bytes egress en sesión de 30 min.
- `jarwinx-meetd --version` arranca, conecta a `speech.sock` y responde en `/run/winx/meet.sock`.
- STT round-trip: `echo "hola mundo" | jarwinx-meet transcribe` devuelve transcripción correcta.
- Build x86_64 y aarch64 sin errores.
- Banner de consentimiento aparece al iniciar primera sesión.

## Referencias

- [ADR-0007](ADR-0007-rebranding-winxos-jarwinx.md) — naming `jarwinx-meet` / `jarwinx-meetd`.
- [ADR-0038](ADR-0038-jarwinx-mesh-p2p-mdns.md) — JarWinX Mesh P2P (colaboración entre sesiones JarWinX Meet en LAN).
- [03_Desktop_y_Servicios.md §14](../03_Desktop_y_Servicios.md) — descripción funcional.
- [project-raven](https://github.com/Laxcorp-Research/project-raven) (MIT) — referencia de inspiración arquitectónica.

## Atribución

JarWinX Meet es una **reimplementación inspirada arquitectónicamente** en project-raven (MIT). No se copia código de Raven; se sigue su modelo de pipeline (captura dual → AEC → STT → contexto → LLM) adaptado al stack WinX. Se reconoce la inspiración en `README.md` del componente y en [06_Fuentes_OSS.md §4.5](../06_Fuentes_OSS.md). El renombrado de marca (`winx-copilot` → `jarwinx-meet`) está motivado por [ADR-0007](ADR-0007-rebranding-winxos-jarwinx.md).
