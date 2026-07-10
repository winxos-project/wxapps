# WinX Plantilla — scaffold `.wxapp`

Punto de partida para una app nativa `.wxapp` con el **WinX Glass Design System**
([`@winxos/ui`](../../README.md)).

## Cómo usar

```sh
# 1. Copia esta carpeta al directorio de apps
cp -r sdk/packages/@winxos/ui/template apps/wxapps/winx-<tu-app>

# 2. Ajusta package.json (name), wxapp.toml (id, display_name, permisos)
# 3. Instala e itera
cd apps/wxapps/winx-<tu-app>
bun install
bun run dev
```

## Qué trae

- `src/main.tsx` — entry point envuelto en `<WinxApp>` (tema + dark/light según SO).
- `src/App.tsx` — pantalla de ejemplo con `AppHeader`, `Panel`, `SectionTitle`,
  `EmptyState`, `StatusChip` e `Icons`. **No** hay colores ni tamaños hardcodeados.
- `wxapp.toml` — manifiesto con permisos AKI vacíos (declara los que uses).
- `tsconfig.json`, `index.html`, `package.json`.

## Regla de oro

Todo el aspecto sale del tema. No escribas `color: '#fff'` ni `fontSize: 11` sueltos:
usa los componentes, las variantes de `Typography` y los tokens. Así el dark/light y
la coherencia visual funcionan solos. Ver la [guía del Design System](../../DESIGN-SYSTEM.md).
