# winxos-compositor — Referencia técnica

> **Tier**: 2 (desktop esencial)
> **Binario**: `winxos-compositor`
> **Implementación**: greenfield C sobre wlroots 0.20.x + SceneFX 0.5 como biblioteca (glass); fallback pixman / Weston
> **ADR**: [ADR-0026](../../decisions/ADR-0026-tier2-compositor-wlroots-greenfield.md)

---

## 1. Rol en el sistema

`winxos-compositor` es el **servidor Wayland de WinX**. Es el único proceso que tiene acceso directo a la GPU. Gestiona:

- Stack de ventanas (stacking compositor con soporte de escritorios virtuales).
- Rendering de todas las superficies Wayland (apps GUI + UI del shell).
- Efectos de composición: transparencia, sombras, animaciones de ventana.
- Input routing: teclado, ratón, táctil → apps correctas.
- Multi-monitor y HiDPI / fracción de escala.

---

## 2. Arquitectura interna

```
┌──────────────────────────────────────────────────────────┐
│                    winxos-compositor                        │
│                                                           │
│  ┌──────────────┐  ┌──────────────┐  ┌────────────────┐ │
│  │ wlroots 0.20.x│  │ WinX Scene   │  │ Input Manager  │ │
│  │ (como lib)   │  │ Graph API    │  │ (libinput)     │ │
│  └──────┬───────┘  └──────┬───────┘  └───────┬────────┘ │
│         │                  │                   │          │
│  ┌──────▼───────────────────▼───────────────────▼──────┐  │
│  │              Renderer (wlr_vk_renderer)              │  │
│  │         Vulkan 1.2+ / fallback GLES2                │  │
│  └──────────────────────────┬───────────────────────────┘  │
│                              │                             │
│                           GPU / DRM                        │
└──────────────────────────────────────────────────────────┘
```

### Protocolos Wayland soportados (v1.0)

| Protocolo | Descripción |
| --- | --- |
| `xdg-shell` | Ventanas de aplicación estándar |
| `wlr-layer-shell` | Taskbar, paneles, notificaciones |
| `xdg-decoration` | Decoraciones del lado del servidor |
| `wp-viewporter` | Escalado de contenido |
| `wp-fractional-scale` | Escala fraccionaria HiDPI |
| `wlr-screencopy` | Capturas de pantalla (herramienta Snipping) |
| `xdg-output` | Información de salidas de monitor |
| `wp-presentation-time` | Timing de frames para animaciones |

---

## 3. Configuración

```ini
# /etc/winx/compositor.conf  (sistema)
# ~/.config/winxos-compositor/compositor.conf  (usuario, sobreescribe sistema)

[renderer]
backend   = vulkan          # vulkan | gles2 | auto
gpu       = "auto"          # "auto" o ruta DRM: /dev/dri/card0

[effects]
shadows         = true
animations      = true
animation_speed = 1.0       # 0.5 = más rápido, 2.0 = más lento
transparency    = true

[outputs]
# Configuración se puede sobreescribir via WinX Settings → Pantalla

[input]
tap_to_click    = true      # Trackpad: toque = click
natural_scroll  = true
keyboard_layout = "es"      # Código ISO 639-1
```

---

## 4. Variables de entorno

```bash
WAYLAND_DISPLAY=winx-0          # Socket Wayland del compositor WinX
WINX_COMPOSITOR_SOCKET=/run/winx/compositor.sock  # Control socket
```

Para lanzar una app en el compositor WinX desde terminal:

```bash
WAYLAND_DISPLAY=winx-0 jarwinx-files
```

---

## 5. Extender el compositor

El compositor expone una **API de extensiones** para los componentes del shell (taskbar Open-Shell, paneles, applets de notificación):

```cpp
// Ejemplo: registrar una capa de shell (layer-shell)
#include <winx/compositor/extension.h>

class MyPanel : public WinxCompositorExtension {
public:
    void on_output_added(WinxOutput *output) override {
        // Crear una superficie layer-shell en este output
        auto layer = create_layer_surface(output, ZWLR_LAYER_SHELL_V1_LAYER_TOP);
        layer->set_size(0, 40);          // Ancho=toda la pantalla, Alto=40px
        layer->set_anchor(ANCHOR_BOTTOM);
    }
};

WINX_COMPOSITOR_EXTENSION_REGISTER(MyPanel)
```

---

## 6. Debugging

```bash
# Ver logs del compositor en tiempo real
journalctl -u winxos-compositor -f

# Activar modo debug (más verboso)
WINX_COMPOSITOR_LOG=debug winxos-compositor

# Listar superficies Wayland activas
winxos-compositor surfaces

# Stats de rendering (FPS, latencia por frame)
winxos-compositor stats
```

---

## 7. Multi-monitor

La configuración multi-monitor se gestiona en WinX Settings → Pantalla, que escribe en `compositor.conf`. También puede configurarse via `wlr-randr`:

```bash
# Listar salidas
wlr-randr

# Configurar disposición
wlr-randr --output HDMI-A-1 --pos 1920,0  # Segundo monitor a la derecha

# Espejo
wlr-randr --output HDMI-A-1 --same-as eDP-1
```
