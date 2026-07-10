# ADR-0043: Live ISO Workstation v0.3.0-poc — Integración Tier 4 vía apt + .wxpkg

- **Estado**: aceptado
- **Tier afectado**: 4 (+ ribete Tier 2 para weston.ini)
- **Autores**: @core-team
- **Fecha**: 2026-05-26

## Contexto

Tras cerrar la GUI Live ISO en ADR-0049 (Weston 14 DRM session en VBox VMSVGA+3D,
con xwayland/seatd/firmware no-free), el desktop arrancaba a un panel con un único
launcher (`foot`). El siguiente hito definido por el usuario era convertir esa ISO
en una **workstation real** que ejecutara aplicaciones Tier 4 visibles en el panel
de Weston, como prueba final de la integración cross-tier (Tier 0 kernel → Tier 1
init/pkg → Tier 2 compositor → Tier 4 addons).

Restricciones:

- No introducir telemetría (regla §5 de `PROJECT-GUIDELINES.md`).
- VSCodium no puede instalarse vía apt (no está en Debian trixie con la versión
  pin'd 1.121.03429): debe llegar por el **pipeline `winxos-pkg` propio**, validando
  end-to-end el formato `.wxpkg` firmado con minisign.
- El resto de addons (Firefox, LibreOffice, GIMP, KeePassXC, Syncthing) sí están
  empaquetados en Debian trixie con licencias OSI-aprobadas y sin telemetría
  habilitada por defecto (Firefox-ESR ya viene con telemetry preferences = false
  según el pin del rootfs).
- El paso debe ser idempotente (marcador `.winx-tier4-installed` en `LINUX_WORKDIR`).

## Decisión

Añadir **Paso 4d/9 "Tier 4 — Addons workstation"** a
[toolchain/scripts/build-live-iso.sh](../../toolchain/scripts/build-live-iso.sh)
entre el paso 4c (assets UX) y el paso 5 (initramfs), con dos vías de instalación
diferenciadas según licencia y disponibilidad upstream:

1. **Vía apt (chroot Debian trixie)**, paquetes seleccionados con
   `--no-install-recommends`:
   `firefox-esr`, `keepassxc`, `libreoffice-core`, `libreoffice-writer`,
   `libreoffice-calc`, `gimp`, `syncthing`, `hicolor-icon-theme`.
2. **Vía `.wxpkg` local** para VSCodium (validando pipeline `winxos-pkg` end-to-end):
   `out/addons/vscodium-1.121.03429-x86_64.wxpkg` se extrae con `tar` (capa externa
   firmada con minisign) y el payload `content.tar.zst` se descomprime con `zstd`
   directamente en el rootfs. Como el payload usa layout no-FHS (`codium-root/`
   en la raíz), se relocaliza a `/opt/vscodium/` y se publica símlink
   `/usr/bin/codium → /opt/vscodium/bin/codium`. El `manifest.toml` se copia a
   `/var/lib/winxos-pkg/installed/vscodium.toml` para que `winxos-pkg list` lo vea
   en runtime.

Tras instalar, se **regenera `weston.ini`** del usuario root con un panel que
incluye un `[launcher]` por cada binario que realmente exista en el rootfs
(helper `_add_launcher` que verifica `-x || -L` y cae a icono placeholder
`icon_editor.png` cuando falta el PNG en `hicolor`). Se escribe además
`/var/log/winx/tier4-inventory.txt` con OK/MISS por binario para auditoría
post-boot (chequeo usa `-L || -e` para no dar falso negativo en symlinks
absolutos que apuntan dentro del rootfs).

## Alternativas consideradas

### Alternativa A — Instalar TODOS los addons vía `.wxpkg`
- Pros: pipeline unificado; demuestra `winxos-pkg` masivamente; reproducibilidad
  total bajo nuestro control.
- Contras: requiere reempaquetar Firefox/LibreOffice/GIMP (cientos de MB cada
  uno) antes de cada ISO build; multiplica el tiempo de build sin aportar
  evidencia adicional (un `.wxpkg` ya valida el pipeline).
- Descartada porque: el objetivo del milestone era la **prueba visual** de un
  desktop completo, no recompilar Debian.

### Alternativa B — Empaquetar todo el desktop como un único `.wxpkg` meta
- Pros: un solo artefacto firmado.
- Contras: rompe el modelo `.wxpkg` (un paquete = una app); convierte la ISO en
  un blob monolítico difícil de auditar; oculta qué viene de Debian vs de
  WinX.
- Descartada porque: contradice la separación de tiers (los addons OSI de
  Debian no son código WinX) y dificulta el `apt upgrade` futuro dentro de la
  ISO instalada en disco.

### Alternativa C — Esperar a Phase 11 (workstation full repro) para integrar Tier 4
- Pros: alinea con el plan de paridad ARM64 + repro builds.
- Contras: el usuario necesita la prueba visual **ahora** para validar que
  Tier 0+1+2+4 funcionan juntos antes de invertir en ARM64.
- Descartada porque: bloquea el feedback loop visual y retrasa la confianza
  en la pila.

## Consecuencias

### Positivas

- ISO `winx-live_0.3.0-poc_x86_64.iso` (2.26 GB, SHA256
  `8ab9dad72d395eee71543d9c09a49b5250d7909d8197ec53a01bd7932060daa0`,
  2026-05-26 16:17 UTC) arranca a Weston con **9 launchers** visibles:
  foot, winxos-settings, winx-explorer, firefox-esr, keepassxc, libreoffice,
  gimp, syncthing, codium.
- Pipeline `winxos-pkg` validado end-to-end en una ISO real (no solo en CI):
  un `.wxpkg` firmado con minisign se extrae correctamente, se relocaliza
  a FHS y queda registrado en `/var/lib/winxos-pkg/installed/`.
- Captura de pantalla VBox (gui-probe7-163409/shot-t135.png) confirma
  visualmente la integración Tier 0→1→2→4.
- Paso idempotente: re-ejecutar con `--skip-packages` + marker presente
  salta el apt+wxpkg sin rehacer trabajo.

### Negativas / riesgos

- VSCodium 1.121.03429 queda pin'd al `.wxpkg` específico del repo; updates
  requieren regenerar el `.wxpkg` (proceso ya automatizado por
  `toolchain/scripts/repackage-vscodium.sh`).
- El payload de VSCodium usa layout `codium-root/` no-FHS; la relocación a
  `/opt/vscodium/` es código específico del paso 4d (no generalizable a otros
  `.wxpkg` con layout distinto). Cuando aparezca el segundo addon con layout
  no-FHS habrá que extraer un helper genérico.
- ISO crece de ~0.7 GB (solo desktop) a 2.26 GB. Aceptable para el POC; el
  perfil "minimal" sin Tier 4 sigue disponible para boot de rescate.
- Firefox-ESR + LibreOffice + GIMP traen muchas dependencias apt (qt5libs,
  gtk2/3, etc.) que aumentan superficie de ataque. Mitigación: el firewall
  por defecto sigue siendo deny-all egress (regla §5).

### Acciones derivadas

- [x] Paso 4d implementado en build-live-iso.sh.
- [x] Inventory check corregido (`-L || -e`) para no reportar falso MISS en
      symlinks absolutos.
- [x] Captura VBox probe7 archivada en
      `out/winx-live-poc/gui-probe7-163409/shot-t{45,75,105,135}.png`.
- [ ] Probar arranque desde USB en hardware x86_64 real (Phase 11).
- [ ] Extender weston.ini con `[shell] panel-position=bottom` + sorted launchers
      cuando se introduzca el panel "WinX" custom (Phase 7.5b).
- [ ] Documentar el patrón `codium-root` → `/opt/<pkg>/` en `winxos-pkg` SDK
      cuando aparezca el segundo addon con layout no-FHS.

## Verificación

- Build reproducible: `sudo bash toolchain/scripts/build-live-iso.sh --version 0.3.0-poc --skip-packages`
  produce ISO de 2.26 GB con SHA256 estable (a verificar en runner secundario
  en Phase 12).
- Inventario embebido: `/var/log/winx/tier4-inventory.txt` debe listar 9 entradas
  OK tras boot.
- VBox acceptance: VMSVGA + VRAM 128 + `--accelerate3d on` + 2048 MB → panel
  Weston con 9 launchers tras ~120 s (ver
  `out/winx-live-poc/gui-probe7-163409/shot-t135.png`).
- `winxos-pkg list` dentro de la ISO debe incluir `vscodium 1.121.03429`.
