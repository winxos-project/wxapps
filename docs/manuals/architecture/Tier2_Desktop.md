# Tier 2 — Desktop

> **Referencia completa**: [docs/03_Desktop_y_Servicios.md](../../03_Desktop_y_Servicios.md)
> **ADRs**: [ADR-0026](../../decisions/ADR-0026-tier2-compositor-wlroots-greenfield.md) · [ADR-0027](../../decisions/ADR-0027-winx-motion-graphics-language.md) · [ADR-0028](../../decisions/ADR-0028-tier2-ui-toolkit-react-mui.md)
> **Código fuente**: `apps/desktop/`

El Tier 2 es el entorno gráfico esencial de WinX. Wayland-native. **No** asume ningún servicio IA (Tier 3). Con Tier 0+1+2 se tiene un escritorio completo y funcional.

---

## 1. winxos-compositor

| Aspecto | Valor |
| --- | --- |
| Base | **Greenfield C** sobre wlroots 0.20.x + SceneFX 0.5 (consumido como librería, sin fork propio) |
| Protocolo | Wayland nativo + XWayland (apps X11/Win32 legacy) |
| GPU backend | **Vulkan-first** (wlr_vk_renderer), fallback GLES2, DRM/KMS (Linux) |
| Arquitecturas | x86-64 + aarch64 |
| Licencia | MIT (código WinX); wlroots MIT |
| ADR | [ADR-0026](../../decisions/ADR-0026-tier2-compositor-wlroots-greenfield.md) |

Características:
- HiDPI nativo (escalado fraccional 1.0–3.0x).
- Multi-monitor con disposición NT-compatible.
- Composición HDR donde la GPU lo soporta.
- XWayland embedded para apps X11/Win32 legacy.

Flujo de renderizado:
```
App Win32 → gdi32/user32 → csrss.exe
                                │ Wayland protocol
                                ▼
                        winxos-compositor
                                │ DRM/KMS
                                ▼
                           GPU/display
```

---

## 2. winx-uxtheme — Motor de temas

Motor de temas visual. Formato `.msstyles` compatible Windows XP/7/10.

- Skins incluidos en ISO: `WinX-Classic`, `WinX-Modern`, `WinX-Dark`.
- SDK `winx-theme-sdk` (Tier 1) para temas de terceros.
- Editable desde WinX Settings → Apariencia.

---

## 3. Open-Shell (Menú Inicio + Taskbar)

Fork de **Open-Shell** (MIT). WinX añade:
- Integración con `winxos-pkg` (búsqueda + instalación desde el menú).
- Notification area conectada a `EventLog`.
- Hotkey Win+A para invocar JarWinX Shell (configurable).
- Skin sincronizado con el tema UxTheme activo.

---

## 4. WinX Settings

Panel de control unificado. **React 18 + MUI v6 + TypeScript** (strict) sobre `winx-jr` + WebView WPE/WebKit (ADR-0032).

```
WinX Settings
├── Apariencia       Temas, fondo, fuentes, cursor, efectos
├── Pantalla         Resolución, escalado, multi-monitor, HDR
├── Sistema          Info HW, rendimiento, memoria, IRQL viewer
├── Red              NICs, Wi-Fi, VPN, DNS-over-HTTPS (Unbound local)
├── Privacidad       Telemetría (siempre OFF), permisos cámara/mic
├── IA / MCP         Modelos winx-models, agentes AKI, permisos tool MCP
├── Usuarios         Cuentas locales, SIDs, grupos
├── Servicios        SCM browser, start/stop servicios
├── Almacenamiento   Particiones, NT \?\?, S.M.A.R.T., quotas
├── Energía          Perfiles, suspend/hibernate, batería
└── Tweak Center     Opciones de boot, Wine prefix manager
```

Arquitectura modular: cada sección es un plugin `.so` cargado dinámicamente. SDK para plugins de terceros.

> Manual de usuario: [../apps/winx-settings.md](../apps/winx-settings.md)

---

## 5. JarWinX Files

Gestor de archivos. **Greenfield React 18 + MUI v6 + TypeScript sobre winx-jr** (MIT). No es un fork de ninguna aplicación externa (ADR-0025).

- Namespace dual: paths NT (`\??\C:\`) y POSIX (`/home/usuario`).
- Vistas: Iconos, Detalles, Mosaicos, Columnas.
- Búsqueda local con índice Tantivy (Rust).
- Integración con winx-terminal y JarWinX Shell (clic derecho → IA).

> Manual de usuario: [../apps/jarwinx-files.md](../apps/jarwinx-files.md)

---

## 6. winx-terminal

Terminal del sistema. React 18 + MUI v6 + xterm.js v5 sobre `winx-jr` (ADR-0059, retira el fork de `foot`).

- Profiles: cmd.exe, bash, PowerShell Core (si instalado).
- Renderer GPU-accelerated (Wayland nativo, sin X11).
- Panel lateral JarWinX Shell embebido (toggle Ctrl+Shift+A; deshabilitado si Tier 3 no activo).

> Manual de usuario: [../apps/winx-terminal.md](../apps/winx-terminal.md)

---

## 7. WinX Task Manager

Fork de **ReactOS taskmgr**. Pestañas:
- Procesos, Rendimiento, Historial, Detalles, Servicios.
- Pestaña **IA**: modelos winx-models en VRAM, tokens/s, agentes MCP activos (solo con Tier 3).

> Manual de usuario: [../apps/winx-taskmgr.md](../apps/winx-taskmgr.md)

---

## 8. Applets esenciales

| Applet | Base | Función |
| --- | --- | --- |
| `notepad` | ReactOS | Editor de texto |
| `calc` | ReactOS | Calculadora científica |
| `mspaint` | ReactOS | Editor gráfico básico |
| `regedit` | ReactOS | Editor del registro NT |
| `wordpad` | ReactOS | Editor RTF |
| `winx-charmap` | propio | Mapa de caracteres Unicode |
| `winx-snipping` | propio | Captura de pantalla |

> Manual de usuario: [../apps/applets.md](../apps/applets.md)

---

## 9. Estado v1.0

| Componente | Estado | Qué falta |
| --- | --- | --- |
| `winxos-compositor` | 🟡 Arquitectura definida (ADR-0023) | Implementación greenfield C, integración wlroots 0.20.x |
| `winx-uxtheme` | 🟡 Diseño definido | Fork ReactOS uxtheme, 3 skins |
| Open-Shell | ❌ No iniciado | Fork, adaptación WinX-NT, skins |
| WinX Settings | 🟡 Secciones definidas | Implementación React+MUI sobre winx-jr; secciones como módulos React (ADR-0032) |
| JarWinX Files | ❌ No iniciado | Implementación greenfield React+MUI sobre winx-jr (ADR-0034) |
| winx-terminal | 🟡 React+MUI+xterm.js (ADR-0059) | Perfiles, PTY vía AKI, panel JarWinX Shell |
| WinX Task Manager | ❌ No iniciado | Fork ReactOS taskmgr, pestaña IA |
| Applets (notepad…) | ❌ No iniciado | Fork ReactOS, compilación WinX |
