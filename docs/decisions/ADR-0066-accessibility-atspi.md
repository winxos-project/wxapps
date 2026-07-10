# ADR-0066: Accesibilidad — AT-SPI2, alto contraste, escalado y reduce-motion

- **Estado**: aceptado
- **Tier afectado**: transversal (panel, apps Tier 2/3, compositor)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-16
- **Documentos relacionados**:
  [ADR-0033](ADR-0033-glass-design-system.md),
  [ADR-0026](ADR-0026-tier2-compositor-wlroots-greenfield.md),
  [ADR-0061](ADR-0061-winx-shell-experience.md),
  [ADR-0067](ADR-0067-i18n-es-en-fr.md),
  [ROADMAP-ExperienciaWINXOS.md §EXP-7](../../archivo/docs/ROADMAP-ExperienciaWINXOS.md)

---

## Contexto

El backlog pedía "accesibilidad avanzada" (`aria-live`, alto contraste, fuente grande, lector de
pantalla). En el escritorio nativo el estándar no es ARIA del navegador sino **AT-SPI2** sobre
D-Bus. AT-SPI2 ya figuraba como pendiente en la Fase 3 del roadmap general.

## Decisión

1. Las apps Tier 2/3 exponen su árbol de accesibilidad por **AT-SPI2** (los roles ARIA de MUI se
   puentean a AT-SPI vía el toolkit/WebKitGTK del WebView).
2. **Lector de pantalla**: se integra **Orca** (OSI) como opción; el **compositor** expone foco y
   `wlr-foreign-toplevel` para enumerar ventanas. Evaluar Orca antes de escribir un lector propio
   (ponytail).
3. **Tema alto contraste** en `@winxos/ui` ([ADR-0033]) + toggle; honra
   `org.freedesktop.appearance contrast`.
4. **Escalado** de fuente/UI global (1.0–2.0) propagado a panel y apps.
5. Navegación 100 % por teclado con focus-ring visible; objetivo **WCAG 2.1 AA**.
6. `reduce-motion` / `reduce-transparency` desactivan blur y animaciones glass.

## Consecuencias

**Positivas**: accesibilidad estándar del ecosistema Linux; reaprovecha Orca y AT-SPI; mejora
usabilidad general.
**Negativas / a gestionar**: el puente ARIA→AT-SPI a través del WebView debe validarse; alto
contraste obliga a revisar tokens del Glass Design System.

## Referencias

AT-SPI2 (D-Bus), Orca, `wlr-foreign-toplevel-management`, `org.freedesktop.appearance`, WCAG 2.1.
