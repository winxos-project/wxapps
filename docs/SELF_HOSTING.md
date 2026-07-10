# SELF_HOSTING — Compilar WinX OS sobre WinX OS (ADR-0018, §10.5)

> Estado: ⬜ pendiente — requiere WinX v1.0 instalado en hardware de build.

## Objetivo (DoD §10.5)

1. Toolchain completa (`setup-wsl-env.sh` equivalente nativo) corre en WinX.
2. `build-kernel.sh` + `build-live-iso.sh` producen una ISO **bit-idéntica**
   a la del runner CI Ubuntu (mismo SOURCE_DATE_EPOCH → mismo SHA256).
3. CI runner WinX nativo registrado y verde en `repro-build.yml` (matrix D).

## Plan

| Paso | Descripción                                              | Bloqueado por         |
| ---- | -------------------------------------------------------- | --------------------- |
| 1    | Instalar WinX 1.0 en host de build dedicado (btrfs A/B)  | ISO v1.0 final        |
| 2    | Portar dependencias de build (§9.7) a winxos-pkg / Store | Store producción (F5) |
| 3    | Ejecutar pipeline completo y comparar SHA256 vs CI       | Pasos 1–2             |
| 4    | Registrar runner self-hosted WinX en GitHub Actions      | Paso 3                |
| 5    | Documentar divergencias y fixes aquí                     | Paso 3                |

## Diferencias conocidas a vigilar

- `debootstrap` bajo kernel WinX (syscalls NT activas) — verificar chroot.
- mksquashfs/xorriso reproducibles: mismo orden de inodos en btrfs vs ext4.
- Timestamps: forzar `SOURCE_DATE_EPOCH` + TZ=UTC + LC_ALL=C.UTF-8 (ADR-0007).
