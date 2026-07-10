# ADR-0020: Estrategia de fork de DLLs Win32 (kernel32, user32, gdi32, advapi32) desde Wine

- **Estado**: aceptado (aprobación humana 2026-05-29, §8.3)
- **Tier afectado**: 1
- **Autores**: @core-team
- **Fecha**: 2026-05-20

## Contexto

Tras decidir el patrón *fork-and-graft* para `ntdll` (ADR-0019), el resto
de DLLs Win32 (`kernel32`, `user32`, `gdi32`, `advapi32`, `shell32`,
`comdlg32`, `comctl32`, `ole32`, `oleaut32`, `ws2_32`, `winmm`, `mpr`) sigue
una decisión análoga. Estas DLLs son la API pública Win32 que ven las
aplicaciones; reescribirlas greenfield costaría años y rompería el
ecosistema.

A diferencia de `ntdll` (que ataca syscalls directamente y por tanto debe
sustituir su capa Unix), las DLLs Win32 **no** hacen syscalls — delegan en
`ntdll`. Por tanto el fork upstream se mantiene **prácticamente intacto**,
con cambios WinX limitados a:

- adaptación de paths POSIX↔NT (resueltos a través del mapper Tier 1),
- ganchos para JarWinX Shell (Tier 3) donde aplique (p. ej. `MessageBoxW`
  con sugerencias IA),
- eliminación de telemetría Windows (las builds Wine ya están limpias).

## Decisión

1. **Fork-and-graft** de cada DLL desde `wine/dlls/<dll>/` siguiendo
   exactamente el mismo layout que ADR-0019:
   ```
   subsystems/<dll>/
   ├── upstream/   (subtree de wine/dlls/<dll>)
   ├── winx/       (extensiones MIT-licensed)
   ├── patches/    (parches WinX)
   └── tests/      (smoke tests propios; Wine winetest reusable)
   ```
2. **Lista canónica v1.0** de DLLs forkeadas (`subsystems/`):
   - `kernel32` — APIs de proceso/hilo/fichero/memoria/console.
   - `user32` — ventanas, mensajes, input.
   - `gdi32` — gráficos básicos.
   - `advapi32` — registry, servicios, criptografía.
   - `shell32` — shell namespace, COM shell.
   - `ws2_32` — Winsock 2.
   - `winmm` — multimedia (audio in/out, timers).
   - `ole32` + `oleaut32` — COM/OLE.
   - `comctl32` + `comdlg32` — controles comunes y diálogos.
   - `msvcrt` — runtime C de Microsoft (fork Wine, no glibc).
3. **Licencia**: archivos `upstream/` permanecen LGPL 2.1. Archivos
   `winx/` y `patches/` son **MIT** (no LGPL como en `ntdll`) porque no
   se enlazan estáticamente — son trampolines o init code separado.
4. **Sync upstream**: ADR-0005. Cada DLL se resincroniza ≥1× por release
   contra `wine-11.x` (baseline migrada de wine-9.x per ADR-0022). Política de divergencia: minimizar parches; cuando
   un parche WinX deje de aplicar limpiamente, refactorizarlo o
   upstreamearlo a Wine.
5. **No incluidas en v1.0** (entran post-1.0):
   - `d3d9`/`d3d10`/`d3d11`/`d3d12` — delegado a DXVK + vkd3d-proton
     (ADR pendiente sobre stack 3D).
   - `wined3d` — idem.
   - `dwrite`/`d2d1` — post-1.0.
   - `mf`/`mfreadwrite`/`mfplat` — post-1.0 (Media Foundation).
6. **CI**: cada DLL forkeada debe ejecutar el subset relevante de
   `winetest <dll>` en QEMU x86_64 y aarch64 con `0 failures`.

## Alternativas consideradas

### Alternativa A — Reescribir todas las DLLs en Rust greenfield
- Pros: licencia MIT homogénea; sin LGPL.
- Contras: 5–10 años de trabajo; cobertura Win32 incompleta.
- Descartada: incompatible con timeline v1.0.

### Alternativa B — Linkear `libwine.so` y exponer DLLs como wrappers
- Pros: sin fork; sync gratis.
- Contras: imposible controlar paths NT, registry y namespace WinX.
- Descartada: misma razón que ADR-0019.

### Alternativa C — Fork ReactOS DLLs
- Pros: ya escritas contra NT real.
- Contras: cobertura API antigua; aarch64 inexistente; menos tests.
- Descartada: Wine cubre más superficie y soporta ambas arch.

## Consecuencias

### Positivas
- Reutiliza 20 años de implementación Win32 de Wine.
- Cobertura `winetest` heredada.
- Aarch64 funcional desde día uno.
- Compatibilidad ABI Win32 garantizada por la línea base Wine.

### Negativas / riesgos
- LGPL 2.1 en cada DLL → enlace dinámico obligatorio (alineado).
- Cada DLL es un fork más que mantener (≥10 DLLs en v1.0).
- Riesgo de divergencia con Wine si los parches WinX crecen.

### Acciones derivadas

- [ ] Crear scaffold para `kernel32`, `user32`, `gdi32`, `advapi32`,
      `shell32`, `ws2_32`, `winmm`, `ole32`, `oleaut32`, `comctl32`,
      `comdlg32`, `msvcrt` (mismo layout que `ntdll`).
- [ ] Importar `wine/dlls/<dll>/` como subtree tras revisión humana.
- [ ] Job CI `winetest-<dll>-<arch>` por cada DLL en lista v1.0.
- [ ] ADR-0047 (futuro) — stack 3D (DXVK/vkd3d-proton).
- [ ] ADR-0026 (futuro) — Media Foundation.

## Verificación

- `winetest <dll>` en QEMU x86_64 y aarch64: 0 failures críticos.
- Auditoría licencias: `upstream/` LGPL intacto, `winx/` MIT.
- CI bloquea merge si una DLL forkeada introduce egress de red no
  whitelisted.

## Referencias

- Documentos: [02_Sistema_Base.md](../02_Sistema_Base.md),
  [04_Aplicaciones_Addons.md](../04_Aplicaciones_Addons.md),
  [06_Fuentes_OSS.md](../06_Fuentes_OSS.md)
- ADRs relacionados: ADR-0009, ADR-0004, ADR-0005, ADR-0021, ADR-0019, ADR-0022
- Upstream: <https://gitlab.winehq.org/wine/wine/-/tree/wine-11.0/dlls>
