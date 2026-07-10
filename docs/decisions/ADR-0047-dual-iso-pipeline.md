# ADR-0047: Pipeline dual de construcción de ISO (oscdimg-host + mkosi-CI)

- **Estado**: aceptado
- **Tier afectado**: 0 + 1 (build infra)
- **Autores**: @core-team
- **Fecha**: 2026-05-21
- **Supersede**: —
- **Relacionado con**: [ADR-0045](ADR-0045-reproducible-builds-and-signing.md), [ADR-0046](ADR-0046-virtualbox-cli-iso-testing.md), [ADR-0018](ADR-0018-winx-splash-matrix-ui.md)

---

## Contexto

La ruta canónica para construir la ISO WinX v1.0 es **mkosi** (Linux,
WSL2/CI) consumiendo el kernel WinX-Linux + Tier 1 ya compilado. Esa
ruta es la correcta para release, pero tiene dos costes inmediatos:

1. Bloquea cualquier validación de la cadena de boot (UEFI → bootloader →
   splash → cmd) hasta que **todo** Tier 1 compile en Linux.
2. Obliga al desarrollador Windows a depender de WSL2 sólo para
   comprobar que la ISO arranca en VirtualBox.

En `archivo/WinX/iso-staging/` existe un pipeline alternativo, 100 %
Windows-native, que el experimento previo usaba para producir
`winx-uefi.iso` arrancable: stage → `diskpart`+`oscdimg` → VBox UEFI.
Se basa en `uefildr.efi` (ReactOS) como bootloader y produce ISOs muy
pequeñas (< 50 MB) que sí arrancan hoy.

## Decisión

Adoptamos **dos pipelines complementarios**, no sustitutivos:

| Pipeline       | Host         | Bootloader        | Payload                       | Output                                | Cuándo                          |
| -------------- | ------------ | ----------------- | ----------------------------- | ------------------------------------- | ------------------------------- |
| **iso-host**   | Windows 11   | `uefildr.efi`     | `winx-splash` + freeldr.ini   | `out/winx-live_*_x86_64.iso` (~ 50 MB) | Validación cadena UEFI + VBox   |
| **iso-mkosi**  | Linux/WSL/CI | systemd-boot     | Linux + Tier 1 + cmd.exe     | `out/winx-minimal_0.1.0_*.{raw,iso}`  | Release y reproducible-build CI |

Reglas:

- `iso-host` **no** sustituye `iso-mkosi`. Es un harness de validación de
  cadena de boot que vive en `toolchain/scripts/iso-uefi-host.ps1`.
- `iso-host` no entra en pipelines de release. CI sólo firma artefactos
  producidos por `iso-mkosi`.
- Ambos comparten `mkosi-postbuild.sh` para el cómputo SHA256 + minisign.
- Ambos se prueban con el mismo harness `toolchain/scripts/vbox-test.ps1`.
- Para evitar `diskpart` (requiere admin), `iso-host` reutiliza un
  `efiboot.img` pre-construido en `toolchain/iso-host/efiboot.img` (FAT16
  con `\EFI\BOOT\BOOTX64.EFI`). El generador del efiboot.img sí requiere
  admin pero se ejecuta una sola vez (cuando hay que refrescar el
  bootloader); el script `iso-host.ps1` del día a día no.

## Alternativas consideradas

### Alternativa A — Solo mkosi (bloquear hasta que Tier 1 compile en Linux)
- Pros: un único pipeline; ISO 100% reproducible desde el inicio.
- Contras: bloquea cualquier validación de cadena de boot hasta que Tier 1 compile; el desarrollador en Windows no puede iterar sobre el splash screen ni la cadena UEFI sin WSL2 + mkosi.
- **Descartada**: el coste de no poder validar la cadena de boot en las primeras fases de desarrollo es demasiado alto.

### Alternativa B — Solo oscdimg-host (reemplazar mkosi con pipeline Windows-native)
- Pros: funciona desde el primer día en Windows 11 sin WSL2; más rápido para iteración local.
- Contras: no produce builds reproducibles (no tiene `SOURCE_DATE_EPOCH`); no puede compilar el kernel Linux ni Tier 1 nativamente en Windows; incompatible con el requisito de reproducibilidad de ADR-0045.
- **Descartada**: no puede producir los artefactos de release requeridos.

### Alternativa C — Un pipeline Docker multiplataforma (buildx)
- Pros: un solo workflow; portable.
- Contras: Docker Desktop en Windows añade una capa de virtualización; más lento para iteraciones; `oscdimg` no tiene equivalente en Linux; no resuelve el problema de la cadena de boot con uefildr.efi.
- **Descartada**: no resuelve el problema de validación rápida desde el host Windows.

## Consecuencias

### Positivas

- Bootstrap inmediato: producimos una ISO booteable desde el host del
  desarrollador en menos de 30 segundos, sin tocar WSL.
- Validación temprana del harness VBox + serial + screenshot.
- `winx-splash` puede iterarse visualmente en VM con esta ruta antes de
  que Tier 1 compile.

### Negativas / riesgos

- Tenemos dos generadores de ISO; hay riesgo de divergencia. Mitigación:
  ambos consumen `mkosi-postbuild.sh` para los metadatos de salida y
  comparten el harness VBox.
- La ISO `iso-host` arranca a un menú freeldr, **no** al kernel WinX-NT
  real, hasta que Tier 0 produzca un `ntoskrnl.exe` propio. Esto se
  documenta como esperado en `docs/HARDWARE_TESTING.md`.

### Acciones derivadas

- [x] Crear `toolchain/scripts/iso-uefi-host.ps1` (pipeline Windows-native).
- [x] Crear `toolchain/iso-host/efiboot.img` (FAT16 con `\EFI\BOOT\BOOTX64.EFI`).
- [ ] Añadir comprobación en CI que `iso-host` NO sea el origen de artefactos de release.
- [ ] Documentar diferencias entre ambas rutas en `toolchain/README.md`.

## Verificación

- `pwsh toolchain/scripts/iso-uefi-host.ps1` produce `out/winx-live_*_x86_64.iso` en < 60 s.
- `make vbox-test ARCH=x86_64 ISO=out/winx-live_*_x86_64.iso` pasa con serial.log no vacío.
- `make iso-mkosi ARCH=x86_64` produce `out/winx-minimal_0.1.0_x86_64.iso` con SHA256 reproducible.
- CI falla si detecta que `out/winx-minimal_*.iso` se firmó con la ruta `iso-host` en lugar de `iso-mkosi`.

## Referencias

- `archivo/WinX/iso-staging/` — pipeline original que origina este ADR.
- ADR-0046 (vbox-test) — harness compartido.
- ADR-0018 (winx-splash) — payload visible que iteramos con este pipeline.
