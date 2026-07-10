# ADR-0068: Correo y Calendario como addons Tier 4 con red opt-in (deny-all)

- **Estado**: aceptado
- **Tier afectado**: 4 (addons `.wxpkg`)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-16
- **Documentos relacionados**:
  [ADR-0003](ADR-0003-privacy-by-design.md),
  [ADR-0004](ADR-0004-license-and-osi-only-dependencies.md),
  [ADR-0043](ADR-0043-live-iso-workstation-tier4.md),
  [ADR-0058](ADR-0058-hosts-segmented-bundles.md),
  [ROADMAP-ExperienciaWINXOS.md §EXP-9](../../archivo/docs/ROADMAP-ExperienciaWINXOS.md)

---

## Contexto

El backlog incluía "app de correo (IMAP/SMTP)" y "app de calendario (CalDAV/local)". Son apps de
productividad que requieren red — incompatibles con la ISO base de privacidad por defecto si se
incluyeran activadas. Se entregan como **addons Tier 4** ([ADR-0043]), fuera de la ISO base.

## Decisión

1. `winx-mail` y `winx-calendar` son **addons Tier 4** (`.wxpkg` firmados, [ADR-0058]); **no**
   forman parte de la ISO base.
2. **Red opt-in por cuenta** bajo deny-all (ADR-0003): sin precarga de remotos, credenciales en
   keyring cifrado, HTML de correo en sandbox con **remotos bloqueados por defecto** (anti-
   tracking).
3. Reutilizar motores OSI (p. ej. librería IMAP/SMTP en Rust; iCalendar local + CalDAV opcional)
   antes de implementar protocolo propio (ponytail).
4. UI React+MUI Glass; integración con notificaciones (OS-4.3), badges de dock (OS-1.3) y DnD de
   adjuntos ([ADR-0062]). El popover de calendario del reloj de la TopBar lee el almacén local de
   `winx-calendar`.

## Consecuencias

**Positivas**: productividad sin comprometer la privacidad de la base; instalables/desinstalables
desde el Store.
**Negativas / a gestionar**: superficie de seguridad de red — auditar el sandbox HTML y el manejo
de credenciales; el usuario debe entender el opt-in.

## Referencias

IMAP/SMTP, CalDAV, iCalendar (RFC 5545), keyring del sistema.
