# JarWinX Meet — Guía de uso

> **Tier**: 3 (servicio opcional)
> **Servicio**: `jarwinx-meetd` (daemon) + `jarwinx-meet` (GUI (React+MUI sobre winx-jr))
> **Protocolo**: WebRTC P2P con señalización via JarWinX Mesh (mDNS, sin servidor central)
> **ADRs**: [ADR-0034](../../decisions/ADR-0034-jarwinx-meet.md) · [ADR-0038](../../decisions/ADR-0038-jarwinx-mesh-p2p-mdns.md)

---

## 1. ¿Qué es JarWinX Meet?

JarWinX Meet es la aplicación de videoconferencia y colaboración de WinX. Sus principios:

- **Sin servidor central**: las llamadas son P2P directas via WebRTC. JarWinX Mesh (mDNS) descubre participantes en la LAN; STUN estándar para NAT traversal WAN.
- **IA local integrada**: transcripción en tiempo real (whisper.cpp), resumen de reunión, sugerencias contextuales durante la llamada.
- **Privacidad**: cero telemetría, cero grabación en servidor.

---

## 2. Requisitos

- WinX Tier 3 activo.
- `jarwinx-meetd` en ejecución: `svc status jarwinx-meet`.
- Micrófono y cámara (opcional, solo audio soportado si no hay cámara).
- Para funciones IA: JarWinX Shell activo + un modelo de winx-models cargado (runtime llama.cpp, API compatible Ollama en :11434).

---

## 3. Iniciar una reunión

### Reunión instantánea (LAN)

1. Abrir JarWinX Meet desde el menú Inicio.
2. Clic en **"Nueva reunión"**.
3. Se genera un código de sala (ej. `winx://meet/abc123`).
4. Compartir el código o el enlace `winx://meet/abc123` con los participantes.
5. Los participantes en la misma LAN se conectan automáticamente via mDNS.

### Reunión programada

1. **Nueva reunión** → **Programar...**.
2. Definir título, fecha/hora, participantes (contactos del sistema).
3. La reunión aparece en el calendario del sistema y genera un recordatorio.

---

## 4. Unirse a una reunión

**Opción A** — Código:
```
JarWinX Meet → "Unirse" → Introducir código: abc123
```

**Opción B** — Enlace directo (desde winx-terminal o cualquier app):
```
jarwinx-meet join winx://meet/abc123
```

**Opción C** — Invitación en JarWinX Files / email:
Click en enlace `winx://meet/...` abre JarWinX Meet automáticamente.

---

## 5. Controles durante la llamada

| Control | Atajo |
| --- | --- |
| Silenciar/activar micrófono | `Ctrl+D` |
| Activar/desactivar cámara | `Ctrl+E` |
| Compartir pantalla | `Ctrl+Shift+S` |
| Abrir chat de texto | `Ctrl+H` |
| Panel IA (transcripción) | `Ctrl+Shift+A` |
| Colgar | `Ctrl+W` |
| Pantalla completa | `F11` |

---

## 6. Funciones IA integradas

### 6.1 Transcripción en tiempo real

El panel IA (`Ctrl+Shift+A`) muestra la transcripción de la reunión en tiempo real usando **whisper.cpp** local:

```
┌─ Transcripción ─────────────────────────────────────┐
│ [10:32] Ana:   "Los requisitos de la fase 2 son..."  │
│ [10:33] Carlos: "Deberíamos revisar el ADR-0014..."  │
│ [10:35] [tú]:  "Estoy de acuerdo con ese enfoque"   │
└─────────────────────────────────────────────────────┘
```

### 6.2 Resumen automático

Al finalizar la reunión, JarWinX Meet genera un resumen estructurado con:
- Temas tratados.
- Decisiones tomadas.
- Acciones pendientes con responsable y fecha (si se mencionaron).

El resumen se guarda en `~/Documents/Reuniones/YYYY-MM-DD_titulo.md`.

### 6.3 Documentos como contexto (RAG)

Antes o durante la reunión, arrastra documentos al panel IA para que el asistente los tenga como contexto:

```
Panel IA → "Añadir contexto" → Seleccionar archivo
```

El asistente puede responder preguntas sobre los documentos durante la llamada.

---

## 7. Configuración

`⚙️` en JarWinX Meet o WinX Settings → Servicios → JarWinX Meet:

```toml
# ~/.config/jarwinx-meet/config.toml

[audio]
device_in  = "default"    # Micrófono (ver 'aplay -l' para opciones)
device_out = "default"    # Altavoces
noise_suppression = true

[video]
device    = "/dev/video0"
resolution = "1280x720"
fps       = 30

[ai]
transcription = true
model         = "whisper.cpp/base.en"   # base | small | medium
summary       = true
language      = "es"                     # Idioma de transcripción

[network]
stun_server = "stun.l.google.com:19302"  # STUN público para NAT WAN
mesh_mdns   = true                        # Descubrimiento LAN via mDNS
port        = 7812                        # Puerto WebRTC (UDP)
```

---

## 8. Resolución de problemas

| Síntoma | Causa | Solución |
| --- | --- | --- |
| "No se pudo conectar" | Firewall bloqueando puerto 7812 UDP | `winxos-pkg firewall allow udp 7812` |
| Sin audio | Dispositivo incorrecto | Cambiar `device_in` en config |
| Transcripción lenta | Modelo demasiado grande | Cambiar a `whisper.cpp/base.en` |
| mDNS no descubre contactos | Red no soporta multicast | Usar código de sala manual |
