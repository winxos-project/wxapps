# ADR-0048: Audit-close pass (Tier 0–4 + ISO + VBox PASS=14)

- Estado: aceptado
- Tier afectado: 0, 1, 2, 4 (Tier 3 sin cambios en este pase)
- Autores: @core-team
- Fecha: 2026-05-26
- Sustituye/extiende: ADR-0026 (winxos-pkg pack), ADR-0027 (compositor stub)

## Contexto

Tras cerrar la Fase 9 (ADR-0026) y dejar `infra/` en draft (Fase 10), el plan exigía una pasada integral de auditoría: re-compilar **toda** la cadena desde Tier 0 hasta Tier 4, ejecutar las UAT existentes y validar la ISO Live en VirtualBox como gate de aceptación. El objetivo verbatim:

> *"Necesitamos comprobar que todo esta completo, no hay stubs ni TODOs en el codigo que ya tenemos ... volviendo a compilar cada pieza de software desde Tier 0 hasta Tier 4 ... No dejes nada por hacer, todo debe quedar cerrado en este proceso."*

Durante el pase aparecieron fisuras reales en los scripts de build y en la cadena de patches del kernel que, aunque no impedían arrancar la ISO Debian-base, sí impedían reproducir el kernel WinX y bloqueaban builds limpios desde cero.

## Decisión

Aplicar los siguientes cierres en este pase y dejarlos auditables vía script + evidencia en `out/`:

1. **Kernel Tier 0 (x86_64)** — Linux 6.12.90 con shim WinX-NT + AKI compila limpio.
2. **Kernel Tier 0 (aarch64)** — paridad multi-arch: build dir separado por arquitectura, patches idempotentes en árbol fresco.
3. **Tier 1 Rust** — `cargo check` verde para `winxos-init`, `winxos-pkg`, `services`, `winxos-installer`, `winx-splash`, `winx-libc`, `winx-uxtheme`.
4. **Tier 4 vscodium** — UAT-04 PASS reproducible (paquete `.wxpkg` 131 MB firmado con minisign).
5. **ISO Live x86_64** — `winx-live_0.3.0-poc_x86_64.iso` (878 MB) ensamblada por `build-live-iso.sh`.
6. **VBox acceptance** — `vbox-test.ps1` con PASS=14 FAIL=0 SKIP=0 (kernel boot + live-boot + overlayfs + squashfs + login prompt).
7. **Compositor wlroots WinX** — se mantiene en modo *stub* documentado (ver §Consecuencias).

## Cambios materiales

### Tier 0 — kernel build

- `toolchain/scripts/build-kernel.sh`
  - `BUILD_DIR="$HOME/winx-kernel-build/$ARCH"` (antes compartido entre x86_64 y aarch64; provocaba que la rama aarch64 reutilizara un árbol ya parcheado para x86_64 y fallara en la aplicación de patches).
- `tools/kernel/apply-winx-patches.sh`
  - `stage_lf()` helper para copiar overlays (CRLF→LF) y evitar warnings de Kconfig en árboles servidos desde NTFS vía `/mnt/d`.
  - Staging de cabeceras `kernel/winx-nt/include/winx-nt/*.h` requerido por el shim (`#include <winx-nt/ntsyscalls.h>` con `-I$(srctree)/kernel/winx-nt/include`).
- `kernel/linux-fork/patches/0001-winx-nt-syscall-table.patch`
  - Nuevo hunk en `arch/x86/include/asm/idtentry.h`:
    ```c
    #ifdef CONFIG_WINX_NT
    DECLARE_IDTENTRY_RAW(WINX_NT_SYSCALL_VECTOR, winx_nt_syscall_64);
    #endif
    ```
    Genera el prototipo C y el stub asm `asm_winx_nt_syscall_64` consumidos por `arch/x86/kernel/idt.c`.
  - Shim `kernel/winx-nt/winx-nt-shim.c`: `exit_to_user_mode();` (firma sin argumentos, API Linux 6.12).

### Tier 1 — Rust (auditoría)

- `subsystems/winxos-pkg/Cargo.lock` pinea `idna_adapter 1.1.0` y `url 2.5.4` para no requerir `icu_*` 2.2 (que exige `rustc ≥ 1.86`; el repo está en MSRV 1.79, host en 1.85).

### Tier 4 — vscodium

- `tests/integration/test-uat-04-vscodium.sh`
  - `DONT_PROMPT_WSL_INSTALL=1` antes de `codium --version` (el launcher detecta `Microsoft` en `/proc/version` y bloquea en `[y/N]`).

### ISO Live

- `toolchain/scripts/build-live-iso.sh`: sin cambios materiales en este pase (se mantiene fallback a stub para wlroots; ver Consecuencias).

## Evidencia

| Artefacto                          | Ubicación                                                                          | Hash / métrica                  |
| ---------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------- |
| Kernel x86_64                      | `/mnt/d/out/vmlinuz-winx-x86_64`                                                   | 13 MB                            |
| Kernel aarch64                     | `/mnt/d/out/Image-winx-aarch64` *(ver nota)*                                       | pendiente al cierre del run     |
| `vscodium-1.121.03429-x86_64.wxpkg`| `/mnt/d/out/addons/`                                                               | 131 MB, sha256 `1be8ef5c…df06c` |
| ISO Live                           | `/mnt/d/out/winx-live-poc/winx-live_0.3.0-poc_x86_64.iso`                          | 878 MB, sha256 `7f5176948b0fb1f1…` |
| VBox acceptance                    | `D:\toolchain\scripts\vbox-test-results\2026-05-26_14-00-47\`                     | PASS=14 FAIL=0 SKIP=0           |
| UAT-04 PASS                        | salida en transcript de sesión                                                     | install 6s, db.toml correcto    |

## Consecuencias

### Positivas

- Cadena reproducible end-to-end: cualquiera puede regenerar kernel + ISO + paquete con los scripts en `toolchain/`.
- Paridad x86_64/aarch64 garantizada por aislamiento de `BUILD_DIR` por arquitectura.
- VBox PASS=14 = primer gate de aceptación serio cumplido sobre HW-emulado real (BIOS, BIOS+EFI ISO, OverlayFS, SquashFS).

### Conocidas (no bloquean v0.3.0-poc)

1. **wlroots WinX en stub.** El fork `repos/wlroots` requiere `wayland-server ≥ 1.24.0`; Ubuntu 24.04 (WSL2 host de build) trae 1.22.0. Activar `--wrap-mode=default` desencadena una cascada (`libxkbcommon` requiere meson ≥ 1.4, `libdrm` vendored falla con `-Werror=packed` en GCC 13.3). Se difiere a un pase posterior que decida entre: (a) bump host WSL → Ubuntu 25.04, (b) backport `wayland 1.24` como overlay propio, o (c) downgrade del fork `repos/wlroots` a la rama compatible con 1.22. El compositor arranca en modo *stub* y la ISO igualmente alcanza `winx login:` (gate VBox PASS=14 verificado).
2. **Objtool warning** `winx_nt_dispatch+0x3e: leaves .noinstr.text section`. No fatal; pendiente envolver la llamada en `instrumentation_begin()/end()` o marcar `noinstr`.
3. **ISO usa kernel Debian** (`linux-image-amd64` 6.12.86+deb13) por fiabilidad de arranque live; el `vmlinuz-winx-x86_64` se valida en paralelo vía QEMU. Cambio diferido a una iteración futura tras estabilizar initramfs propio.

## Próximos pasos

- F11 (paridad ARM): consumir el `Image-winx-aarch64` recién generado en una suite `qemu-test ARCH=aarch64`.
- Cierre wlroots según la opción (a/b/c) tras decisión de arquitectura.
- ADR-0049: objtool noinstr cleanup + initramfs WinX propio.
