# ADR-0011: Layout del sistema de ficheros y namespace virtual WinX

- **Estado**: aceptado
- **Tier afectado**: 0 (Object Manager), 1 (winxos-init, ntdll, winxos-installer, winxos-pkg), 2 (WinX Explorer)
- **Autores**: @core-team
- **Fecha**: 2026-05-21

---

## Contexto

WinX debe presentar al usuario una interfaz de ficheros coherente, moderna y localizada, mientras mantiene compatibilidad con aplicaciones Win32/NT que esperan paths del estilo `C:\Windows\System32\` y con el toolchain Linux que vive en `/usr/bin`, `/etc`, etc.

Hay tres audiencias con necesidades incompatibles sin una capa de traducción:

1. **El usuario final**: espera ver carpetas con nombres en su idioma, sin ruido de directorios Linux.
2. **Las apps Win32/WinX-NT**: esperan paths NT (`C:\`, `\SystemRoot\`, `%APPDATA%`).
3. **Los daemons y herramientas Linux**: usan paths POSIX (`/etc/`, `/home/`, `/var/`).

Además, los requisitos de actualización atómica del sistema y privacidad (cero telemetría, build reproducible) condicionan la elección del tipo de filesystem.

---

## Decisiones

### D1 — btrfs como filesystem principal

Se usa **btrfs** para la partición de sistema (root y `/winx/`), con las siguientes opciones:

- Compresión transparente `zstd:3` en subvolúmenes de sistema y apps.
- `nodatacow` en `/var/` para bases de datos y logs.
- Subvolúmenes separados: `@`, `@home`, `@winx`, `@winx-apps`, `@var`, `@snapshots`, `@tmp`.

**Justificación**: Los subvolúmenes btrfs permiten snapshots atómicos antes de actualizaciones del sistema. El servicio `winxos-update` crea un snapshot de `@winx` antes de cada actualización; si el sistema no arranca tras la actualización, el instalador de boot puede revertir el subvolumen sin reinstalar.

### D2 — Subtree `/winx/` como raíz del OS WinX

Todo el OS WinX (DLLs NT, drivers, apps bundled, configuración, fuentes) vive en `/winx/`. El árbol Linux clásico (`/usr/`, `/etc/`, `/var/`) se mantiene para los componentes base Linux, pero **nunca se expone al usuario** a través del explorador.

Jerarquía canónica dentro de `/winx/`:
```
/winx/system32/     ← DLLs y EXEs NT
/winx/drivers/      ← (accesible también como /winx/system32/drivers/)
/winx/fonts/
/winx/config/
/winx/services/
/winx/apps/system/
/winx/apps/installed/
/winx/localstate/
/winx/runtime/
```

El registry NT vive en `/var/winx/registry/` (subvolumen `@var`, `nodatacow`) porque es un archivo de escritura frecuente; la ruta NT `\REGISTRY\MACHINE\` se mapea allí por el Object Manager.

### D3 — Namespace virtual de tres carpetas en el Explorer

El WinX Explorer presenta **exactamente tres entradas** en la raíz virtual del explorador:

| Clave interna | Mapeo físico | Localización es_ES | Localización en_US |
|---|---|---|---|
| `SISTEMA` | `/winx/` (restringido) | Sistema | System |
| `APLICACIONES` | `/winx/apps/installed/` | Aplicaciones | Applications |
| `USUARIOS` | `/home/` | Usuarios | Users |

Los directorios Linux (`/bin`, `/etc`, `/usr`, `/proc`, etc.) son **invisibles** en la vista de usuario. Solo administradores pueden activar "Mostrar árbol del sistema" para ver el árbol POSIX.

Los nombres localizados se resuelven en tiempo de ejecución desde `/winx/config/locale/fs-names.ini`. No requieren reinicio al cambiar de idioma.

### D4 — NT drive C: es una raíz virtual, no el Linux root

`C:\` en el NT Object Manager es una raíz virtual que solo contiene:
- `C:\WinX\` → `/winx/`
- `C:\Users\` → `/home/`
- `C:\Program Files\` → `/winx/apps/installed/`
- `C:\ProgramData\` → `/winx/localstate/`
- `C:\Temp\` → `/tmp/`
- `C:\Windows\` → `/winx/` (alias de compatibilidad)

El árbol Linux root **no es accesible** desde `C:\`. Para acceso avanzado (herramientas de diagnóstico, administradores), se reserva el drive `L:\` → `/` (desactivado por defecto, post-v1.0).

`\SystemRoot\` se mapea a `/winx/` (no a `C:\Windows\` del legacy; la equivalencia es `C:\WinX\`).

### D5 — Localización via `fs-names.ini`, nunca en disco

Los nombres de directorio en disco son **siempre en inglés** (`Documents`, `Downloads`, `Desktop`). La localización es estrictamente una capa de presentación del explorador y las APIs de shell (`WinxGetDisplayName()`).

El fichero canónico es `/winx/config/locale/fs-names.ini`. Los idiomas mínimos para v1.0 son `es_ES` y `en_US`. El Explorer registra un watcher sobre el fichero para recargar en caliente.

### D6 — Ubicación del registro NT: `/var/winx/registry/`

Los hives NT (SYSTEM, SOFTWARE, SAM, SECURITY) viven en `/var/winx/registry/` (subvolumen `@var` con `nodatacow`). Esta ubicación ya estaba implícita en el diseño de `winxos-init` (§2.2 de `02_Sistema_Base.md`) y se confirma aquí como canónica.

Cada usuario tiene su propio `NTUSER.DAT` en `/home/<user>/.winx/ntuser.dat`, enlazado simbólicamente en la tabla del Object Manager bajo `\REGISTRY\USER\<SID>`.

---

## Alternativas consideradas

### A1 — ext4 en lugar de btrfs

- **Pros**: más maduro, fsck más rápido, herramientas más simples.
- **Contras**: sin snapshots atómicos (requeriría LVM o solución externa), sin compresión transparente, sin checksums integrados.
- **Razón de descarte**: la actualización atómica del sistema es un requisito de v1.0. Sin snapshots del filesystem, `winxos-update` necesitaría una partición de sistema de reserva (estrategia A/B), duplicando el espacio en disco. btrfs lo resuelve de forma más elegante.

### A2 — Partición `/windows` separada para el OS WinX

- Un enfoque sería tener una partición FAT32 o NTFS separada para los archivos WinX.
- **Pros**: separación física clara, posible compatibilidad con herramientas Windows.
- **Contras**: aumenta la complejidad del particionado, requiere un filesystem adicional, pierde la integración con btrfs snapshots, complica el bootloader.
- **Razón de descarte**: la complejidad no justifica los beneficios. El subtree `/winx/` en btrfs consigue la misma separación lógica.

### A3 — OverlayFS para el namespace virtual

- Usar OverlayFS o bind mounts para presentar el namespace virtual.
- **Pros**: transparente al kernel, sin capa extra en el Explorer.
- **Contras**: las operaciones de rename entre capas son problemáticas en OverlayFS; los paths POSIX resultantes no corresponden a los paths NT esperados; los bind mounts no pueden gestionar la localización; añade complejidad al arranque.
- **Razón de descarte**: la virtualización es responsabilidad del Explorer (Tier 2), no del VFS. El NT Object Manager (Tier 0) gestiona la traducción NT ↔ POSIX. El Explorer aplica la vista localizada. Las capas de kernel permanecen simples.

### A4 — Nombres localizados directamente en disco

- Crear los directorios con nombre traducido (`/winx/config/Configuración/`).
- **Pros**: cualquier herramienta POSIX vería el nombre "correcto".
- **Contras**: nombre en disco depende del idioma de instalación; incompatible con multiusuario multilingual; rompe paths hardcodeados en scripts y herramientas; case-sensitivity de Linux causa problemas con nombres con tildes.
- **Razón de descarte**: los nombres en disco son siempre ASCII inglés. La localización es solo visual.

---

## Consecuencias

### Positivas

- El usuario ve un sistema limpio y familiar sin rastro de Linux.
- Las apps Win32 funcionan sin modificación gracias al mapeo NT estándar.
- Los snapshots btrfs permiten actualizaciones atómicas con rollback sin duplicar el disco.
- La localización es completamente dinámica y no requiere reinstalación al cambiar idioma.
- La separación `/winx/` vs `/usr/` es clara: los parches y builds del OS solo tocan `/winx/`.

### Negativas / Riesgos

- **Complejidad del Object Manager**: la tabla de mapeo NT ↔ POSIX debe mantenerse sincronizada. Errores aquí pueden causar fallos difíciles de depurar.
- **btrfs en hardware antiguo**: en discos muy fragmentados o HDD lentos, btrfs puede ser más lento que ext4. Documentar como requisito de rendimiento.
- **Rutas largas**: `C:\Users\<nombre>\AppData\Local\...` puede superar MAX_PATH (260) en apps Win32 antiguas. Mitigación: habilitar rutas largas en el registry por defecto (HKLM\SYSTEM\CurrentControlSet\Control\FileSystem\LongPathsEnabled = 1).

### Impacto en componentes

| Componente | Impacto |
|---|---|
| `winxos-init` | Montar `/var/winx/registry/` en el arranque (ya previsto); montar `@winx` y `@winx-apps` |
| `ntdll.dll` | `LdrLoadDll` ya usa `\SystemRoot\System32` → confirmado correcto |
| NT Object Manager | Implementar tabla de mapeo NT ↔ POSIX de §7 de `12_FileSystem.md` |
| WinX Explorer | Implementar vista virtual de 3 carpetas + `WinxGetDisplayName()` |
| `winxos-installer` | Crear subvolúmenes btrfs, poblar `/winx/`, configurar `/etc/fstab` |
| `winxos-pkg` | Instalar en `/winx/apps/installed/<appid-ver>/`, respetar estructura de §8 |
| `winxos-update` | Snapshot `@winx` antes de actualizar; rollback si falla boot verify |

---

## Verificación

Esta decisión se considera implementada cuando:

- [ ] `winxos-installer` crea la tabla de subvolúmenes btrfs de D2 en una instalación limpia.
- [ ] `winxos-init` monta correctamente `@winx`, `@winx-apps`, `@var` y `/var/winx/registry/` en el arranque.
- [x] Tabla canónica única + resolver/validador del mapeo NT↔POSIX: `tools/fs/winx-path-map.toml` + `tools/fs/winx_path_map.py` (`--selftest`/`--check`), gate CI `lint.yml` job `path-map`. (2026-06-27)
- [ ] El NT Object Manager (kernel/winx-nt) consume `winx-path-map.toml` como fuente única y pasa el test de integración NT-path-resolver (requiere PE loader, ADR-0019).
- [ ] El WinX Explorer muestra exactamente tres carpetas en la raíz virtual en `es_ES` y `en_US`.
- [ ] `WinxGetDisplayName()` devuelve el nombre correcto para todos los locales definidos en `fs-names.ini`.
- [ ] Una app Win32 que use `SHGetFolderPath(CSIDL_MYDOCUMENTS)` obtiene `C:\Users\<u>\Documents\` y puede leer/escribir en `/home/<u>/Documents/`.
- [ ] `winxos-update` crea un snapshot btrfs antes de aplicar una actualización y puede revertirlo.

---

## Referencias

- [12_FileSystem.md](../12_FileSystem.md) — Especificación detallada del layout
- [02_Sistema_Base.md](../02_Sistema_Base.md) — winxos-init, ntdll, paths NT
- [01_Arquitectura_Kernel.md](../01_Arquitectura_Kernel.md) — NT Object Manager, WinX-NT
- [07_WinXOS_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md) — winxos-pkg, winxos-update
- [ADR-0009](ADR-0009-linux-base-and-winx-nt.md) — Decisión base Linux + WinX-NT
