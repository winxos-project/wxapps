# Specs — índice maestro

> **Propósito**: punto único de entrada a las especificaciones técnicas detalladas de cada paquete WinX (`winx-*`) y JarWinX (`jarwinx-*`). Complementa los docs arquitectónicos `01_*`–`11_*` (visión por tier) bajando a nivel de componente individual.
>
> **Relación con la arquitectura**:
> - Los docs `01_Arquitectura_Kernel.md` → `04_Aplicaciones_Addons.md` describen **qué** hay en cada tier y **por qué**.
> - Los archivos de esta carpeta describen **cómo** se construye, empaqueta, versiona, expone interfaces, testea y mantiene cada componente.
> - Cuando una spec contradice un doc arquitectónico, manda el doc arquitectónico hasta que un PR los reconcilie.

---

## 1. Catálogo de specs

### 1.1 Tier 0 — Kernel

| Spec | Estado | Componentes cubiertos |
|---|---|---|
| [tier0-kernel.md](tier0-kernel.md) | borrador v0.1 | `linux-fork`, `winx-nt`, `aki`, `hal` |

### 1.2 Tier 1 — Sistema base

| Spec | Estado | Componentes cubiertos |
|---|---|---|
| [tier1-system-base.md](tier1-system-base.md) | borrador v0.1 | `winxos-init`, `winx-libc`, `ntdll.dll`, `kernel32`/`user32`/`gdi32`/`advapi32`/`ole32`, `csrss.exe`, `lsass.exe`, `services.exe`, `winx-cmd`, `winxos-pkg`, `winxos-update`, `winxos-installer` |

### 1.3 Tier 2 — Desktop

| Spec | Estado | Componentes cubiertos |
|---|---|---|
| [tier2-desktop.md](tier2-desktop.md) | borrador v0.1 (rev. rc12) | `winxos-compositor` (wlroots 0.20.x + SceneFX 0.5), `winxos-settings`, `jarwinx-files` (bin `lumex-files`), `winx-terminal` (ADR-0059), `winx-panel` (topbar/dock/Spotlight; consolida shell-bar/tray/notifications) |
| [tier2-winx-api.md](tier2-winx-api.md) | borrador v0.1 | `winx-api` — cliente HTTP/REST nativo (ADR-0081) |
| [tier2-winx-git.md](tier2-winx-git.md) | borrador v0.1 | `winx-git` — GUI Git sobre libgit2 (ADR-0082) |
| [tier2-winx-vault.md](tier2-winx-vault.md) | borrador v0.1 | `winx-vault` — gestor de contraseñas (ADR-0079) |
| [tier2-winx-taskmgr.md](tier2-winx-taskmgr.md) | aceptado (impl., rc12) | `winx-taskmgr` — administrador de tareas |
| [tier2-winx-trash.md](tier2-winx-trash.md) | aceptado (impl., rc12) | `winx-trash` — papelera |
| [tier2-winx-launcher.md](tier2-winx-launcher.md) | aceptado (impl., rc12) | `winx-launcher` — lanzador/Launchpad |
| [tier2-winx-welcome.md](tier2-winx-welcome.md) | aceptado (impl., rc12) | `winx-welcome` — onboarding |
| [tier2-winx-imageviewer.md](tier2-winx-imageviewer.md) | aceptado (impl., rc12) | `winx-imageviewer` — visor de imágenes |
| [tier2-winx-applets.md](tier2-winx-applets.md) | aceptado (impl., rc12) | `winx-applets` — 13 applets `.wxapp` (ADR-0084) |
| [tier2-winxos-store-gui.md](tier2-winxos-store-gui.md) | aceptado (impl., rc12) | `winxos-store-gui` — GUI de la Store |
| [tier2-xdg-desktop-portal-winx.md](tier2-xdg-desktop-portal-winx.md) | aceptado (impl., rc12) | portal XDG (FileChooser/Screenshot/ScreenCast) |

### 1.4 Tier 3 — Servicios JarWinX

| Spec | Estado | Componentes cubiertos |
|---|---|---|
| [tier3-intelligence.md](tier3-intelligence.md) | **aceptado (impl., rc12)** | `intelligence.wxapp` + `jarwinx-aiml` (cliente agéntico, 442 tests) |
| [tier3-jarwinx-shell.md](tier3-jarwinx-shell.md) | borrador v0.1 | JarWinX Shell (asistente, backend de intelligence) |
| [tier3-winx-speech.md](tier3-winx-speech.md) | borrador v0.1 | STT/TTS local (`winx-speech`/`winx-speechd`) |
| [tier3-jarwinx-meet.md](tier3-jarwinx-meet.md) | aceptado (impl., rc12) | videoconferencia P2P |
| [tier3-jarwinx-server.md](tier3-jarwinx-server.md) | aceptado (impl., rc12) | acceso remoto navegador |
| [tier3-jarwinx-flow.md](tier3-jarwinx-flow.md) | borrador v0.1 | motor no-code (ADR-0027) |
| [tier3-winx-jr.md](tier3-winx-jr.md) | borrador v0.1 (scaffold) | runtime Bun + APIs `.wxapp` |
| [tier3-winx-firewall-gui.md](tier3-winx-firewall-gui.md) | aceptado (impl., rc12) | GUI firewall |
| [tier3-jarwinx-mesh.md](tier3-jarwinx-mesh.md) | aceptado (impl., rc12) | malla P2P intra-LAN + PQC (ADR-0038/0041/0085) |
| [tier3-winx-sync.md](tier3-winx-sync.md) | borrador v0.1 | `winx-sync` — UI de Syncthing (ADR-0083) |
| [tier3-winx-syncd.md](tier3-winx-syncd.md) | borrador v0.1 | `winx-syncd` — sync de config entre hosts (ADR-0070) |
| [tier3-winx-vpn.md](tier3-winx-vpn.md) | borrador v0.1 | `winx-vpn` — GUI WireGuard (ADR-0080) |
| [tier3-winx-voice-bridge.md](tier3-winx-voice-bridge.md) | borrador v0.1 | `winx-voice-bridge` — puente de voz |

### 1.5 Formatos transversales

| Spec | Estado | Ámbito |
|---|---|---|
| [wxpkg-format.md](wxpkg-format.md) | borrador v0.1 (ABI freeze v1) | Formato `.wxpkg` (consumido por Tier 1 `winxos-pkg`, Tier 3 `winx-jr`, Tier 4 devkit, Infra Store) |
| [wxapp-manifest.md](wxapp-manifest.md) | borrador v0.1 | Manifiesto `wxapp.toml` (permisos AKI, trust L1/L2/L3) |
| [winx-runtime.md](winx-runtime.md) | borrador v0.1 (scaffold) | `winx-runtime` — motor multiplataforma de `.wxapp` (ADR-0051–0055) |
| [winx-themes.md](winx-themes.md) | borrador v0.1 | Temas WinX (Glass, motion tokens) |

### 1.6 Tier 4 — Addons y devkit

| Spec | Estado | Componentes cubiertos |
|---|---|---|
| [winx-devkit.md](winx-devkit.md) | borrador v0.1 | metapaquetes `winx-devkit-{apps,userspace,iso,ci}` |
| [tier4-jarwinx-tweaks.md](tier4-jarwinx-tweaks.md) | borrador v0.1 | tweaks/utilities marca JarWinX |
| [tier4-vscodium.md](tier4-vscodium.md) | borrador v0.1 | port WinX de VSCodium |
| [tier4-libreoffice.md](tier4-libreoffice.md) | borrador v0.1 | port WinX |
| [tier4-winx-mail.md](tier4-winx-mail.md) | borrador v0.1 | `winx-mail` — correo addon opt-in (ADR-0068) |
| [tier4-winx-calendar.md](tier4-winx-calendar.md) | borrador v0.1 | `winx-calendar` — calendario addon opt-in (ADR-0068) |

### 1.8 Cobertura de specs (cierre 2026-06-24)

> Las apps que en la auditoría 06-18 figuraban **sin spec** ya tienen spec dedicada (creadas en
> el saneamiento del 24-jun): `jarwinx-mesh`, `winx-mail`, `winx-calendar`, `winx-taskmgr`,
> `winx-trash`, `winx-welcome`, `winx-launcher`, `winx-imageviewer`, `winx-syncd`,
> `winx-voice-bridge`, `winxos-store-gui`, `winx-runtime`, `xdg-desktop-portal-winx`
> (`winx-applets` ya la tenía). El catálogo de arriba refleja el código real de `apps/`.

### 1.7 Infra (no es tier WinX)

| Spec | Estado | Componentes cubiertos |
|---|---|---|
| [infra-store-server.md](infra-store-server.md) | borrador v0.1 | backend `store.winxos.eu` |
| [infra-update-server.md](infra-update-server.md) | borrador v0.1 | backend `update.winxos.eu` |

**Contratos OpenAPI 3.1 congelados v1** (consumidos por clientes Tier 1):

| Contrato | Estado | Cliente |
|---|---|---|
| [openapi/store.v1.yaml](../../openapi/store.v1.yaml) | freeze v1 | `winxos-pkg`, `winxos-store` |
| [openapi/update.v1.yaml](../../openapi/update.v1.yaml) | freeze v1 | `winxos-update` |

---

## 2. Plantilla de spec (canónica)

Toda spec nueva sigue esta estructura para que el catálogo sea homogéneo. Saltarse una sección requiere justificación explícita.

```
# Spec — <nombre-paquete>

> Estado: borrador | propuesto | aceptado | obsoleto
> Tier: 0 | 1 | 2 | 3 | 4 | infra
> Owner: @persona-o-equipo

## 1. Identidad
   - Nombre canónico (kebab, Pascal, snake) según catálogo 10
   - Lenguaje, base/fork, licencia
   - Posición en cadena de boot / dependencias

## 2. Responsabilidades
   - Qué hace y qué NO hace (límites explícitos)

## 3. Interfaces públicas
   - APIs, syscalls, sockets, archivos de configuración, CLI args
   - ABI commitment: estable | inestable | interno
   - Cross-link a OpenAPI/IDL/manifest si aplica

## 4. Dependencias
   - Runtime (`Depends:`)
   - Build (`Build-Depends:`, stage devkit mínimo)
   - Conflictos / replaces

## 5. Configuración
   - Archivos en `/etc/winx/`, env vars, claves de registro

## 6. Privacidad y seguridad
   - Telemetría (debe ser cero — ADR-0003)
   - Red saliente (lista whitelist o "ninguna")
   - Capacidades / permisos / SELinux/AppArmor profile
   - Modelo de amenazas reducido

## 7. Empaquetado y build
   - Formato (`.wxpkg`, módulo kernel, binario in-tree)
   - Hash reproducible (ADR-0007) — sí/no, gate
   - Firma (`release.key` para .wxpkg)
   - Multi-arch: x86_64 + aarch64 obligatorio (PROJECT-GUIDELINES §4)

## 8. Tests
   - Unitarios, integración, smoke, QEMU/VBox

## 9. Métricas de éxito
   - Rendimiento, RAM, latencia, cobertura

## 10. Gaps / roadmap
   - Estado por versión (v0.1 / v0.5 / v1.0)
   - TODOs registrados en PENDIENTES.md

## 11. Referencias
   - Docs arquitectónicos, ADRs, PRs upstream
```

---

## 3. Reglas para nuevas specs

1. **No crear** sin que el componente exista en [../10_Catalogo_Servicios.md](../10_Catalogo_Servicios.md) (canónico). Si falta, primero PR al catálogo (bloqueado para agente automático §8.3).
2. **No duplicar** información de docs arquitectónicos `01_*`–`11_*` — usar links relativos.
3. **Versión de la spec** independiente de la versión del paquete (`spec v0.1` puede describir `paquete v0.5`).
4. **Cambios incompatibles** a una spec marcada `aceptado` requieren ADR.
5. **Idioma**: español (igual que docs arquitectónicos).
6. **Una spec por archivo**: nada de packs de varios componentes salvo agrupaciones funcionales evidentes (p.ej. todas las DLLs Win32 base juntas en `tier1-system-base.md`).

---

**Última actualización**: 2026-06-24 (rev. coherencia rc12)
**Owner**: equipo arquitectura
