# ADR-0002: Multi-arquitectura x86-64 + aarch64 como requisito desde el día uno

- **Estado**: aceptado
- **Tier afectado**: transversal
- **Autores**: @core-team
- **Fecha**: 2026-05-18
- **Supersede**: —
- **Documentos relacionados**: [01_Arquitectura_Kernel.md §2](../01_Arquitectura_Kernel.md), [05_ISO_v1_MVP.md](../05_ISO_v1_MVP.md), [.github/PROJECT-GUIDELINES.md §4](../../.github/PROJECT-GUIDELINES.md)

---

## Contexto

Históricamente, proyectos OSS de escritorio han nacido como x86-64-only y han pagado el coste de portar a ARM años después (ejemplos: pila Wayland en RPi, suite GNOME en aarch64, drivers Asahi). El resultado es:

- Asunciones de endianness/ABI dispersas por todo el código.
- Tests que solo corren en x86-64.
- Bugs específicos de aarch64 que aparecen tarde, cuando el desacople es caro.
- Pérdida del nicho ARM workstation (Apple Silicon, Ampere, Snapdragon X Elite) que ya es realidad de mercado.

WinX no puede permitirse esa deuda. El mercado de workstations IA-friendly **ya incluye ARM** (Apple Silicon vía Asahi, Ampere Altra, Snapdragon X Elite) y Raspberry Pi 5 es la plataforma de desarrollo más accesible.

## Decisión

WinX se diseña, compila y testea **desde el primer commit** para **dos arquitecturas oficiales primarias**:

- **x86-64** (Intel + AMD)
- **aarch64** (ARM64)

### Triplets oficiales

```
x86_64-winx-linux-gnu
aarch64-winx-linux-gnu
x86_64-winx-pe         # apps Win32 nativas WinX (compilación con llvm-mingw)
aarch64-winx-pe        # apps Win32 nativas WinX (ARM)
```

### Plataformas objetivo v1.0

| Arquitectura | Plataforma | Bootloader | Estado |
| --- | --- | --- | --- |
| x86-64 | PC genérico UEFI | GRUB2 / systemd-boot | Primaria |
| x86-64 | PC genérico BIOS legacy | GRUB2 | Soportada |
| x86-64 | QEMU q35 / KVM | GRUB2 | CI |
| aarch64 | Apple Silicon M1/M2/M3 (Asahi) | m1n1 + U-Boot + GRUB2 | Primaria |
| aarch64 | Ampere Altra workstation | UEFI + GRUB2 | Primaria |
| aarch64 | Snapdragon X Elite | UEFI + systemd-boot | Soportada |
| aarch64 | Raspberry Pi 5 (8 GB) | U-Boot + EFI shim | Soportada (dev) |
| aarch64 | QEMU virt | EDK2 + GRUB2 | CI |

### Reglas operativas (no negociables)

1. **Toda contribución compila y testea en ambas arquitecturas** antes de merge. CI bloquea PR si falla en una.
2. **Sin asunciones de endianness, `sizeof(void*)` ni ABI específica.**
3. **Código ASM duplicado**: para cada `*/x86_64/` debe existir `*/aarch64/`, o un comentario explícito explicando por qué no aplica.
4. **Tests pasan en QEMU para ambas arquitecturas**. `make qemu-test ARCH=x86_64` y `make qemu-test ARCH=aarch64`.
5. **Reproducible builds idénticos** entre dos runners por arquitectura (ver [ADR-0045](ADR-0045-reproducible-builds-and-signing.md)).
6. **ISOs separadas oficiales** para cada arquitectura desde v1.0. No hay ISO "fat" multi-arch.

### Apps Win32 x86 sobre hosts ARM

Para ejecutar apps Win32 x86-64 sobre WinX aarch64 se utiliza emulación x86→ARM (`Tier 1+`, ver [02_Sistema_Base.md](../02_Sistema_Base.md)) sobre Wine ARM64. Esto es independiente del subsistema WinX-NT, que sí está portado nativo a ambas arquitecturas. **Actualización**: la baseline vigente es **Wine 11 (ARM64EC) + Hangover** —que integra FEX/Box64— según [ADR-0022](ADR-0022-wine11-arm64ec-hangover.md); el addon propio `fex-emu` queda deprecado.

## Alternativas consideradas

### Alternativa A — x86-64 primero, portar ARM después
- Pros: arranca más rápido en plataforma más común; toolchain más maduro.
- Contras: las asunciones de ABI x86-64 se dispersan; el coste de portar crece exponencialmente; se pierde el nicho ARM workstation desde el inicio.
- **Descartada**: la deuda técnica acumulada (ver Wayland/GNOME/RPi) es costosísima. WinX no puede repetir ese error.

### Alternativa B — ISO fat multi-arquitectura (un solo binario, multi-arch ELF)
- Pros: distribución de un solo artefacto.
- Contras: complejidad de build enorme; reproducibilidad dudosa; ISOs de varios GB; GRUB + bootloader no soportan fat binary para kernels.
- **Descartada**: inviable técnicamente para un sistema completo.

### Alternativa C — x86-64 únicamente (arquitectura única)
- Pros: máxima simplicidad; toolchain unificado; sin overhead CI.
- Contras: WinX no puede competir con el nicho ARM que ya es el presente (Apple Silicon, Snapdragon X Elite); viola el principio de apertura de hardware.
- **Descartada**: incompatible con los objetivos estratégicos del proyecto.

## Consecuencias

### Positivas

- WinX nace listo para Apple Silicon, Ampere, Snapdragon X, Raspberry Pi 5.
- Las regresiones específicas de ARM se detectan en horas, no en meses.
- HAL clara y minimalista por la fuerza del diseño (ver `kernel/hal/{x86_64,aarch64}/`).
- Sintonía con el resto del ecosistema OSS multi-arch (Linux, Debian, Arch ARM, Fedora).

### Negativas / riesgos

- Coste CI ~2x (dos runners por commit). Mitigable con caché agresiva y QEMU paralelo.
- Algunos forks upstream (ej. wlroots, Open-Shell, ciertas DLLs Wine) requieren patches específicos aarch64. Documentar en `patches/` por componente.
- Hardware ARM workstation aún caro; tests en RPi5 son lentos para algunos workloads. Mitigación: tests rápidos en QEMU virt + ground-truth en hardware en pre-release.

### Acciones derivadas

- [ ] Configurar dos runners CI (x86-64 + aarch64) y bloquear merge si falla cualquiera.
- [ ] Implementar `make qemu-test ARCH=aarch64` funcional desde Fase 1.
- [ ] Crear `patches/` con subdirectorios por componente para parches aarch64 específicos.
- [ ] Documentar soporte Win32-on-ARM64 (Wine 11 + ARM64EC + Hangover, ADR-0022) para apps x86-64 sobre hosts ARM en [02_Sistema_Base.md](../02_Sistema_Base.md).

## Verificación

- `make all ARCH=x86_64` pasa sin errores.
- `make all ARCH=aarch64` pasa sin errores.
- `make qemu-test ARCH=x86_64` y `make qemu-test ARCH=aarch64` pasan los mismos tests.
- CI bloquea merge si cualquier build/test falla en alguna de las dos arquitecturas.
- `file kernel/out/vmlinuz-*` reporta ELF para la arquitectura correcta en cada caso.
- Hash reproducible: dos ejecuciones independientes de `mkosi` por arquitectura producen el mismo SHA-256.

## Referencias

- [01_Arquitectura_Kernel.md §2](../01_Arquitectura_Kernel.md) — HAL por arquitectura.
- [05_ISO_v1_MVP.md §3](../05_ISO_v1_MVP.md) — estrategia de builds multi-arch.
- [.github/PROJECT-GUIDELINES.md §4](../../.github/PROJECT-GUIDELINES.md) — requisito transversal para contribuidores.
