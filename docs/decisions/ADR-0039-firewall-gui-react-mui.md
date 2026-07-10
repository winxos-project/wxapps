<!--
SPDX-License-Identifier: MIT
Copyright (c) 2026 WinX OS Project Contributors
-->

# ADR-0039: Migración de `winx-firewall-gui` a React 18 + MUI v6

- Estado: aceptado
- Tier afectado: 3 (superficie GUI Tier 3; backend nftables sigue en Tier 0/Tier 3)
- Autores: @core-team
- Fecha: 2026-05-31
- Supersede (parcialmente): elección de toolkit Qt6 en [docs/specs/tier3-winx-firewall-gui.md](../specs/tier3-winx-firewall-gui.md)
- Relacionado: [ADR-0028](ADR-0028-tier2-ui-toolkit-react-mui.md), [ADR-0029](ADR-0029-winx-panel-react-mui.md), [ADR-0030](ADR-0030-jarwinx-files-react-mui.md)

## Contexto

`winx-firewall-gui` era la **última** superficie gráfica del proyecto escrita
en Qt6/C++ (`src/main.cpp`, `src/mainwindow.{cpp,h}`, `src/nftables.{cpp,h}`,
`src/main_stub.cpp` + `CMakeLists.txt`). El resto de Tier 2 y la superficie
visible de Tier 3 ya se unificaron en **React 18 + MUI v6 + TypeScript** sobre
`winx-jr` + WPE WebKit (ADR-0028/0033/0034): `winxos-settings`, `jarwinx-files`,
`winx-panel`, `winx-launcher`, `winx-taskmgr`, `winx-welcome`.

Mantener un único componente en Qt6 implicaba:

- Una toolchain extra (Qt6 + CMake) sólo para esta app, contra el objetivo de
  toolkit único de ADR-0028.
- Imposibilidad de consumir `@winxos/shell` (TitleBar con cierre siempre visible,
  i18n es_ES/en_US, paleta de comandos, tema canónico, política UX 2026-05-28).
- Iconografía y tokens de tema divergentes respecto al retrofit UX de Fase 7.5.

La lógica de negocio (parseo `nft -j`, alta/baja de reglas, elevación `pkexec`)
es pequeña y portable; el coste de migrarla es bajo.

## Decisión

1. Reescribir `apps/winx-firewall-gui/` en React 18 + MUI v6 + TypeScript
   estricto sobre el shell compartido `@winxos/shell`, igual que el resto de
   Tier 2/3.
2. Mover el acceso a nftables al SDK como módulo **`@winxos/desktop/firewall`**
   (`firewall.ts`), exponiendo un puente JSON-RPC al host (`firewall.list`,
   `firewall.add`, `firewall.remove`, `firewall.policy`). El host `winx-jr`
   ejecuta `nft(8)` con elevación `pkexec`, reemplazando `QProcess`.
3. Archivar las fuentes Qt6 en
   `archivo/legacy-qt6-stubs/winx-firewall-gui/` como referencia histórica
   (no se compilan, no entran en la ISO, no evolucionan), siguiendo el
   precedente de `winxos-settings` y `winx-explorer`.
4. El backend de enforcement (`winx-firewall.service`,
   `subsystems/services/src/builtin/winx_firewall.rs`) y la política
   **deny-all OUTPUT** por defecto (requisito de privacidad §5 de las
   instrucciones) **no cambian**.

## Consecuencias

### Positivas

- Toolkit Tier 2/3 100 % unificado (cero Qt6/CMake en `apps/`).
- La GUI obtiene gratis: cierre/min/max siempre visibles, i18n, paleta de
  comandos, tema claro/oscuro/alto-contraste, tooltips, menú contextual
  (política UX 2026-05-28).
- Alineada con el retrofit UX de Fase 7.5 (iconos FA + tokens del tema).
- La lógica nftables vive en el SDK y es reutilizable por Settings → Red.

### Negativas / Riesgos

- La elevación pasa de `QProcess`+`pkexec` directo a un puente del host
  `winx-jr`. El host debe declarar el permiso `spawn:["pkexec","nft"]` en el
  manifest y validarlo. Mitigación: el manifest restringe `firewall.*` a las
  operaciones cableadas; el host nunca pasa argumentos arbitrarios a `nft`.
- Sin micrófono/CI Qt6, el stub `main_stub.cpp` desaparece; el modo sin
  backend se cubre con el mock determinista del `__winxBridge` (igual que el
  resto de apps), devolviendo la regla `DROP` por defecto.

### Neutras

- `docs/specs/tier3-winx-firewall-gui.md` se actualizará para reflejar el
  toolkit React+MUI en una pasada de consistencia documental posterior.
