# WinX Sync Daemon (`winx-syncd`)

> **Estado**: 🟡 funcional (merge + UI) · **Tier**: 3 (daemon + frontend `.wxapp`)
> **Stack**: 🟢 `.wxapp` React 18 + MUI v6 (winx-jr) · Glass Design System
> **ADR**: [ADR-0070](../../../docs/decisions/ADR-0070-experience-sync.md)

Sincroniza el **perfil de experiencia** del escritorio (tema, dock, locale,
wallpaper, audio…) entre los dispositivos del usuario, con resolución de
conflictos determinista. Pensado para emparejarse vía JarWinX Mesh (P2P intra-LAN,
sin servidor central).

## Qué hace
- **Perfil de experiencia**: campos versionados con timestamp por campo —
  [`src/profile.ts`](src/profile.ts) (`ExperienceProfile`, `setField`,
  `KNOWN_FIELDS`, `migrate`).
- **Merge last-writer-wins por campo** — [`src/merge.ts`](src/merge.ts): para cada
  campo gana el de mayor timestamp; empate con valores distintos = **conflicto**,
  se conserva el local de forma determinista y se reporta. Puro y testeable
  ([`tests/sync.test.ts`](tests/sync.test.ts)).
- **UI**: tabla local/remoto/fusionado con marca de conflictos (`@winx/ui`).

## Integración / bridges
- Transporte P2P vía **JarWinX Mesh** (descubrimiento mDNS, mTLS+Noise diferido).
- `ntreg`/`theme`/`fs` para leer y aplicar el perfil al SO.

## Estado y pendientes
- [x] Modelo de perfil + merge LWW por campo + reporte de conflictos + tests.
- [x] UI de inspección (local vs remoto vs fusionado).
- [ ] Daemon real: aplicar el perfil fusionado al SO (theme/dock/locale…).
- [ ] Emparejamiento y transporte sobre JarWinX Mesh (hoy: demo en memoria).
- [ ] Cifrado en reposo del perfil + auditoría de cambios.
- [ ] UI de resolución manual de conflictos.

## Estructura
`src/main.tsx` · `src/App.tsx` (UI) · `src/profile.ts` · `src/merge.ts` ·
`tests/sync.test.ts` · `manifest.toml`.

## Build
`bun run build-wxapps.ts winx-syncd` · tests: `bun test tests/`.
