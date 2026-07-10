# 03 — WinX Design Language (operativo)

> Cómo construir UIs **coherentes con el resto del sistema WinX**. Esta es una guía operativa de 1 página. Para tokens completos y `.msstyles` ver [docs/WinX_themes.md](../../docs/WinX_themes.md). Para iconografía ver [04-icons.md](04-icons.md).

---

## Principios

1. **Acrilicidad** (Fluent-inspired): superficies elevadas con blur del fondo (`<Acrylic />`).
2. **Redondeo consistente**: `theme.shape.borderRadius` (8px por defecto).
3. **Color de énfasis del sistema**: `theme.palette.primary.main` (lo elige el usuario en WinX Settings).
4. **Tipografía**: `"Segoe UI Variable"` con fallback `"Inter"`.
5. **Densidad compacta**: MUI `dense` por defecto.
6. **Animaciones sutiles**: respetan `prefers-reduced-motion`.

---

## Setup mínimo

```tsx
import { WinXThemeProvider } from "@winx/ui";
import { CssBaseline } from "@mui/material";

createRoot(window.container).render(
  <WinXThemeProvider>
    <CssBaseline />
    <App />
  </WinXThemeProvider>
);
```

`WinXThemeProvider` se sincroniza automáticamente con:

- Tema activo del sistema (`light` / `dark` / `high-contrast`).
- Color de énfasis configurado en WinX Settings.
- Modo de reducción de movimiento.
- Densidad UI.

---

## Componentes WinX que **debes** usar

| En vez de… | Usa… | Por qué |
| --- | --- | --- |
| `<AppBar>` MUI | `<TitleBar>` de `@winx/ui` | Botones min/max/close nativos + drag region correcta |
| `<Card>` MUI | `<FluentCard>` de `@winx/ui` | Sombras + bordes coherentes con WinX |
| `<Drawer>` MUI | `<NavigationView>` de `@winx/ui` | Comportamiento canónico WinX (collapsible, footer) |
| `<Tabs>` MUI | `<Pivot>` / `<PivotItem>` de `@winx/ui` | Estética Fluent |
| `<Toolbar>` MUI | `<CommandBar>` + `<CommandBarButton>` | Iconos + densidad correctas |
| `<Snackbar>` MUI | `aki.call("notifications.send", ...)` | Notif. nativa del sistema, no overlay React |
| `<Backdrop>` con blur custom | `<Acrylic intensity={0.7}>` | Composición GPU del compositor Wayland |

---

## Patrón de layout estándar

```tsx
import {
  WinXThemeProvider, TitleBar, NavigationView, NavigationItem,
  CommandBar, CommandBarButton, StatusBar,
} from "@winx/ui";

function AppShell() {
  const [page, setPage] = useState("home");

  return (
    <WinXThemeProvider>
      <TitleBar title="Mi App" icon="assets/icon.png" />
      <NavigationView
        selected={page}
        onSelect={setPage}
        items={[
          { id: "home",     label: "Inicio",   icon: "house" },
          { id: "settings", label: "Ajustes",  icon: "gear" },
        ]}
      >
        <CommandBar>
          <CommandBarButton icon="floppy-disk" label="Guardar" onClick={save} />
          <CommandBarButton icon="rotate-left" label="Deshacer" onClick={undo} />
        </CommandBar>
        {page === "home" && <HomePage />}
        {page === "settings" && <SettingsPage />}
      </NavigationView>
      <StatusBar message="Listo" />
    </WinXThemeProvider>
  );
}
```

---

## Reglas de color

**Nunca** hardcodees colores:

```tsx
// ❌ MAL
<Box sx={{ bgcolor: "#1e1e1e", color: "#fff" }}>

// ✅ BIEN
<Box sx={{ bgcolor: "background.paper", color: "text.primary" }}>

// ✅ BIEN — color de énfasis del sistema
<Button sx={{ color: "primary.main" }}>

// ✅ BIEN — leyendo el tema dinámicamente
const { theme, isDark } = useWinXTheme();
<Box sx={{ border: `1px solid ${theme.palette.divider}` }}>
```

Tokens semánticos disponibles (extensión WinX sobre MUI):

| Token | Uso típico |
| --- | --- |
| `background.default` | fondo de la ventana |
| `background.paper` | superficies elevadas (cards) |
| `background.acrylic` | fondos con efecto blur |
| `surface.subtle` | superficies de hover |
| `text.primary` / `text.secondary` | textos |
| `primary.main` / `primary.contrast` | color de énfasis del usuario |
| `divider` | separadores |
| `error.main` / `warning.main` / `success.main` / `info.main` | estados |

---

## Modo oscuro / claro / alto contraste

```tsx
const { isDark, mode } = useWinXTheme(); // mode: "light" | "dark" | "high-contrast"

// Para assets que dependen del tema
const logo = isDark ? logoLight : logoDark;
```

**Alto contraste** es obligatorio respetar: usar `theme.palette.contrastThreshold` y evitar opacidades bajas en textos.

---

## Tipografía

```tsx
// Variantes del Design System (NO uses font sizes arbitrarios)
<Typography variant="display">  // headings de página
<Typography variant="h1"|"h2"|"h3"|"h4"|"h5"|"h6">
<Typography variant="body1">    // texto base 14px
<Typography variant="body2">    // texto secundario 13px
<Typography variant="caption">  // 12px metadata
<Typography variant="mono">     // monospace (Cascadia Code, fallback Consolas)
```

---

## Animaciones

```tsx
import { transitions } from "@winx/ui";

<Box sx={{
  transition: transitions.create(["transform", "opacity"]),
}}>

// Respeta prefers-reduced-motion automáticamente.
```

---

## Más

- Tokens completos y `.msstyles` legacy → [WinX_themes.md](../../docs/WinX_themes.md)
- Iconografía → [04-icons.md](04-icons.md)
- Ejemplo real → [examples/notes](../examples/notes/)
