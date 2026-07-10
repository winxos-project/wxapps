# @winx/shell

> Shell de aplicación compartido para apps **Tier 2** (React 18 + MUI v6 sobre
> `winx-jr` + WPE WebKit). Centraliza la cromática, el i18n, los controles de
> ventana, la paleta de comandos y la accesibilidad para que **todas** las apps
> WinX se vean y se comporten igual. Ver
> [ADR-0032](../../../../../docs/decisions/ADR-0032-tier2-ui-toolkit-react-mui.md).

## Por qué

Antes cada app montaba su propio `ThemeProvider` y un `theme.ts` local
divergente (colores distintos, sin i18n, sin paleta de comandos). `@winx/shell`
sustituye ese arranque manual por un único provider canónico.

## Uso

```tsx
import { WinxApp, AppShell, useCommands } from "@winx/shell";
import { createRoot } from "react-dom/client";

const catalog = {
  es_ES: { "app.title": "Mi App" },
  en_US: { "app.title": "My App" },
};

function MyApp() {
  useCommands([
    { id: "refresh", title: "Recargar", run: () => location.reload() },
  ]);
  return (
    <AppShell
      titleBar={{ title: "Mi App", onClose: () => window.close() }}
      statusBar={<span>Listo</span>}
    >
      {/* contenido */}
    </AppShell>
  );
}

createRoot(document.getElementById("root")!).render(
  <WinxApp catalog={catalog}>
    <MyApp />
  </WinxApp>,
);
```

## API

| Export | Tipo | Función |
| ------ | ---- | ------- |
| `WinxApp` | provider raíz | modo de color → i18n → tema MUI canónico → CssBaseline → paleta → ErrorBoundary |
| `AppShell` | layout | TitleBar + CommandBar opcional + contenido + StatusBar |
| `TitleBar` | componente | título + controles de ventana (cerrar SIEMPRE visible, min/max opcional) |
| `useI18n()` | hook | `{ locale, setLocale, t }` con es_ES/en_US |
| `useMode()` | hook | `{ mode, setMode, toggle }` (light/dark/highContrast, persistido) |
| `useCommands(cmds)` | hook | registra comandos en la paleta `Ctrl+Shift+P` |
| `useCommandPalette()` | hook | `{ open, close }` de la paleta |

## Política UX garantizada

- Botón **Cerrar** siempre presente en `TitleBar`; min/max visibles salvo `showMinMax={false}`.
- Tooltips on-hover (~500 ms) en los controles de ventana.
- **Dark mode** por defecto, alternable y persistido (`winx.mode`).
- **i18n** es_ES (por defecto) / en_US, persistido (`winx.locale`).
- **Paleta de comandos** `Ctrl+Shift+P` con búsqueda fuzzy.
- a11y: `role`/`aria-label` en controles, foco gestionable por teclado, `lang` en `<html>`.

## Build y tests

```bash
bun install
bun run typecheck
bun test
```
