# Spec — Tier 3: WinX Firewall GUI

> **Estado**: borrador v0.1
> **Tier**: 3
> **Owner**: maintainers seguridad

---

## 1. Identidad

- Nombre: `winx-firewall-gui` (kebab) · `WinX Firewall` (UI) · `winx_firewall_gui` (código).
- Lenguaje: React 18 + MUI v6 + TypeScript (strict) sobre `winx-jr` + WebView WPE. Ver [ADR-0028](../decisions/ADR-0028-tier2-ui-toolkit-react-mui.md). Nota: existe una implementación previa C++20 + Qt6 en `apps/winx-firewall-gui/` que será migrada a React+MUI en una iteración posterior.
- Base: propio sobre **nftables** (backend Tier 1, servicio `WinXFirewall`).
- Licencia: MIT.

## 2. Responsabilidades

- UI para gestionar reglas firewall (servicio Tier 1 `WinXFirewall` que opera `nftables`).
- Modos: básico (apps allow/deny), avanzado (reglas custom).
- **Default deny-all egress** (ADR-0003); el usuario aprueba conexiones.
- Notificaciones de intentos bloqueados.
- **No**: VPN, IDS, DPI (esos serán addons Tier 4).

## 3. Interfaces

| Interfaz | ABI |
|---|---|
| D-Bus `org.winx.Firewall` (list rules, add/remove rule, query app) | estable v1 |
| Backend talks to: servicio Tier 1 `WinXFirewall` vía socket privado | privado |
| CLI `winx-firewall list|allow|deny <app|rule>` | estable v1 |

## 4. Dependencias

- Runtime: `winx-jr` + WPE WebKit, servicio Tier 1 `WinXFirewall` activo.
- Build: `winx-devkit-userspace` (bun + winx-jr).

## 5. Configuración

- `/etc/winx/firewall/rules.d/*.toml` — reglas declarativas.
- `~/.config/winx/firewall.toml` — preferencias UI.

## 6. Privacidad y seguridad

- Sin red propio.
- Cambios de reglas auditados en EventLog.
- Cambios privilegiados → autenticación polkit-like.
- Sin telemetría.

## 7. Empaquetado

- `.wxpkg`: `winx-firewall-gui`.
- Multi-arch.

## 8. Tests

- Smoke: allow regla → tráfico pasa; deny → bloqueado.
- Persistencia tras reboot.
- Default deny-all validado en suite egress audit.

## 9. Métricas

| Métrica | v1.0 |
|---|---|
| Tiempo apply regla nueva | <50 ms |
| RAM resident UI | <60 MB |

## 10. Gaps

- F3.1: Integración con notificaciones (toast cuando se bloquea conexión) — v0.5.
- F3.2: Perfiles (home/work/public) — v1.0.
- F3.3: Importar/exportar reglas — v1.0.

## 11. Referencias

- [../03_Desktop_y_Servicios.md](../03_Desktop_y_Servicios.md) §3.
- [../decisions/ADR-0003-privacy-by-design.md](../decisions/ADR-0003-privacy-by-design.md).
- [tier1-system-base.md §7 (services.exe)](tier1-system-base.md) — servicio backend `WinXFirewall`.

---

**Última actualización**: 2026-06-24 (rev. coherencia rc12)
