# WinX Settings — Guía de uso

> **Tier**: 2 (desktop esencial)
> **Binario**: `winxos-settings`
> **Implementación**: React 18 + MUI v6 + TypeScript (strict) sobre `winx-jr` + WebView WPE (ADR-0032)
> **ADR**: [ADR-0028](../../decisions/ADR-0028-tier2-ui-toolkit-react-mui.md)

---

## 1. Abrir WinX Settings

- **Menú Inicio** → WinX Settings (ícono ⚙️).
- **Panel de notificaciones** → Ajustes rápidos → "Todos los ajustes".
- **Atajo**: `Win+I`.
- **Desde terminal**: `winxos-settings`.
- **Sección específica**: `winxos-settings --section privacy`.

---

## 2. Mapa de secciones

WinX Settings expone **19 secciones**, una por módulo React en `src/sections/`:

```
⚙️ WinX Settings
├── 🎨 Apariencia          (Appearance)      Temas .msstyles, colores, efectos
├── 🖌️ Personalización     (Personalization) Fondo, cursor, sonidos de eventos
├── 🖥️ Pantalla            (Display)         Resolución, escala/DPI, multi-monitor, HDR
├── 🔊 Sonido              (Sound)           Salida/entrada, volumen, dispositivos
├── ⌨️ Teclado y ratón     (Input)           Distribución, repetición, punteros
├── 🌐 Red                 (Network)         Interfaces, Wi-Fi, VPN, proxy
├── 📶 Bluetooth           (Bluetooth)       Emparejado y gestión de dispositivos
├── 🕑 Fecha y hora        (DateTime)        Zona horaria, hora 24h, sincronización
├── 🌍 Idioma y región     (Language)        Idioma/locale, formatos regionales
├── ♿ Accesibilidad       (Accessibility)   Lector de pantalla, contraste, tamaño de texto
├── ⚙️ Sistema             (System)          Info HW, rendimiento, memoria
├── 🔄 Actualizaciones     (Update)          winxos-update, canal, historial
├── 📦 Aplicaciones        (Apps)            Apps instaladas, predeterminadas, autostart
├── 🤖 IA y MCP            (AI)              JarWinX Shell, modelos winx-models, agentes MCP
├── 🧠 JarWinX             (JarWinX)         Personalidad, presencia, autoaprendizaje (opt-in)
├── 🔐 Permisos            (Permissions)     Permisos por app/tool (cámara, mic, AKI)
├── 🔒 Privacidad          (Privacy)         Actividad, telemetría (siempre OFF)
└── 👥 Usuarios            (Accounts)        Cuentas locales, grupos
    └── ℹ️ Acerca de       (About)           Versión del SO, licencias, créditos
```

---

## 3. Apariencia

### Temas

WinX incluye temas de fábrica:

| Tema | Descripción |
| --- | --- |
| **WinX Dark** (por defecto) | Oscuro profundo, acento azul |
| **WinX Light** | Claro, acento azul |
| **WinX Graphite** | Gris neutro, acento gris |

Los temas se gestionan con `winx-uxtheme`. Se pueden instalar temas adicionales via el WinX Store.

### Fuentes del sistema

- Fuente UI: **Segoe UI Variable** (incluida) o cualquier fuente instalada en `/usr/share/fonts`.
- Fuente terminal: **Cascadia Code NF** (incluida).

### Efectos

- Transparencia del compositor: ajustar opacidad de ventanas y taskbar.
- Animaciones: velocidad (rápido/normal/lento) o desactivar.

---

## 4. IA y MCP

### Configurar JarWinX Shell

- Modelo `winx-models` activo: selector entre los modelos horneados (Qwen2.5 0.5B / 1.5B) o
  el default RAM-consciente.
- Temperatura: slider 0.0–1.0.
- Idioma de respuesta: es / en / auto.

### JarWinX ▸ Autoaprendizaje (opt-in)

Toggle **Autoaprendizaje supervisado** (default **OFF**). Con ON, JarWinX Shell redacta
borradores de categorías AIML en reposo (LLM local + RAG); **nada se aplica sin aprobación
humana** — los pendientes se revisan en `LearningReview` (Intelligence) y se cuentan en el
badge de la topbar. Gate persistido en `/var/lib/winx/jarwinx.json` `{selfLearning}`.

### AKI — Permisos por agente

Tabla editable de permisos `agente × herramienta`:

```
┌──────────────────┬──────────────────┬───────────────────┐
│ Herramienta      │ jarwinx-shell      │ external-agent    │
├──────────────────┼──────────────────┼───────────────────┤
│ fs.read          │ allow            │ prompt            │
│ fs.write         │ prompt           │ deny              │
│ process.list     │ allow            │ allow             │
│ process.kill     │ prompt-elevated  │ deny              │
│ net.query        │ allow            │ deny              │
└──────────────────┴──────────────────┴───────────────────┘
```

### Registro de auditoría AKI

Historial de todas las acciones IA ejecutadas: herramienta, parámetros, resultado, timestamp. No borrable desde la UI (append-only por diseño).

---

## 5. Privacidad

Todas las opciones de privacidad son locales. No hay ninguna opción para "enviar datos a WinX" porque no existe esa funcionalidad.

### Permisos de apps

Cada app `.wxapp` o Win32 puede tener permisos individuales para:
- **Micrófono** / **Cámara**: allow / deny / prompt.
- **Ubicación**: no disponible en v1.0 (sistema de archivos local solamente).
- **Contactos**: acceso al directorio de usuarios del sistema.

### Historial de actividad

Búsqueda, archivos recientes, documentos abiertos — solo local, borrable en cualquier momento.

---

## 6. Tweak Center

> ⚠️ Sección avanzada. Cambios incorrectos pueden afectar la estabilidad del sistema.

Permite modificar parámetros que no tienen UI convencional:

- **Scheduler**: perfiles CFS (latency / balanced / throughput).
- **Huge Pages**: THP always / madvise / never.
- **Wine flags**: DX override, DXVK enable, virtual desktop.
- **AKI debug**: nivel de log (info / debug / trace).

Los cambios de Tweak Center se guardan en `/etc/winx/tweaks.conf` y se aplican en el siguiente arranque (o inmediatamente si el parámetro lo permite via sysctl/procfs).

---

## 7. Fecha y hora

Sección **Fecha y hora** (`DateTime`) para configurar el reloj del sistema:

- **Zona horaria**: selección manual o automática por región.
- **Formato de hora**: 24 horas o 12 horas (AM/PM).
- **Idioma / locale**: se coordina con la sección **Idioma y región** (`Language`) para los
  formatos regionales de fecha, número y moneda.
- **Sincronización**: hora de red (NTP) on/off.
