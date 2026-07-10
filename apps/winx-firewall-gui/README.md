<!--
SPDX-License-Identifier: MIT
Copyright (c) 2026 WinX OS Project Contributors
-->

# winx-firewall-gui

**Tier 3 — WinX Firewall GUI** (gestor de reglas nftables).

Reescritura **React 18 + MUI v6 + TypeScript** sobre `winx-jr` + WPE WebKit,
shell compartido `@winx/shell` (ver
[ADR-0036](../../docs/decisions/ADR-0036-firewall-gui-react-mui.md)). Sustituye
la implementación Qt6 archivada en
[`archivo/legacy-qt6-stubs/winx-firewall-gui/`](../../archivo/legacy-qt6-stubs/winx-firewall-gui/).

## Qué hace

- Muestra las reglas del **chain OUTPUT** de la tabla `inet winx`.
- WinX impone una política **deny-all OUTPUT** por defecto (requisito de
  privacidad). El indicador de cabecera lo refleja en verde (candado).
- Permite **autorizar salidas** (añadir reglas ACCEPT) y revocarlas.
- Cambiar la política a permisiva requiere confirmación destructiva explícita.

## Arquitectura

| Capa   | Componente                                  | Notas                                  |
| ------ | ------------------------------------------- | -------------------------------------- |
| Tier 3 | `winx-firewall-gui` (esta app)              | React + MUI sobre `winx-jr`            |
| SDK    | `@winx/desktop/firewall`                    | Puente JSON-RPC al host (`nft`)        |
| Tier 3 | `winx-firewall.service` (systemd)           | `subsystems/services/src/builtin/winx_firewall.rs` |
| Tier 0 | Linux netfilter / nftables                  | Enforcement a nivel kernel             |

El host `winx-jr` ejecuta `nft(8)` con elevación `pkexec` al recibir las
llamadas `firewall.status|add|remove|policy`. Sin backend (dev/CI) el puente
mock devuelve la regla `DROP` por defecto.

## Desarrollo

```bash
cd apps/winx-firewall-gui
bun install        # desde el root del workspace (apps/)
bun run dev        # hot-reload
bun run typecheck  # tsc --noEmit
bun run lint       # biome
bun test           # tests de la lógica de presentación
```

## UX (política 2026-05-28)

- Ventana siempre, botón cerrar visible (TitleBar de `@winx/shell`).
- Menú contextual (clic derecho) sobre cada regla: Eliminar, Copiar destino.
- Tooltips en todos los botones-icono.
- i18n es_ES / en_US, tema claro/oscuro/alto contraste, paleta de comandos.

## UAT-03 check

Lanzar `winx-firewall-gui`, verificar que la regla `DROP` por defecto del
chain OUTPUT aparece listada y el indicador muestra «deny-all».

## Tabla nftables por defecto (creada por `winx-firewall.service`)

```nft
table inet winx {
    chain output {
        type filter hook output priority 0; policy drop;
        # Las reglas de whitelist añadidas por la GUI aparecen aquí
    }
}
```
