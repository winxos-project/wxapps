<!-- SPDX-License-Identifier: MIT -->
<!-- Copyright (c) 2026 WinX OS Project Contributors -->

# Win32-on-ARM64 — plan de implementación (ADR-0022)

> Plan concreto para cerrar el gap **ADR-0022** (Wine 11 ARM64EC + Hangover). El
> import efectivo está planificado para **v1.3** (Win32-on-ARM + Mesh). Este
> documento traza los pasos, artefactos y criterios de verificación.
>
> **Build-gated**: la compilación requiere WSL/Linux + cross-toolchain llvm-mingw
> con backend ARM64EC + Wine 11. No es ejecutable en un host Windows sin ese
> entorno; los scripts driver abortan con instrucciones (fail-fast, sin stubs).

## Estrategia (ADR-0022)

1. **ARM64EC** (Wine 11) es la ruta **primaria**: ABI que mezcla ARM64 nativo y
   x86-64 en el mismo proceso. Cubre lo recompilable a ARM64.
2. **Hangover 11** es la capa de emulación para binarios **x86-64 puros** (motor
   FEX o Box64). Cubre los `.exe` opacos que no se pueden recompilar.
3. **fex-emu** (`addons/fex-emu`) queda **marcado como candidato a deprecación**:
   su función (binfmt x86-64→intérprete) la absorbe Hangover. Se mantiene como
   fallback hasta validar Hangover en HW ARM64 real.

## Estado del wiring (hoy)

| Pieza | Estado | Ubicación |
| --- | --- | --- |
| Fetch de Wine 11 (rama `wine-11.0`) | ✅ cableado | `toolchain/scripts/fetch-phase5.sh`, `pin.wine` |
| Pin de Hangover | ✅ declarado | `toolchain/upstream-pins.lock` (`pin.hangover`) |
| Cross-toolchain ARM64 PE | ✅ | `toolchain/cross/aarch64-winx-pe.cmake` |
| **Driver build Wine 11 ARM64EC** | ✅ nuevo | `toolchain/scripts/build-wine11-arm64ec.sh` |
| **Driver PoC Hangover** | ✅ nuevo | `toolchain/scripts/build-hangover-poc.sh` |
| Build ARM64EC verde (artefacto) | ⏳ build-gated | requiere WSL + llvm-mingw ARM64EC |
| PoC Hangover ejecutado en HW ARM64 | ⏳ build-gated | requiere HW ARM64 real (B-B/F6) |

## Pasos

1. **Preparar el árbol** — `fetch-phase5.sh` (clona `wine-11.0`) + `regraft` de la
   serie de parches WinX de ntdll/Win32 (ADR-0005/0019/0020) sobre Wine 11.
2. **Cross-toolchain** — instalar llvm-mingw con backend AArch64/ARM64EC (Clang
   18+). Verificar con `build-wine11-arm64ec.sh --check`.
3. **Build wine-tools del host** — `build-wine11-arm64ec.sh --tools-only`.
4. **Build Wine 11 ARM64EC** — `build-wine11-arm64ec.sh` con
   `--enable-archs=arm64ec,aarch64,i386`. Artefacto en `out/wine11-arm64ec/`.
5. **Hangover PoC** — `build-hangover-poc.sh --engine fex` (o `box64`) contra el
   Wine 11 ARM64EC del paso 4.
6. **Integración ISO aarch64** — incorporar los artefactos al rootfs ARM64
   (bloqueado también por B-B: ISO aarch64 EFI-only).
7. **Validación HW real** — ejecutar apps Win32 x86-64 sobre ARM64 (F6/B-F).

## Verificación (PoC, ADR-0022 §Verificación)

- [ ] Wine 11 compila con `--enable-archs=arm64ec,…` (build verde).
- [ ] Un `.exe` **ARM64EC** ejecuta sobre ARM64 (ruta primaria).
- [ ] Un `notepad.exe` **x86-64 puro** ejecuta vía Hangover sobre ARM64.
- [ ] Una app de **consola Win32 x86-64** produce salida correcta bajo Hangover.
- [ ] Decisión fex-emu: deprecar o mantener como fallback tras la validación HW.

## CI

El workflow `build-aarch64.yml` hoy cubre el kernel (QEMU smoke). Ampliarlo con un
job **advisory** (no bloqueante hasta v1.3) que invoque
`build-wine11-arm64ec.sh --check` en un runner con el cross-toolchain, para detectar
drift del wiring sin exigir el build completo.

## Referencias

- ADR-0022 (Wine 11 + ARM64EC + Hangover), ADR-0019/0020 (fork ntdll/DLLs),
  ADR-0002 (multi-arch), B-B (ISO aarch64 EFI-only), F6 (paridad ARM64).
- Wine 11: <https://gitlab.winehq.org/wine/wine> (rama `wine-11.0`).
- Hangover: <https://github.com/AndreRH/hangover>.
- llvm-mingw (ARM64EC): <https://github.com/mstorsjo/llvm-mingw>.
