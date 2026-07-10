# Branding Map — WinX

Tabla canónica de renombrado para Tier 0/1 y mensajes visibles al usuario.
Usado por [tools/check-branding.py](../tools/check-branding.py) para detectar
identificadores upstream que escapan al rebrand en componentes WinX-originales
(NO se aplica al código upstream sin parchear: ese se gestiona vía parches en
`kernel/linux-fork/patches/`, `subsystems/*/patches/`, etc.).

## Reglas generales

1. **Strings visibles al usuario** (UI, `--help`, `--version`, mensajes de
   error de tools WinX) usan exclusivamente la columna **WinX**.
2. **Identificadores en código** (nombres de struct, símbolos exportados,
   nombres de archivo de cabeceras WinX-originales) usan la forma WinX.
3. **NO se renombra** código upstream pristine: las APIs upstream conservan
   su nombre (`linux/sched.h`, `wine/winuser.h`, etc.). El check-branding
   ignora paths bajo `repos/`, `subsystems/*/upstream/`, `kernel/linux-fork/.upstream/`.
4. Excepciones documentadas en `docs/decisions/` (ADR).

## Tabla canónica

| # | Upstream / genérico                | WinX                          | Aplica a (scope)                              |
|---|------------------------------------|-------------------------------|-----------------------------------------------|
| 1 | `Linux`                            | `WinX-Linux`                  | UI, `uname`, banners, docs WinX               |
| 2 | `linux-6.18.1`                       | `winx-linux-6.18.1`             | `UTS_RELEASE`, paquetes, `vmlinuz-*`          |
| 3 | `GNU/Linux`                        | `WinX`                        | Strings de release / `/etc/os-release`        |
| 4 | `Tux`                              | `JarWinX`                       | Logos, mascotas, ASCII art                    |
| 5 | `systemd`                          | `winxos-init` (PID 1 propio)    | Tier 1 init; no se rebrandea systemd upstream |
| 6 | `Wine`                             | `winx-win32` (subsistema)     | Mensajes Tier 1 win32 (no source Wine)        |
| 7 | `ReactOS`                          | `WinX-NT`                     | Mensajes subsistema NT                        |
| 8 | `glibc` / `musl`                   | `winx-libc`                   | `ldconfig --version` clon, banners            |
| 9 | `Bun`                              | `WinX-JR`                     | Runtime JS Tier 3                             |
|10 | `winx-models` (llama.cpp)          | `JarWinX Engine`                 | UI inferencia local (runtime con API compat Ollama :11434) |
|11 | `llama.cpp` / `whisper.cpp`        | `JarWinX Inference` / `JarWinX Speech` | UI Tier 3                                |
|12 | `Hyprland` / `KWin` / `wlroots`    | `winxos-compositor`             | Tier 2 desktop                                |
|13 | `KDE Plasma`                       | `WinX Shell`                  | Tier 2 (componentes referencia)               |
|14 | `Qt`                               | `Qt` (sin rebrand: framework) | Conservar atribución                          |
|15 | `mkosi`                            | `mkosi` (sin rebrand: tool)   | Build-time, no visible al usuario             |
|16 | `firefox` / `librewolf`            | `WinX Browser` (TBD)          | Tier 4                                        |
|17 | `Tor`                              | `Tor` (sin rebrand: red)      | Conservar atribución                          |
|18 | `Pipewire`                         | `winx-audio`                  | Tier 2 servicio                               |
|19 | `NetworkManager`                   | `winx-net`                    | Tier 2 servicio                               |
|20 | `MIT-licensed`, `GPL-licensed`     | `Open Source`                 | Banners; NO sustituir en `LICENSE`/legal      |

## Frases visibles que SIEMPRE deben aparecer como WinX

- `WinX 1.0` (release name)
- `WinX-Linux <version>-<arch>` (`uname -r` esperado)
- `WinX Privacy: telemetry OFF` (banner boot por defecto)
- `JarWinX Assistant` (asistente IA)
- `WinX Store` (Tier 1 client del backend)

## Frases prohibidas en componentes WinX-originales

- `Microsoft Windows`, `Windows 10`, `Windows 11` (sin contexto técnico) — usar `Win32 API` o `Windows compatible app` cuando aplique.
- `Linux distribution` / `distro` — usar `WinX OS` o `WinX`.
- `Ubuntu`, `Fedora`, `Arch`, `Debian` — referenciar solo en docs comparativos
  o ADRs, nunca en UI WinX.
- Cualquier marca registrada de terceros sin disclaimer "compatible with" /
  "interoperable with".

## Excepciones explícitas

Los siguientes paths quedan **fuera de scope** para `check-branding.py`:

```
repos/**                                     # upstreams cloned (no se modifican)
kernel/linux-fork/.upstream/**               # submódulo Linux upstream
kernel/linux-fork/patches/**                 # parches: el subject incluye [winx] pero el contenido toca código GPL upstream
subsystems/*/upstream/**                     # upstreams de subsistemas (Wine, glibc)
archivo/**                                   # archivo histórico (legacy)
docs/branding-map.md                         # este archivo
THIRD-PARTY-NOTICES.md                       # licencias upstream verbatim
06_Fuentes_OSS.md                            # inventario OSS
**/LICENSE*, **/COPYING*, **/NOTICE*         # archivos legales
**/CHANGELOG*                                # menciones históricas
```

## Excepciones de build toolchain

Los siguientes identificadores son **variables de entorno o nombres de herramientas upstream** y se conservan incluso en scripts WinX. No se muestran al usuario final:

| Identificador         | Contexto              | Motivo para conservar                                       |
| --------------------- | --------------------- | ----------------------------------------------------------- |
| `DEBIAN_FRONTEND`     | Variable de entorno   | Nombre canónico reconocido por dpkg/apt — no se muestra en UI |
| `debootstrap`         | Herramienta de build  | Nombre de la herramienta; el usuario no la ve en el sistema instalado |
| `apt-get`, `apt`      | Herramienta de build  | Solo en scripts de build; en el sistema final es `winxos-pkg` |
| `ID_LIKE=linux`       | `/etc/os-release`     | Cambiado de `debian` a `linux`; mantiene compatibilidad sin exponer distro base |
| `trixie`, `bookworm`  | Repos APT internos    | Nombres de suite APT; solo en `sources.list` del build, no en UI |

## Cómo añadir una nueva entrada

1. Editar este archivo (PR review obligatorio si toca Tier 0).
2. Si la entrada afecta a strings ya presentes en código WinX, abrir issue
   con label `branding` para coordinar el reemplazo.
3. Actualizar `tools/check-branding.py` solo si la regla requiere lógica
   especial (regex contextual); el caso normal solo necesita la tabla.

## Referencias

- ROADMAP.md → Fase 3 (rebrand Tier 0).
- PROJECT-GUIDELINES.md §2 (modelo de tiers) y §5 (privacidad).
- ADR-0004 (Linux base + WinX-NT).
