# ADR-0030: jarwinx-files — explorador de archivos en React + MUI

- **Estado**: aceptado
- **Tier afectado**: 2 (Desktop)
- **Autores**: @core-team
- **Fecha**: 2026-05-26

## Contexto

[ROADMAP-UX §3](../../archivo/ROADMAP-UX.md) define **Files** (`jarwinx-files`) como
el explorador gráfico de WinX: navegación POSIX + rutas NT virtuales,
sidebar con secciones (Acceso rápido, Este equipo, WinX, Aplicaciones,
Red, Papelera), tabs, vista previa, integración con `.wxpkg` y `.wxapp`.

[apps/README.md](../../apps/README.md) listaba originalmente `jarwinx-files/`
como "fork de Files Community" (Win32/UWP). [ADR-0028](ADR-0028-tier2-ui-toolkit-react-mui.md)
acaba de fijar React + MUI como toolkit Tier 2, lo que cierra esa opción.

## Decisión

`apps/jarwinx-files/` es una app React 18 + MUI v6 + TypeScript estricto,
ejecutada por `winx-jr` en un host WPE WebKit estándar (ventana normal,
no layer-shell).

Estructura:

```
apps/jarwinx-files/
├── package.json
├── tsconfig.json
├── biome.json
├── manifest.toml          # permisos winx-jr (fs, pkg, aki, clipboard)
├── jarwinx-files.desktop
├── icons/
│   └── files.svg          # → hicolor/<size>/apps/files.png en install
├── src/
│   ├── main.tsx           # bootstrap React + MUI ThemeProvider
│   ├── App.tsx            # layout 3 paneles (sidebar | tabs | preview)
│   ├── theme.ts           # tokens WinX → MUI createTheme
│   ├── fs/
│   │   ├── index.ts       # FsAdapter (POSIX + NT virtual mapper)
│   │   ├── posix.ts
│   │   ├── ntmap.ts       # WinX:\... → /opt/... vía libwinxnt
│   │   └── trash.ts       # XDG Trash
│   ├── components/
│   │   ├── Sidebar.tsx
│   │   ├── LocationBar.tsx
│   │   ├── FileGrid.tsx
│   │   ├── FileList.tsx
│   │   ├── TabBar.tsx
│   │   ├── PreviewPane.tsx
│   │   └── ContextMenu.tsx
│   ├── routes/
│   │   ├── home.tsx
│   │   ├── apps.tsx       # espejo del App Launcher
│   │   ├── trash.tsx
│   │   ├── store.tsx      # winx://store/installed
│   │   └── registry.tsx   # WinX Registry viewer (read-only)
│   ├── search/
│   │   └── index.ts       # backend tracker3 o fallback ripgrep
│   └── shortcuts.ts       # Ctrl+T, Alt+←/→, F2, Supr, Ctrl+L, …
└── tests/
    └── fs.test.ts
```

Backend de filesystem:

- `fs/posix.ts`: wrapper sobre `node:fs/promises` del SDK winx-jr.
- `fs/ntmap.ts`: resolución `WinX:\…` ↔ POSIX consumiendo libwinxnt
  (vía `@winxos/desktop`). Documenta el namespace según
  [docs/12_FileSystem.md](../12_FileSystem.md).
- `fs/trash.ts`: implementación XDG Trash (`~/.local/share/Trash/{files,info}/`).

Indexado y búsqueda:

- Por defecto **sin** indexar `/home` (privacidad). El usuario activa
  carpetas en Settings → Aplicaciones → Files.
- Backend preferente: `tracker3` (SPARQL). Fallback: scan paralelo con
  `ripgrep` lanzado desde el SDK.

Integración con paquetes:

- Doble click en `*.wxpkg` → invoca `winxos-store` en modo
  "instalar paquete local".
- Doble click en `*.wxapp` → invoca `winx-jr run --sandbox`.
- Overlay de firma minisign sobre el icono del archivo.

## Alternativas consideradas

### Alt A — Port de Files Community (Win32/UWP) a Linux/Wayland
- Pros: UX Windows familiar, comunidad activa.
- Contras: arrastra WinUI 3 (no portable), telemetría histórica, refactor
  masivo de backend; incompatible con [ADR-0028](ADR-0028-tier2-ui-toolkit-react-mui.md).
- Descartada.

### Alt B — Greenfield Qt6 (línea original ADR-0028)
- Superada por [ADR-0028](ADR-0028-tier2-ui-toolkit-react-mui.md).
- Descartada.

### Alt C — Reutilizar Nautilus / Dolphin con rebrand
- Pros: madurez funcional.
- Contras: arrastran GLib/KF6 y paradigmas no-WinX (no entienden rutas NT
  virtuales); rebrand profundo dudoso legalmente y operativamente caro.
- Descartada.

## Consecuencias

### Positivas

- Mismo stack UI que el resto de Tier 2; reutiliza componentes MUI
  comunes (DataGrid, TreeView, Breadcrumbs, etc.).
- `FsAdapter` testeable en isolation (mock POSIX + mock libwinxnt).
- Sidebar "Aplicaciones" comparte índice con `winx-launcher` (mismo
  cache `~/.cache/winx-launcher/index.json`), evita duplicar enumeración.

### Negativas / riesgos

- MUI DataGrid Community no incluye virtual scrolling avanzado; carpetas
  con > 10⁵ entradas requerirán paginación o virtualización propia.
- Vista previa de vídeo dentro del WebView depende de los códecs WPE;
  algunos formatos exigirán delegar a `gst-launch-1.0` en proceso aparte.

### Acciones derivadas

- [x] Scaffold `apps/jarwinx-files/` con la estructura de §Decisión.
- [x] API `@winxos/desktop/fs.ntmap` documentada y testeada.
- [x] Trash XDG implementada en Phase 7.5d.
- [ ] Integración con `winx-launcher` (compartir cache) en Phase 8.

## Verificación

- `bun test apps/jarwinx-files/tests/` pasa en ambos arch.
- Acceptance: abrir `WinX:\Program Files\VSCodium` muestra el contenido
  equivalente a `/opt/vscodium/`.
- Crear / renombrar / mover a papelera / restaurar funcionan sin terminal.

## Referencias

- [ADR-0028](ADR-0028-tier2-ui-toolkit-react-mui.md),
  [ADR-0029](ADR-0029-winx-panel-react-mui.md),
  [ADR-0011](ADR-0011-filesystem-virtual-namespace.md),
  [docs/12_FileSystem.md](../12_FileSystem.md),
  [ROADMAP-UX §3](../../archivo/ROADMAP-UX.md).
