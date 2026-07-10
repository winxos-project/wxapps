# Guía de instalación — WinX OS

> Versión actual: **1.0-rc11** (release candidate — para usuarios técnicos).
> Verifica siempre el SHA-256 y la firma minisign antes de instalar.

## Requisitos

- CPU x86-64 (ARM64 llegará en releases posteriores; ADR-0002)
- 2 GB de RAM mínimo (4 GB recomendado; JarWinX IA local pide 8 GB+)
- 20 GB de disco para instalación (la live ISO funciona sin tocar el disco)
- Arranque BIOS o UEFI (ambos soportados)

## 1. Descargar y verificar

```bash
# Descarga (producción usará cdn.winxos.eu; en rc, desde out/ del build)
sha256sum -c winx-1.0-rc11_x86_64-desktop.iso.sha256
minisign -V -m winx-1.0-rc11_x86_64-desktop.iso -p winx.pub
```

> En los RC la firma usa claves de desarrollo. Las claves oficiales v1.0 se
> publicarán en `keys.winxos.eu` y en `SIGNING_KEYS.md`.

## 2. Crear el USB de arranque

```bash
# Linux/macOS (sustituye sdX por tu USB — CUIDADO: borra el dispositivo)
sudo dd if=winx-1.0-rc11_x86_64-desktop.iso of=/dev/sdX bs=4M status=progress conv=fsync
```

En Windows: Rufus o balenaEtcher en modo "imagen DD".

### Probar en VirtualBox

Crea una VM Linux 64-bit con 2+ GB de RAM y arranca desde la ISO. WinX
detecta VirtualBox automáticamente (SMBIOS) y aplica los parámetros de
arranque necesarios — no necesitas configurar nada.

## 3. Probar en modo live

Arranca desde el USB. Tras el arranque tendrás el escritorio WinX (o un
terminal de login en hardware sin aceleración gráfica). Nada se escribe en
tu disco en modo live.

## 4. Instalar en disco

Desde la sesión live, ejecuta:

```bash
sudo winx-install
```

El instalador (interfaz de texto) te guía por:

1. **Selección de disco** — muestra los discos detectados y su tamaño.
2. **Particionado** — crea GPT + partición EFI + **btrfs con subvolúmenes
   A/B** (`@active`/`@staging`/`@rollback`): las actualizaciones futuras son
   atómicas y con marcha atrás automática si un arranque falla.
3. **Cifrado del disco (opcional)** — puedes activar **LUKS2** para cifrar la
   partición del sistema; se te pedirá una frase de paso en cada arranque.
4. **Copia del sistema** e instalación de **GRUB dual (BIOS + UEFI)**, para
   que el disco arranque tanto en equipos legacy como en firmware UEFI.
5. **Usuario y hostname**.

Reinicia y retira el USB al terminar.

> **Dual-boot con Windows 11**: soportado en el diseño (entrada GRUB +
> particiones propias), en validación durante los RC. Haz copia de seguridad
> antes de instalar junto a otro sistema.

## 5. Después de instalar

- Actualizaciones: `winxos-update check` / `winxos-update apply`
- Si una actualización va mal: el sistema vuelve solo a la versión anterior
  (rollback A/B), o manualmente `winxos-update rollback`
- Paquetes: `winxos-pkg search <nombre>` / `winxos-pkg install <nombre>`

## Privacidad

WinX no envía telemetría: firewall deny-all de salida por defecto y toda la
IA (JarWinX) corre 100 % local. Puedes auditarlo: `tcpdump -i any` en un
sistema recién instalado no muestra tráfico no solicitado.
