# WinXOS — Análisis de Incorporación de Apps Adicionales

**Fecha:** 2026-06-25  
**Fuentes:** docs/WinXOS-Manual_es.md · WinXOS-Catálogo-Aplicaciones.md · winxos-store.md  
**Alcance:** Qué apps nuevas son viables, cómo encajan, prioridad de implementación

---

## Estado actual del sistema (base real)

### Tier 2 — Escritorio (incluidas en ISO base)

- WinX Launcher, JarWinX Files, winx-terminal, WinX Settings, WinX Task Manager
- Applets básicos: Notepad, Calculadora, Paint, Editor del Registro, WordPad, charmap
- WinX Firewall GUI (en desarrollo activo)

### Tier 3 — Servicios IA y Red (parciales o manifest-only)

- JarWinX Shell (PARCIAL — en integración con ALIA ADR-0042)
- JarWinX Meet (REAL — sin transcripción automática aún)
- JarWinX Flow (MANIFEST-ONLY)
- JarWinX Server (MANIFEST-ONLY)
- winx-speech SAPI shim (PARCIAL)

### Tier 4 — Store (disponibles como .wxpkg)

Firefox ESR, LibreOffice, GIMP, KeePassXC, VSCodium, VLC, Syncthing, Inkscape, Audacity, Thunderbird

---

## APPS NATIVAS WXAPP FALTANTES — ALTA PRIORIDAD

### `winx-notes` ⭐⭐⭐

Estado: Propuesta. Bloc de notas actual es básico (herencia ReactOS).  
Qué añade: Pestañas múltiples, Markdown live preview, búsqueda full-text (Tantivy), guardado automático.  
Integración ALIA: Tool MCP `notes.summarize` para resumir documentos con JarWinX.  
Esfuerzo: Medio (2–3 semanas). Veredicto: ✅ v1.1

### `winx-clipboard-manager` ⭐⭐⭐

Estado: Propuesta. Historial persistente de portapapeles, búsqueda, fijado.  
Integración ALIA: JarWinX puede pegar el último contenido relevante automáticamente.  
Esfuerzo: Bajo (1 semana). Veredicto: ✅ v1.1

### `winx-quick-launcher` ⭐⭐⭐

Estado: Propuesta. Alt+Space — búsqueda tipo Spotlight/KRunner.  
Integración ALIA: Query directa a JarWinX desde la barra sin abrir ventana completa.  
Esfuerzo: Medio (2 semanas). Veredicto: ✅ v1.1

### `winx-system-monitor` ⭐⭐⭐

Estado: Parcial (Task Manager sin métricas IA).  
Qué añade: CPU/RAM/GPU + MÉTRICAS OLLAMA (tokens/s, VRAM usada, modelos cargados).  
Integración ALIA: Muestra latencia salamandra-7b en tiempo real (crítico ADR-0042).  
Esfuerzo: Medio (2–3 semanas). Veredicto: ✅ v1.1 — PRIORIDAD 1

### `winx-screenshot` ⭐⭐

Estado: Herramienta básica sin OCR ni anotaciones.  
Integración ALIA: `display.screenshot` ya es tool AKI. Extender con OCR via AKI.  
Esfuerzo: Bajo-medio (1–2 semanas). Veredicto: ✅ v1.1

### `winx-calendar` ⭐⭐

Estado: Solo applet de panel.  
Integración ALIA: Integración con JarWinX Flow para recordatorios automáticos.  
Esfuerzo: Medio (2 semanas). Veredicto: 🟡 v1.x

### `winx-color-picker` ⭐

Estado: No existe. Pipette de color + historial + conversiones HEX/RGB/HSL.  
Esfuerzo: Bajo (3–5 días). Veredicto: 🟡 v1.x (útil para diseñadores)

---

## SERVICIOS TIER 3 — COMPLETAR MANIFEST-ONLY

### `jarwinx-flow` ⭐⭐⭐

Estado: MANIFEST-ONLY. Motor de automatización no-code (ADR-0036).  
Nodos v1: AI (llama ALIA), MCP Tool, FileSystem, HTTP (whitelist), Schedule, If/Switch, Code (JS).  
Integración ALIA: Nodo AI conectado directamente a ALIAProviderAdapter.generate().  
Esfuerzo: Alto (4–6 semanas MVP). Veredicto: 🟡 v1.x

### `jarwinx-meet` + transcripción ⭐⭐

Estado: REAL pero sin transcripción automática.  
Integración ALIA: Whisper (ya integrado) → resumen con salamandra-7b al finalizar. Candidato meetily (Rust, MIT).  
Esfuerzo: Bajo-medio (1–2 semanas). Veredicto: ✅ v1.1 — bajo esfuerzo, alto impacto

### `jarwinx-shell` multi-modo ⭐⭐⭐

Estado: PARCIAL — solo modo conversacional.  
Modos: Architect (planificación), Coder (ejecución+tests), Debugger (análisis errores), Reviewer.  
Integración ALIA: Cada modo usa system prompt diferente con ALIAProviderAdapter.generate().  
Esfuerzo: Medio (2–3 semanas). Veredicto: ✅ v1.1 — infraestructura ya existe

### `jarwinx-server` (escritorio web remoto) ⭐⭐

Estado: MANIFEST-ONLY. Wayland → WebRTC, sin cliente instalado.  
Esfuerzo: Alto (4–6 semanas). Veredicto: 🟢 v2.0

---

## VOZ — MOTOR TTS NATIVO PROPIO (RUST)

### `winx-tts` — Motor TTS neural en Rust ⭐⭐⭐

Estado: Hoy `winx-speech` (Tier 3) hace TTS dependiendo del **binario Piper** upstream.  
Propuesta: desarrollar un **motor TTS neural propio en Rust** (`winx-tts`, integrado en `winx-speech`) para tener **soberanía total** sobre la pila de voz — voces, idiomas, latencia y formato — sin depender de un binario opaco. Licencia MIT.

**Fuentes de referencia** (NO se empaquetan; guían nuestro código — ver [06_Fuentes_OSS §4.2](06_Fuentes_OSS.md)):

- **Piper** (MIT) — runtime ligero y formato de modelo VITS/ONNX, fonemización.
- **Coqui TTS — fork [`jnavarroc/TTS`](https://github.com/jnavarroc/TTS)** (MPL 2.0) — arquitecturas VITS/Glow-TTS/Tacotron2, vocoders, voice cloning y pipeline de entrenamiento/fine-tuning.

Diseño: inferencia local con **ONNX Runtime (`ort`) / `tract` / `candle`**; fonemizador propio o vía eSpeak-ng; salida por **PipeWire**; modelos de voz como `.wxpkg` opcionales. Multi-arch x86-64 + aarch64. 100% local, cero red.  
Integración ALIA: tool AKI `speech.tts` (ya existe) → respuestas habladas de JarWinX/ALIA y narración en JarWinX Meet.  
Esfuerzo: Alto (4–6 semanas MVP). Veredicto: 🟡 v1.x — empezar envolviendo Piper en `winx-speech` y migrar incrementalmente al motor propio.

Tareas:

- [ ] Inferencia VITS en Rust (cargar modelo ONNX compatible Piper) vía `ort`/`tract`/`candle`.
- [ ] Fonemización (es_ES/en_US) propia o adaptador eSpeak-ng.
- [ ] Tool AKI `speech.tts` servida por el motor propio (sustituye el wrapper de Piper).
- [ ] Salida de audio por PipeWire + control de velocidad/tono/voz.
- [ ] Empaquetado de voces como `.wxpkg`; pipeline de fine-tuning (ref. Coqui/`jnavarroc/TTS`).
- [ ] Tests de calidad (MOS) y latencia; paridad multi-arch.

---

## APPS IA ADICIONALES — TIER 4 STORE

### `anything-llm` ✅

RAG no-code local. Crea bases de conocimiento (PDFs, docs) y consulta con IA.  
Se conecta a Ollama (ya instalado) → puede usar salamandra-7b.  
Esfuerzo packaging: Bajo. Veredicto: ✅ v1.x — killer feature para usuarios de conocimiento

### `cognee` 🟡

Memoria persistente estructurada para agentes IA. Complementa JarWinX con memoria a largo plazo.  
Tool MCP `memory.recall` para JarWinX Shell.  
Veredicto: 🟡 v1.x — requiere validación exhaustiva de privacidad

### `open-webui` 🟡

Frontend web para Ollama. Tipo ChatGPT pero 100% local.  
Duplica parcialmente JarWinX Shell. Más adecuado para power users.  
Veredicto: 🟡 v1.x — alternativa en Store para usuarios que prefieren interfaz browser

### `screenpipe` 🔴

Grabación y análisis continuo de pantalla con IA.  
Sensible para el pilar de privacidad de WinXOS. Requiere consent UI exhaustiva.  
Veredicto: 🔴 v2.0 (solo con capa de consentimiento robusta)

---

## UTILIDADES DEL SISTEMA FALTANTES

### `winx-disk-manager` ⭐⭐⭐

GUI para GParted/fdisk. Gestión Btrfs, particiones, estados A/B.  
Esfuerzo: Medio (2–3 semanas). Veredicto: ✅ v1.1 — Btrfs A/B ya en producción sin GUI

### `winx-backup` ⭐⭐

Política de backups Btrfs incremental. GUI de restauración punto a punto.  
Esfuerzo: Medio (2 semanas). Veredicto: 🟡 v1.x

### `winx-package-gui` ⭐⭐⭐

Frontend gráfico completo para winxos-pkg. El daemon ya existe.  
Sin esto el Store es invisible para usuarios no técnicos.  
Esfuerzo: Medio (2 semanas). Veredicto: ✅ v1.1

### `winx-startup-manager` ⭐⭐

Control gráfico de apps en arranque. Tipo msconfig → Inicio.  
Esfuerzo: Bajo (1 semana). Veredicto: 🟡 v1.x

---

## APPS DE INNOVACIÓN DIFERENCIAL — ÚNICAS DE WINXOS

### `WinX AI Dev` ⭐⭐⭐ → se realiza como **WinX Crea** (`org.winxos.crea`)

> **Actualización 2026-06-25**: el motor ya existe. [`apps/winx-crea/`](../apps/winx-crea/) (editor Monaco web maduro — 13 fases, MIT, solo Open VSX) es una app nativa con **identidad propia "WinX Crea"** (`org.winxos.crea`, patrón P2 [NATIVIZACION §3.2](NATIVIZACION.md)); cubre el rol de editor/IDE nativo (slot `winx-code` retirado). Nativización = doble manifest (`manifest.toml` + `wxapp.toml`) + bridge AKI (reemplaza `nubo:`) + capa JarWinX Shell (Coder/Debugger, ADR-0075) + LSP/runners/terminal de WebSocket remoto a localhost. Esto **sube el veredicto** de 🟢 v2.0 a 🟡 v1.x (el editor está hecho; falta la integración).

IDE ligero con JarWinX Shell multi-modo integrado. Terminal + editor + agente IA en una sola ventana.  
El agente puede leer logs del sistema, ver procesos, ejecutar tests con process.spawn.  
Ningún IDE tiene acceso nativo al AKI del SO.  
Esfuerzo: Alto (4–6 semanas). Veredicto: 🟢 v2.0

### `WinX AI Dashboard` ⭐⭐⭐

Panel central de modelos IA activos. Latencia p50/p95 salamandra-7b en tiempo real.  
Esencial para ADR-0042.  
Veredicto: ✅ Integrar en winx-system-monitor (sección Ollama dedicada)

### `WinX Wine Manager` ⭐⭐

GUI para prefijos Wine/DXVK/VKD3D. Instalar apps Windows, configurar DLLs.  
Clave para la propuesta de valor "compatibilidad Windows".  
Esfuerzo: Medio (2–3 semanas). Veredicto: 🟡 v1.x

### `WinX Security Audit` ⭐⭐

Auditorías locales: permisos, servicios, nftables, log AKI, integridad paquetes.  
ALIA explica cada hallazgo en lenguaje natural.  
Esfuerzo: Medio (2–3 semanas). Veredicto: 🟡 v1.x

### `WinX Registry Assistant` ⭐⭐

regedit.exe con JarWinX integrado. Explica claves NT, advierte de cambios peligrosos.  
El regedit base ya existe — solo falta el panel lateral JarWinX.  
Esfuerzo: Medio (2 semanas). Veredicto: 🟡 v1.x

---

## PROYECTO HEREDADO — REACTIVACIÓN

### jsos → winx-browser-vm (WebAssembly sandbox)

jsos era un emulador x86 en JS (2013–2016). Con WASM + v86 moderno:  
Sandbox para apps Win32 no confiables en entorno aislado dentro del navegador WinX.  
Veredicto: 🟢 v2.0

### 3D-Printing → Orca Slicer (.wxpkg)

Workflow: Blender 4.x (ya en catálogo) → Orca Slicer → impresora 3D.  
Útil para el perfil maker de WinXOS (carcasas ESP32-S3, hardware propio).  
Orca Slicer: MIT. Esfuerzo packaging: Bajo. Veredicto: 🟡 v1.x

### aiml_alice → Motor AIML

✅ Ya completamente integrado vía engine.ts + jarwinx-aiml-layer.ts + ADR-0042.

---

## TABLA DE PRIORIDADES CONSOLIDADA

| Pri | App / Servicio                          | Tier       | Esfuerzo | Prioridad |
| --- | --------------------------------------- | ---------- | -------- | --------- |
| 1   | winx-system-monitor (+ panel Ollama)    | 2 nativa   | 2–3 sem  | v1.1 ✅    |
| 2   | jarwinx-shell multi-modo                | 3 servicio | 2–3 sem  | v1.1 ✅    |
| 3   | winx-notes                              | 2 nativa   | 2–3 sem  | v1.1 ✅    |
| 4   | winx-package-gui                        | 2 nativa   | 2 sem    | v1.1 ✅    |
| 5   | winx-clipboard-manager                  | 2 nativa   | 1 sem    | v1.1 ✅    |
| 6   | winx-quick-launcher                     | 2 nativa   | 2 sem    | v1.1 ✅    |
| 7   | jarwinx-meet + transcripción            | 3 servicio | 1–2 sem  | v1.1 ✅    |
| 8   | winx-screenshot + OCR                   | 2 nativa   | 1–2 sem  | v1.1 ✅    |
| 9   | winx-disk-manager                       | 2 nativa   | 2–3 sem  | v1.1 ✅    |
| 10  | anything-llm (.wxpkg)                   | 4 store    | 1 sem    | v1.x 🟡   |
| 11  | WinX Wine Manager                       | 2 nativa   | 2–3 sem  | v1.x 🟡   |
| 12  | jarwinx-flow                            | 3 servicio | 4–6 sem  | v1.x 🟡   |
| 13  | WinX AI Dev = **WinX Crea** (winx-crea) | 2 nativa   | 2–3 sem  | v1.x 🟡   |
| 14  | Orca Slicer (.wxpkg)                    | 4 store    | 1 sem    | v1.x 🟡   |
| 15  | open-webui (.wxpkg)                     | 4 store    | 1 sem    | v1.x 🟡   |
| 16  | winx-tts (motor TTS nativo Rust)        | 3 servicio | 4–6 sem  | v1.x 🟡   |

---

## APPS A EXCLUIR / DIFERIR

| App          | Motivo                                             |
| ------------ | -------------------------------------------------- |
| screenpipe   | Riesgo privacidad — diferir a v2.0 con consent UI  |
| PentestGPT   | Herramienta ofensiva — evaluación legal requerida  |
| Zabbix Agent | AGPL 3.0 — conflicto licencia comercial            |
| Nextcloud    | AGPL 3.0 — Syncthing ya cubre el caso de uso       |
| Postman      | Propietario — sustituir por Bruno/Hoppscotch (MIT) |

---

## IMPACTO EN EL STACK ALIA (ADR-0042)

| App                      | Cómo usa ALIA                                                         |
| ------------------------ | --------------------------------------------------------------------- |
| winx-system-monitor      | Métricas salamandra-7b en tiempo real                                 |
| jarwinx-shell multi-modo | System prompt diferente por modo con ALIAProviderAdapter              |
| winx-notes               | Tool MCP `notes.summarize` → alia.generate                            |
| jarwinx-meet             | Resumen reunión via ALIA post-Whisper                                 |
| anything-llm             | Backend Ollama = salamandra-7b via localhost:11434                    |
| WinX AI Dev              | Modo Coder de JarWinX multi-modo                                      |
| WinX Security Audit      | Explicaciones en lenguaje natural via alia.generate                   |
| winx-tts                 | Respuestas habladas de ALIA/JarWinX via `speech.tts` (voz 100% local) |

---

*Basado en análisis de: docs/WinXOS-Manual_es.md · WinXOS-Catálogo-Aplicaciones.md · winxos-store.md*  
*Fecha: 2026-06-25*
