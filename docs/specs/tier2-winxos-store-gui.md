# Spec — winxos-store-gui (GUI de la Store)

> **Estado**: aceptado (impl., rc12) · **Tier**: 2 · **Owner**: equipo store
> **Documento arquitectónico**: [../07_WinX_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md)
> **Última actualización**: 2026-06-24 (rev. coherencia rc12)

## 1. Identidad
- Nombre canónico: `winxos-store-gui` (*WinX Store*) — front-end gráfico del cliente Store.
- App **`.wxapp`** React 18 + MUI v6 sobre `winx-jr`, Glass ([ADR-0033](../decisions/ADR-0033-glass-design-system.md)).
- Licencia MIT. Ubicación: `apps/winxos-store-gui/`. Backend cliente: `winxos-store` (Tier 1/3); servidor: [infra-store-server.md](infra-store-server.md).

## 2. Responsabilidades
- Explorar el catálogo, ver fichas de app, instalar/actualizar/eliminar paquetes `.wxpkg` (delegando en `winxos-pkg`/`winxos-store`).
- Mostrar permisos AKI declarados por cada app **antes** de instalar (transparencia de capacidades).
- **No hace**: resolución de dependencias ni verificación de firma (las hace `winxos-pkg`); la GUI solo orquesta y muestra.

## 3. Interfaces públicas
- Consume la **OpenAPI Store v1** (`store.winxos.eu`) a través del daemon local, no directamente (firewall deny-all: solo el daemon Store tiene la excepción de red).
- IPC local con `winxos-store` (instalación/estado). ABI: consume contrato congelado [openapi/store.v1.yaml](../../openapi/store.v1.yaml).

## 4. Dependencias
- Runtime: `winx-jr`, `@winxos/ui`, `@winxos/aki`, cliente `winxos-store`.
- Build: `winx-devkit-apps`.

## 5. Configuración
- `~/.config/winx/store/` (vista, ordenación). Endpoints y claves en config del daemon `winxos-store`, no en la GUI.

## 6. Privacidad y seguridad
- Telemetría: **cero**. La GUI **no** abre red directamente; todo pasa por el daemon Store (única excepción al deny-all, [ADR-0044](../decisions/ADR-0044-store-and-update-server.md)/[ADR-0058](../decisions/ADR-0058-hosts-segmented-bundles.md)).
- Verificación de firma minisign y hash reproducible la realiza `winxos-pkg`; la GUI muestra el resultado.

## 7. Empaquetado y build
- `.wxapp` → `.wxpkg` firmado, hash reproducible, multi-arch.

## 8. Tests
- Unitarios de render de fichas/permisos; integración mock contra `store.v1.yaml`; smoke QEMU (instala app de prueba).

## 9. Métricas de éxito
- Listado del catálogo < 500 ms (caché local); instalación visible con progreso; cero red fuera de `*.winxos.eu`.

## 10. Gaps / roadmap
- v1.0: explorar/instalar/actualizar + panel de permisos. v1.x: reseñas locales, colecciones, recomendaciones de JarWinX (locales).

## 11. Referencias
- [07_WinX_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md), [infra-store-server.md](infra-store-server.md), [wxpkg-format.md](wxpkg-format.md), [ADR-0044](../decisions/ADR-0044-store-and-update-server.md).
