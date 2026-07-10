# ADR-0046: VirtualBox CLI como harness de pruebas de ISO

- **Estado**: aceptado
- **Tier afectado**: infra (build/test infra; dev-host tooling)
- **Autores**: @core-team
- **Fecha**: 2026-05-19

## Contexto

Las ISOs WinX (`winx-minimal`, `winx-desktop`, `winx-full`) deben validarse
antes de cada release. Hasta ahora el único harness era **QEMU**, usado tanto
para tests low-level del kernel como para boot-tests completos de la ISO.

Esto presenta dos problemas:

1. **Experiencia en el host de desarrollo (Windows 11)**: lanzar QEMU/UEFI
   con `OVMF` en Windows requiere flags no triviales (firmware, accel
   `whpx`/`tcg`, paths de OVMF), y el comportamiento no siempre coincide con
   el que verá un usuario final en un hipervisor "consumer".
2. **Cobertura realista**: VirtualBox es uno de los entornos donde más
   probable es que un usuario o un OEM pruebe la ISO. Validar contra él de
   forma sistemática reduce sorpresas post-release.

VirtualBox 7.x es **GPL 2.0** en su paquete base (el `Extension Pack` es
PUEL y queda **explícitamente excluido** del flujo WinX). `VBoxManage` cubre
todo lo necesario para tests headless reproducibles.

Limitación conocida: **VirtualBox no soporta guests `aarch64` en hosts
`x86_64`** (Windows o Linux). Solo lo soporta en hosts Apple Silicon
(VBox >= 7.1). Por tanto, la mayoría de hosts de desarrollo y de CI no
podrán usar VBox para ISO ARM64.

## Decisión

1. **VirtualBox CLI (`VBoxManage`) es el harness oficial de aceptación de
   ISO en el host de desarrollo** (Windows 11 x86_64) para guests `x86_64`.
2. **QEMU sigue siendo obligatorio** para:
   - Tests low-level del kernel y del subsistema WinX-NT
     (`make qemu-test ARCH=...`).
   - **Toda** validación de ISO `aarch64` (no es opcional: VBox no puede).
   - **Todos los runners de CI** (independencia de hipervisor cerrado y
     mejor reproducibilidad).
3. Se añade el par de scripts `toolchain/scripts/vbox-test.{ps1,sh}` con
   paridad funcional (`§3.4` de PROJECT-GUIDELINES).
4. Se añade el target `make vbox-test ISO=... ARCH=x86_64` que invoca
   PowerShell 7+ sobre el script `.ps1` (Windows) o el `.sh` (Linux).
5. `bootstrap.{ps1,sh}` valida que `VBoxManage` esté en PATH con severidad
   `WARN` (no `FAIL`): no bloquea el clone/build, pero avisa a los
   desarrolladores que harán tests de ISO.
6. **Prohibido** instalar/usar el VirtualBox Extension Pack (PUEL no es
   OSI-compatible). El harness solo usa funcionalidad del paquete base.
7. **Privacidad**: las VMs creadas por el harness usan `--nic1 nat` por
   defecto (deny-all egress al exterior del host); no se configura bridge
   ni port-forwarding salvo override explícito en un test concreto.

## Alternativas consideradas

### Alternativa A — Solo QEMU (status quo)
- Pros: ya integrado, libre (GPL), funciona idéntico en Linux/Windows/WSL.
- Contras: UX peor en Windows; menos representativo del hipervisor que usan
  los usuarios finales; OVMF setup frágil.
- Descartada porque: no aporta cobertura "consumer-hypervisor" y el ergonomic
  gap en Windows 11 (host oficial de dev) es real.

### Alternativa B — VMware Workstation Player
- Pros: ampliamente usado.
- Contras: licencia VMware no OSI; CLI menos potente que `VBoxManage`;
  fricción legal incompatible con el §6.3 (`Prohibido añadir código bajo
  licencias no OSI-approved` aplicado por extensión a herramientas dev).
- Descartada porque: viola el principio OSI-only del proyecto.

### Alternativa C — Hyper-V (PowerShell)
- Pros: nativo Windows 11, sin instalación extra.
- Contras: incompatible con WSL2 si se quiere mantener VT-x para QEMU/KVM
  simultáneamente, peor soporte de UEFI legacy, no cross-platform.
- Descartada porque: rompe la coexistencia con WSL2/QEMU del entorno de dev.

## Consecuencias

### Positivas
- Tests de ISO ergonómicos en Windows 11.
- Mayor confianza pre-release (cubrimos un hipervisor "consumer" además de
  QEMU).
- Serial log + screenshot por ISO archivable como artefacto.

### Negativas / riesgos
- Dependencia extra en el host de dev (VirtualBox).
- ARM64 sigue dependiendo solo de QEMU (sin mitigación realista; documentado).
- VBoxManage cambia ocasionalmente flags entre 7.0 / 7.1 → fijar versión
  mínima a 7.0 y validar en bootstrap.

### Acciones derivadas

- [x] Crear `toolchain/scripts/vbox-test.ps1` y `vbox-test.sh`.
- [x] Crear `tests/integration/virtualbox/` (README + .gitignore + scaffolding).
- [x] Añadir check de `VBoxManage` en `bootstrap.{ps1,sh}`.
- [x] Añadir target `vbox-test` al `Makefile`.
- [x] Reflejar en ROADMAP, PROGRESS, `05_ISO_v1_MVP.md`,
      `.github/PROJECT-GUIDELINES.md` y `16_Estructura_Repositorio.md`.
- [ ] (Fase 6) Hacer obligatorio el `vbox-test` x86_64 como DoD de cada ISO
      antes de firmar release.

## Verificación

- `make vbox-test ARCH=x86_64 ISO=out/winx-minimal-x86_64.iso` debe terminar
  con exit 0 y dejar `serial.log` no vacío + `screenshot.png` en
  `tests/integration/virtualbox/_logs/`.
- CI lint check de `bootstrap.{ps1,sh}` que verifica que ambos scripts
  emiten la línea `VBoxManage` en su tabla de tools.
- Auditoría tcpdump al ejecutar el harness: cero tráfico egress fuera del
  host (NIC NAT confinada).

## Referencias

- Documentos: [05_ISO_v1_MVP.md](../05_ISO_v1_MVP.md),
  [ROADMAP-JUNIO.md](../../archivo/docs/ROADMAP-JUNIO.md), [PROGRESS.md (archivado)](../../archivo/PROGRESS.md)
- ADRs relacionados: ADR-0002 (multi-arquitectura), ADR-0003 (privacidad),
  ADR-0045 (reproducible builds), ADR-0004 (OSI-only).
