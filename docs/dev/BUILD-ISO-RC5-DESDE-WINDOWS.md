# Referencia de Build ISO Desde Windows

Este documento describe el flujo de referencia para reconstruir una ISO de WinX desde cero en otro equipo, partiendo de un repositorio exportado.

Resumen corto operativo:
[docs/dev/BUILD-ISO-DESDE-WINDOWS-CHECKLIST.md](docs/dev/BUILD-ISO-DESDE-WINDOWS-CHECKLIST.md)

El objetivo no es documentar una release concreta, sino el proceso general:

1. Exportar el repo desde un equipo origen.
2. Importarlo en un equipo destino.
3. Restaurar dependencias y toolchains.
4. Generar artefactos de aplicaciones en host.
5. Ensamblar la ISO en WSL.

El nombre del fichero conserva `RC5` por compatibilidad histórica, pero el contenido aplica a cualquier ISO construida con el pipeline actual.

## Alcance

Este flujo está pensado para:

- Host Windows 11
- WSL2 con Ubuntu 24.04
- Repo ubicado en una ruta tipo `D:\`
- Build Linux ejecutado como `root` dentro de WSL

## Principio de arquitectura del build

La reconstrucción de la ISO está dividida en dos planos:

1. Host Windows:
- prepara el workspace
- compila apps Tier 2
- genera paquetes `.wxpkg`

2. WSL:
- compila componentes Linux/Rust/C/C++
- prepara rootfs
- integra artefactos host
- genera initramfs, squashfs, grub e ISO

La regla operativa actual es esta:

- Vite y `.wxpkg` se preparan antes del ensamblado ISO.
- El paso `50-tier2.sh` no debe ser el lugar donde se redescubre o rediseña el workspace JS.
- El live usa `dist/` ya construidos.
- El instalador consume `.wxpkg` incluidos en la imagen.

## Flujo completo entre equipos

### Fase 0. Exportar el repo en el equipo origen

Script principal:
[toolchain/scripts/export-repo.ps1](toolchain/scripts/export-repo.ps1)

Este script exporta el repositorio sin artefactos generados grandes, para moverlo a otro equipo sin arrastrar `node_modules`, `target`, `dist`, `build`, `out`, caches y binarios temporales.

Comando típico:

```powershell
Set-Location D:\toolchain\scripts
.\export-repo.ps1 -OutputPath D:\backups\winxos-repo-export.zip
```

Referencia adicional:
[toolchain/scripts/REPO-EXPORT-IMPORT.md](toolchain/scripts/REPO-EXPORT-IMPORT.md)

### Fase 1. Importar el repo en el equipo destino

En el equipo destino, copia el ZIP/TAR exportado y restaura el repo en el disco de trabajo deseado.

El objetivo al terminar esta fase es tener una raíz de repo operativa, por ejemplo en `D:\`.

## Scripts de referencia y su función

### Exportación y restauración

[toolchain/scripts/export-repo.ps1](toolchain/scripts/export-repo.ps1)
- exporta el repo sin artefactos generados

[toolchain/scripts/REPO-EXPORT-IMPORT.md](toolchain/scripts/REPO-EXPORT-IMPORT.md)
- explica cómo mover y restaurar el repo entre equipos

### Orquestador general de ISO

[toolchain/scripts/build-live-iso.sh](toolchain/scripts/build-live-iso.sh)
- orquesta el pipeline ISO completo
- ejecuta los pasos `00` a `90`
- deja un log por paso en `out/winx-live-poc/iso-step-XX-*.log`

[toolchain/scripts/build-live-iso.ps1](toolchain/scripts/build-live-iso.ps1)
- wrapper PowerShell histórico para disparar el build Linux desde Windows
- útil como referencia, pero el flujo canónico real en este host es invocar `wsl.exe` explícitamente con comandos controlados

### Build de apps Tier 2

[toolchain/scripts/build-tier2.ps1](toolchain/scripts/build-tier2.ps1)
- wrapper PowerShell para preparar artefactos Tier 2 desde Windows

[toolchain/scripts/build-tier2.sh](toolchain/scripts/build-tier2.sh)
- compila apps Tier 2
- recopila `dist/`, manifests y launchers
- puede generar `.wxpkg` con `--pack-only`

### Pasos split del pipeline ISO

[toolchain/scripts/iso/00-verify.sh](toolchain/scripts/iso/00-verify.sh)
- valida prerequisitos y entorno

[toolchain/scripts/iso/10-bootstrap.sh](toolchain/scripts/iso/10-bootstrap.sh)
- prepara base de workdir y bootstrap inicial

[toolchain/scripts/iso/20-packages.sh](toolchain/scripts/iso/20-packages.sh)
- instala paquetes base del rootfs

[toolchain/scripts/iso/30-configure.sh](toolchain/scripts/iso/30-configure.sh)
- configura sistema base live

[toolchain/scripts/iso/40-tier1.sh](toolchain/scripts/iso/40-tier1.sh)
- integra binarios Tier 1 (`winxos-pkg`, `winxos-installer`, `winxos-init`, etc.)

[toolchain/scripts/iso/50-tier2.sh](toolchain/scripts/iso/50-tier2.sh)
- valida y consume artefactos Tier 2 ya preparados
- no debe recompilar Vite en el flujo de referencia

[toolchain/scripts/iso/55-assets.sh](toolchain/scripts/iso/55-assets.sh)
- instala temas, iconos y branding

[toolchain/scripts/iso/60-tier4-tier3.sh](toolchain/scripts/iso/60-tier4-tier3.sh)
- copia `dist/` al live
- integra servicios Tier 3
- coloca `.wxpkg` en caché local para el instalador

[toolchain/scripts/iso/70-kernel.sh](toolchain/scripts/iso/70-kernel.sh)
- integra kernel y módulos

[toolchain/scripts/iso/75-initramfs.sh](toolchain/scripts/iso/75-initramfs.sh)
- genera initramfs

[toolchain/scripts/iso/80-squashfs.sh](toolchain/scripts/iso/80-squashfs.sh)
- genera squashfs y metadata de verity

[toolchain/scripts/iso/85-grub.sh](toolchain/scripts/iso/85-grub.sh)
- prepara boot BIOS/UEFI

[toolchain/scripts/iso/90-iso.sh](toolchain/scripts/iso/90-iso.sh)
- ensambla la ISO final y emite hashes/firma/metadata

## Requisitos del equipo destino

### En Windows

1. PowerShell 7 recomendado
2. `wsl.exe` funcional
3. espacio suficiente en el disco de trabajo

### En WSL Ubuntu 24.04

Se necesita disponer, como mínimo, de:

- `debootstrap`
- `grub-mkstandalone`
- `grub-mkimage`
- `mksquashfs`
- `xorriso`
- `mkdosfs`
- `mcopy`
- `mformat`
- `bun`
- `cargo`

Verificación rápida:

```powershell
& "C:\Windows\System32\wsl.exe" -d Ubuntu-24.04 -u root -e bash -lc 'whoami; command -v bun; bun --revision; command -v cargo'
```

## Procedimiento de reconstrucción desde cero

Variables recomendadas para PowerShell:

```powershell
$Version = "1.0-rc5"
$Profile = "workstation"
```

Los valores anteriores son solo un ejemplo. Sustitúyelos por la ISO que quieras construir.

### Paso 1. Confirmar que el repo restaurado está en la ruta final

Ejemplo usado en este host:

```powershell
Set-Location D:\
```

La raíz real del repo en este host es `D:\`, no `D:\WinX`.

### Paso 2. Verificar WSL

```powershell
& "C:\Windows\System32\wsl.exe" -l -v
& "C:\Windows\System32\wsl.exe" -d Ubuntu-24.04 -u root -e bash -lc 'echo ROOT_OK && whoami'
```

### Paso 3. Preparar artefactos Tier 2 en host

Este paso debe ejecutarse antes del ensamblado de ISO.

#### 3.1 Compilar apps Tier 2

```powershell
& "C:\Windows\System32\wsl.exe" -d Ubuntu-24.04 -u root -e bash -lc 'cd /mnt/d && bash toolchain/scripts/build-tier2.sh --arch x86_64 --out /mnt/d/build/x86_64/tier2 --skip-native'
```

Resultado esperado:

- `D:\build\x86_64\tier2\apps\<app>\dist\...`

#### 3.2 Generar paquetes `.wxpkg`

```powershell
& "C:\Windows\System32\wsl.exe" -d Ubuntu-24.04 -u root -e bash -lc 'cd /mnt/d && bash toolchain/scripts/build-tier2.sh --arch x86_64 --out /mnt/d/build/x86_64/tier2 --pack-only'
```

Resultado esperado:

- `D:\build\x86_64\tier2\wxpkg\*.wxpkg`

### Paso 4. Verificar prerequisitos del pipeline ISO

```powershell
& "C:\Windows\System32\wsl.exe" -d Ubuntu-24.04 -u root -e bash -lc "cd /mnt/d && bash toolchain/scripts/iso/00-verify.sh --version $Version --profile $Profile --clean"
```

### Paso 5. Ejecutar el pipeline ISO

Hay dos formas válidas.

#### Opción A. Orquestador completo

```powershell
& "C:\Windows\System32\wsl.exe" -d Ubuntu-24.04 -u root -e bash -lc "cd /mnt/d && bash toolchain/scripts/build-live-iso.sh --version $Version --profile $Profile --clean"
```

#### Opción B. Reanudar por pasos

Cuando parte del build ya está hecho o quieres controlar el flujo fino.

Primero validar Tier 2 consumido desde host:

```powershell
& "C:\Windows\System32\wsl.exe" -d Ubuntu-24.04 -u root -e bash -lc "cd /mnt/d && bash toolchain/scripts/iso/50-tier2.sh --version $Version --profile $Profile"
```

Después continuar:

```powershell
& "C:\Windows\System32\wsl.exe" -d Ubuntu-24.04 -u root -e bash -lc "cd /mnt/d && bash toolchain/scripts/iso/55-assets.sh --version $Version --profile $Profile"
& "C:\Windows\System32\wsl.exe" -d Ubuntu-24.04 -u root -e bash -lc "cd /mnt/d && bash toolchain/scripts/iso/60-tier4-tier3.sh --version $Version --profile $Profile"
& "C:\Windows\System32\wsl.exe" -d Ubuntu-24.04 -u root -e bash -lc "cd /mnt/d && bash toolchain/scripts/iso/70-kernel.sh --version $Version --profile $Profile"
& "C:\Windows\System32\wsl.exe" -d Ubuntu-24.04 -u root -e bash -lc "cd /mnt/d && bash toolchain/scripts/iso/75-initramfs.sh --version $Version --profile $Profile"
& "C:\Windows\System32\wsl.exe" -d Ubuntu-24.04 -u root -e bash -lc "cd /mnt/d && bash toolchain/scripts/iso/80-squashfs.sh --version $Version --profile $Profile"
& "C:\Windows\System32\wsl.exe" -d Ubuntu-24.04 -u root -e bash -lc "cd /mnt/d && bash toolchain/scripts/iso/85-grub.sh --version $Version --profile $Profile"
& "C:\Windows\System32\wsl.exe" -d Ubuntu-24.04 -u root -e bash -lc "cd /mnt/d && bash toolchain/scripts/iso/90-iso.sh --version $Version --profile $Profile"
```

## Qué produce cada fase

### Artefactos host

En `D:\build\x86_64\tier2\`:

- `apps/` para el live
- `wxpkg/` para el instalador

### Artefactos WSL/rootfs

Durante `60-tier4-tier3.sh`:

- los `dist/` se copian a `/usr/share/winx/apps/...`
- los `.wxpkg` se copian a `/var/cache/winxos-pkg/local`

Eso permite:

1. que el live ejecute las apps directamente desde sus bundles
2. que el instalador tenga paquetes locales que `winxos-pkg` puede usar en el sistema destino

### Artefactos ISO finales

Ejemplo de salida:

```text
D:\out\winx-live-poc\winx-1.0-rc5_x86_64-workstation.iso
D:\out\winx-live-poc\winx-1.0-rc5_x86_64-workstation.iso.sha256
D:\out\winx-live-poc\winx-1.0-rc5_x86_64-workstation.iso.minisig
D:\out\winx-live-poc\winx-1.0-rc5_x86_64-workstation.roothash
D:\out\winx-live-poc\winx-1.0-rc5_x86_64-workstation.winx.json
```

## Logs y trazabilidad

Cada paso deja un log en:

```text
D:\out\winx-live-poc\iso-step-00-verify.log
D:\out\winx-live-poc\iso-step-10-bootstrap.log
...
D:\out\winx-live-poc\iso-step-90-iso.log
```

El workdir Linux nativo del build queda en una ruta tipo:

```text
/var/lib/winx-build/winx-live-build-<version>-<profile>
```

## Limpieza y reinicio de build

Si un build quedó inconsistente:

```powershell
& "C:\Windows\System32\wsl.exe" -d Ubuntu-24.04 -u root -e bash -lc "set +e; work=/var/lib/winx-build/winx-live-build-$Version-$Profile; base=$work/rootfs; for mp in \"$base/dev/pts\" \"$base/dev\" \"$base/proc\" \"$base/sys\"; do umount \"$mp\" >/dev/null 2>&1; done; rm -rf \"$work\"; find /mnt/d/out/winx-live-poc -maxdepth 1 \( -name 'iso-step-*.log' -o -name \"winx-$Version*_x86_64-$Profile*\" -o -name \"winx-live_$Version*_x86_64-$Profile*\" \) -delete; echo CLEAN_OK"
```

## Diagnóstico rápido

### WSL no inicia bien

```powershell
& "C:\Windows\System32\wsl.exe" --shutdown
& "C:\Windows\System32\wsl.exe" -l -v
& "C:\Windows\System32\wsl.exe" -d Ubuntu-24.04 -u root -e bash -lc 'echo ROOT_OK && whoami'
```

### Fallan artefactos Tier 2

Rehacer:

1. build-tier2 normal
2. build-tier2 pack-only
3. 50-tier2

### Necesitas inspeccionar un paso concreto

```powershell
& "C:\Windows\System32\wsl.exe" -d Ubuntu-24.04 -u root -e bash -lc 'tail -120 /var/lib/winx-build/winx-live-build-1.0-rc5-workstation/tier2-build.log'
```

o el log de paso:

```powershell
& "C:\Windows\System32\wsl.exe" -d Ubuntu-24.04 -u root -e bash -lc 'tail -120 /mnt/d/out/winx-live-poc/iso-step-50-tier2.log'
```

## Recomendación operativa para otro equipo

Si el objetivo es mover el repo a otra máquina y reconstruir una ISO desde cero, la secuencia recomendada es:

1. exportar el repo con `export-repo.ps1`
2. restaurarlo en una ruta estable, preferiblemente `D:\`
3. verificar WSL y toolchains
4. generar `dist/` y `.wxpkg`
5. ejecutar el pipeline ISO completo

Esa es la ruta más estable y reproducible hoy.

## Siguiente mejora pendiente

El wrapper [toolchain/scripts/build-live-iso.ps1](toolchain/scripts/build-live-iso.ps1) sigue siendo un lanzador histórico y no documenta todavía todo el split host/WSL con la misma fidelidad que este documento. La referencia operativa correcta es este flujo más los scripts `build-tier2.sh` y `iso/50..90`.
