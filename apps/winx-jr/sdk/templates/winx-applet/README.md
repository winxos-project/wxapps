# winx-applet template

Template for a WinX system applet (taskbar, system tray, widget).

Applets are smaller than full apps: they run in the compositor process
namespace and have a constrained footprint.

## Scaffolding

```bash
bun create winx-applet my-applet
```

## Applet lifecycle

1. `init()` — called when the applet is loaded by the compositor.
2. `render()` — called when the applet region needs to be drawn.
3. `onEvent(e)` — called on mouse/keyboard/touch events.
4. `destroy()` — cleanup on unload.

## manifest.toml

```toml
[package]
name  = "my-applet"
type  = "applet"
tier  = 2              # applets are Tier 2 (desktop)

[applet]
slot  = "taskbar"      # "taskbar" | "tray" | "widget"
```
