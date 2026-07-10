# Third-Party Notices — WinX

Este archivo agrupa atribuciones requeridas por las licencias de **todos** los componentes upstream incorporados en WinX. Se actualiza automáticamente al cierre de [Fase 2 del ROADMAP](ROADMAP.md) y vuelve a auditarse en cada release.

> **Estado**: 🟡 esqueleto. Las entradas se completarán cuando se generen los pins en `toolchain/upstream-pins.lock` (Fase 2).

---

## Política

1. Todo componente listado en [06_Fuentes_OSS.md](06_Fuentes_OSS.md) aparece aquí con: nombre, versión pin, licencia SPDX, URL upstream, atribución textual requerida.
2. Si la licencia exige texto literal (BSD, MIT, Apache-2.0, MPL-2.0, LGPL), se incluye **íntegro**.
3. Componentes GPL/LGPL: incluir solo aviso + link al texto canónico en `https://spdx.org/licenses/`.
4. Componentes copyleft que viven en `repos/` y se distribuyen como `.wxpkg` separado tienen su propio `NOTICE` dentro del paquete.

---

## Cómo se regenera

```bash
# Fase 2 en adelante:
python3 tools/gen-third-party-notices.py \
    --pins toolchain/upstream-pins.lock \
    --csv  repos/repos_info.csv \
    --out  THIRD-PARTY-NOTICES.md
```

---

## Componentes — Tier 0

### Linux Kernel

- **Versión pin**: 6.18.x (LTS)
- **Licencia**: GPL-2.0-only WITH Linux-syscall-note
- **URL**: https://kernel.org
- **Aviso**: ver `kernel/linux-fork/COPYING` tras Fase 3.

### ReactOS (referencia clean-room)

- **Uso**: solo **lectura**, sin reutilización binaria. Documentado para trazabilidad.
- **Licencia**: GPL-2.0-or-later (kernel), LGPL-2.1-or-later (libs)
- **URL**: https://reactos.org

### Wine (referencia para Tier 1 DLLs Win32)

- **Licencia**: LGPL-2.1-or-later
- **URL**: https://winehq.org

---

## Componentes — Tier 1

_(Pendiente Fase 5 — glibc/musl, Wine 11, ReactOS clean-room)_

## Componentes — Tier 2

_(Pendiente Fase 7 — compositor, terminal, runtime `winx-jr`/JavaScriptCore, fuentes)_

### Iconografía — Font Awesome Free

- **Versión pin**: 7.2.0 (ver [../icons/pin.txt](../icons/pin.txt))
- **Licencia (iconos SVG)**: CC-BY-4.0
- **Licencia (fuentes)**: SIL-OFL-1.1 (no distribuidas; ver [FONTAWESOME-Icons.md §3.5](FONTAWESOME-Icons.md))
- **Licencia (código JS/CSS)**: MIT (no importado)
- **URL upstream**: <https://github.com/FortAwesome/Font-Awesome/tree/7.x>
- **Aviso requerido**: "Iconography by Font Awesome — https://fontawesome.com — CC BY 4.0"
- **Atribución embebida**: cada SVG conserva el comentario de copyright original (no eliminar).
- **Catálogo importado**: ver [../icons/SOURCES.md](../icons/SOURCES.md) y [FONTAWESOME-Icons.md §4](FONTAWESOME-Icons.md). Total v1.0: 132 archivos.
- **Iconos brand excluidos**: por restricción de uso de trademarks; ver [FONTAWESOME-Icons.md §3.4](FONTAWESOME-Icons.md).
- **Texto offline**: `/usr/share/winx/licenses/font-awesome.txt` en la ISO instalada.

## Componentes — Tier 3

_(Pendiente Fase 8 — Bun, JavaScriptCore, whisper.cpp, piper, espeak-ng, llama.cpp (motor de winx-models, MIT) + modelos Qwen2.5 0.5B/1.5B (Apache-2.0), LiveKit, libp2p)_

## Componentes — Tier 4 (addons distribuidos como `.wxpkg`)

Cada `.wxpkg` lleva su propio `NOTICE` embebido. No se duplica aquí.

---

## Licencias completas

Los textos íntegros de licencias OSI se mantienen en:

- `https://spdx.org/licenses/MIT.html`
- `https://spdx.org/licenses/GPL-2.0-only.html`
- `https://spdx.org/licenses/LGPL-2.1-or-later.html`
- `https://spdx.org/licenses/Apache-2.0.html`
- `https://spdx.org/licenses/BSD-3-Clause.html`
- `https://spdx.org/licenses/MPL-2.0.html`

Para releases offline (instalación sin red) los textos se empaquetan en `/usr/share/winx/licenses/` dentro de la ISO.

---

**Última auditoría**: pendiente (Fase 2).
