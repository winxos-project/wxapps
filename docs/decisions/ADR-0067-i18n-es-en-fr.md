# ADR-0067: Internacionalización ES/EN/FR — catálogos `@winxos/shell` y CI `i18n-check`

- **Estado**: aceptado
- **Tier afectado**: transversal (panel + apps Tier 2/3 + `@winxos/shell`)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-16
- **Documentos relacionados**:
  [ADR-0003](ADR-0003-privacy-by-design.md),
  [ADR-0004](ADR-0004-license-and-osi-only-dependencies.md),
  [ADR-0061](ADR-0061-winx-shell-experience.md),
  [ROADMAP-ExperienciaWINXOS.md §EXP-8](../../archivo/docs/ROADMAP-ExperienciaWINXOS.md)

---

## Contexto

El backlog pedía i18n ES/EN/FR con `i18next` + JSON. Pero ya existe infraestructura propia:
`intelligence.wxapp` trae i18n ligera (M7, ES por defecto + EN/FR) y `winx-panel/src/i18n.ts`
tiene el catálogo ES (`Catalog` de `@winxos/shell`). Añadir `i18next` sería duplicar (ponytail).

## Decisión

1. **Reutilizar** la infra de catálogos `@winxos/shell` y la i18n de M7. **No** se añade
   `i18next`.
2. Español (`es_ES`) es el idioma **R0 por defecto**; EN y FR son idiomas de primera clase.
   Fallback siempre a ES.
3. Todas las cadenas de `winx-panel` y de los apps Tier 2/3 se extraen a claves de catálogo (sin
   texto hard-codeado).
4. Selector de idioma en Configuración + detección de `LANG`/locale del sistema. Formato regional
   (fechas/horas/números) vía `Intl`, incluido el reloj/calendario de la TopBar.
5. Layouts de teclado físico y OSK ([ADR-0063]) por idioma. RTL no soportado en v1 pero el layout
   no debe romperse.
6. **CI `i18n-check`**: falla si hay clave sin traducir en EN/FR o cadena suelta.
7. **Privacidad**: ninguna traducción usa servicios de red (ADR-0003).

## Consecuencias

**Positivas**: una sola infra i18n en todo el sistema; cobertura garantizada por CI.
**Negativas / a gestionar**: coste de mantener tres catálogos sincronizados — mitigado por CI.

## Referencias

`@winxos/shell` `Catalog`, `Intl`, i18n ligera M7 (`intelligence.wxapp`).
