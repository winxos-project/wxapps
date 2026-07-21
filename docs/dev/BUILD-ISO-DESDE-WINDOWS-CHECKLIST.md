# Checklist Operativa de Build ISO Desde Windows

Checklist corta para reconstruir cualquier ISO de WinX desde un repo exportado en otro equipo Windows.

## 1. Restaurar el repo

1. Copia el ZIP/TAR exportado al equipo destino.
2. Extrae el repo en una ruta estable.
3. En este host, la ruta recomendada es `D:\`.

## 2. Verificar entorno

1. Confirma que WSL2 está operativo.
2. Confirma que existe la distro `Ubuntu-24.04`.
3. Confirma que `bun` existe en host.
4. Confirma que en WSL existen `bun`, `cargo`, `debootstrap`, `mksquashfs`, `xorriso`, `grub-mkstandalone`, `grub-mkimage`, `mkdosfs`, `mcopy`, `parted`, `rsync`.

Comando rápido:

```powershell
pwsh .\toolchain\scripts\build-live-iso.ps1 -CheckDeps
```

## 3. Definir versión y perfil

```powershell
$Version = '1.0-rc5'
$Profile = 'workstation'
```

Sustituye esos valores por la ISO real que quieras generar.

## 4. Preparar artefactos Tier 2 en host

1. Compilar `dist/` de las apps.
2. Generar `.wxpkg` desde el staging.

Comandos:

```powershell
pwsh .\toolchain\scripts\build-tier2.ps1 -Arch x86_64 -Out D:\build\x86_64\tier2
& "C:\Windows\System32\wsl.exe" -d Ubuntu-24.04 -u root -e bash -lc 'cd /mnt/d && bash toolchain/scripts/build-tier2.sh --arch x86_64 --out /mnt/d/build/x86_64/tier2 --pack-only'
```

## 5. Ensamblar la ISO en WSL

Opción recomendada:

```powershell
pwsh .\toolchain\scripts\build-live-iso.ps1 -Version $Version -Profile $Profile
```

Qué hace ese wrapper:

1. build Tier 2 en host
2. pack `.wxpkg` en WSL
3. ejecuta `build-live-iso.sh`

## 6. Verificar artefactos finales

Deben existir:

```text
D:\out\winx-live-poc\*.iso
D:\out\winx-live-poc\*.iso.sha256
D:\out\winx-live-poc\*.iso.minisig
D:\out\winx-live-poc\*.roothash
D:\out\winx-live-poc\*.winx.json
```

## 7. Si falla

1. Revisa `out/winx-live-poc/iso-step-*.log`
2. Revisa `tier2-build.log` en `/var/lib/winx-build/...`
3. Si el problema es JS/Tier 2, rehace:
   1. `build-tier2.ps1`
   2. `build-tier2.sh --pack-only`
   3. `iso/50-tier2.sh`

## 8. Referencia larga

Documento completo:
[docs/dev/BUILD-ISO-RC5-DESDE-WINDOWS.md](docs/dev/BUILD-ISO-RC5-DESDE-WINDOWS.md)
