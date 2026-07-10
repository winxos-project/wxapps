# Tier 4 — Addons

> **Referencia completa**: [docs/04_Aplicaciones_Addons.md](../../04_Aplicaciones_Addons.md)
> **ADRs**: [ADR-0004](../../decisions/ADR-0004-license-and-osi-only-dependencies.md) · [ADR-0044](../../decisions/ADR-0044-store-and-update-server.md)
> **Manifiestos**: `addons/`

Los addons son **paquetes `.wxpkg` instalables desde el WinX Store**. No forman parte de la ISO base. Cada addon declara su tier mínimo requerido, arquitecturas soportadas y las tools MCP que añade (si alguna).

---

## 1. Formatos de paquete

| Formato | Descripción | Instalación |
| --- | --- | --- |
| `.wxpkg` | Paquete binario clásico (binarios, libs, assets) | `winxos-pkg install` |
| `.wxapp` | App TypeScript/React compilada con WinX-JR | `winx-jr run` o WinX Store |

Las apps `.wxapp` se distribuyen también como `.wxpkg` para el Store: el paquete `.wxpkg` envuelve el binario `.wxapp` con el manifest de distribución.

---

## 2. Catálogo oficial v1.0

| Addon | Categoría | Licencia | x86-64 | aarch64 | Tier req. |
| --- | --- | --- | --- | --- | --- |
| VSCodium | Desarrollo | MIT | ✅ | ✅ | 2 |
| LibreOffice | Productividad | MPL-2.0/LGPL | ✅ | ✅ | 2 |
| MarkText | Productividad | MIT | ✅ | ✅ | 2 |
| JarWinX Tweaks | Utilidades | MIT | ✅ | ⚠️ FEX | 2 |
| Firefox ESR | Navegador | MPL-2.0 | ✅ | ✅ | 2 |
| GIMP | Gráficos | GPL-3.0 | ✅ | ✅ | 2 |
| Inkscape | Gráficos | GPL-3.0 | ✅ | ✅ | 2 |
| Krita | Gráficos | GPL-3.0 | ✅ | ✅ | 2 |
| OBS Studio | Multimedia | GPL-2.0 | ✅ | ✅ | 2 |
| VLC | Multimedia | GPL-2.0/LGPL | ✅ | ✅ | 2 |
| Thunderbird | Productividad | MPL-2.0 | ✅ | ✅ | 2 |
| KeePassXC | Seguridad | GPL-2.0+ | ✅ | ✅ | 2 |
| Wireshark | Red | GPL-2.0 | ✅ | ✅ | 2 |
| Syncthing | Red | MPL-2.0 | ✅ | ✅ | 1 |
| PowerShell Core 7 | Desarrollo | MIT | ✅ | ✅ | 1 |
| Git | Desarrollo | GPL-2.0 | ✅ | ✅ | 1 |
| OpenSSH | Red | BSD | ✅ | ✅ | 1 |
| OpenCode Agents | IA | MIT | ✅ | ✅ | 3 |
| Zabbix Agent | Monitorización | GPL-2.0 | ✅ | ✅ | 1 |

**Leyenda**: ✅ nativo · ⚠️ FEX-Emu (emulación x86-64 sobre ARM64)

---

## 3. Excluidos explícitamente

| Addon | Motivo |
| --- | --- |
| n8n | Licencia fair-code — no OSI-approved (ADR-0008) |
| Nmap | Licencia NPSL — no OSI-approved |
| Ladybird Browser | Pre-alpha, HTML5 incompleto — diferido a v1.x+ |

---

## 4. Crear un addon

### 4.1 Manifest `.wxpkg`

```toml
# addons/manifests/mi-addon/manifest.toml
[package]
name        = "mi-addon"
version     = "1.0.0"
description = "Descripción visible en el WinX Store"
arch        = ["x86_64", "aarch64"]
tier_min    = 2
license     = "MIT"
homepage    = "https://github.com/..."

[dependencies]
# Dependencias en runtime

[install]
pre_install  = "scripts/pre_install.sh"
post_install = "scripts/post_install.sh"
pre_remove   = "scripts/pre_remove.sh"
```

### 4.2 Compilar y empaquetar

```bash
# Desde la raíz del addon
winxos-pkg pack --manifest manifest.toml --output out/mi-addon-1.0.0-x86_64.wxpkg

# Firmar con minisign
minisign -Sm out/mi-addon-1.0.0-x86_64.wxpkg -s ~/.minisign/my_key.sec
```

### 4.3 Publicar en el Store

El proceso de publicación requiere una cuenta de publisher en `store.winxos.eu` y la subida del `.wxpkg` + su firma minisign. Ver [docs/07_WinX_StoreAndUpdate.md](../../07_WinX_StoreAndUpdate.md).

---

## 5. FEX-Emu — Apps x86-64 en aarch64

Para apps sin binario ARM64 nativo, WinX usa **FEX-Emu** (LGPL):

```
App Win32 x86-64
         │
    FEX-Emu (JIT x86-64 → ARM64)
         │
    Wine ARM64 nativo
         │
    WinX-NT (aarch64)
```

Overhead: ~30% en CPU-bound, ~10% en I/O-bound. Acceptable hasta disponibilidad de binarios nativos ARM64.
