# WinX OS — Sistema de ventanas: estado + trabajo pendiente de resize

> Seguimiento del sistema de ventanas (spec: `WinXOS-UX-Mejoras-Menus-Iconos-Ventanas.md`).
> Convención: ✅ hecho · 🔜 siguiente · ⬜ pendiente. Corte: 2026-06-26.

## ✅ Hecho (compositor, NOTAS-INGENIERIA.md §9.37)

- Apps **flotantes dimensionadas por contenido** y **centradas** (ya NO full-screen).
  `winx_app_preferred_size(app_id)` + `winx_layout_app_view` en `server.c`.
- Validado: calculadora = ventana pequeña; files = ventana mediana.
- **Auto-crecer por `window.setSize` (pto 6) — IMPLEMENTADO** (compila: winx-jr tsc ✓,
  compositor cmake ✓; pendiente validación visual en QEMU al reempaquetar ISO):
  - App → `__winxBridge.call("window.setSize", {width,height})`.
  - winx-jr `bridge/window.ts` → IPC `window.setSize {appId,width,height}` al compositor
    (`WINX_COMPOSITOR_SOCK`); `main.ts` pasa el `app_id` resuelto a `setCogProcess`.
  - Compositor `compositor_ipc.c`: handler `window.setSize` → `view_by_appid` (cae a la
    ventana enfocada) → `winx_resize_app_view`.
  - `server.c`: `winx_view.req_w/req_h` (override persistente) honrado en
    `winx_layout_app_view`; `winx_resize_app_view(s,v,w,h)` recentra + recuerda el tamaño.
  - Host (winx-runtime): `window.*` es no-op → la app no rompe (la pestaña no cambia).

## ✅ Resize / mover / menú de ventana (compositor `server.c`) — IMPLEMENTADO

Implementado (compila: cmake exit 0; validación VISUAL en QEMU pendiente al reempaquetar):

1. ✅ **Estado de grab** en `winx_server` (`server.h`): `grab_view`, `grab_mode`
   (NONE/MOVE/RESIZE), `grab_edges` (WLR_EDGE_*), `grab_cursor_x/y`, `grab_x/y/w/h`.
2. ✅ **Hit-test de bordes** `winx_resize_edges_at` (banda fina: 10px fuera + 4px dentro,
   para no robar clics al contenido) → mapa de cursor `winx_edge_cursor_name`
   (`n/s/e/w/ne/nw/se/sw-resize`).
3. ✅ **`on_cursor_button`**: press en un borde → grab RESIZE; Super+press → grab MOVE;
   release → fin de grab. El botón NO se entrega a la app cuando se toma el grab.
4. ✅ **`on_cursor_motion(_absolute)`**: `winx_process_grab_motion` recalcula w/h/x/y según
   el delta y los edges, **acota al mínimo** (`winx_app_min_size`: applet 280×360, media
   480×360, compleja 640×480, IDE 1024×600).
5. ✅ **Mover**: Super+arrastrar (LMB) cualquier ventana flotante (grab MOVE).
6. ✅ **Auto-crecer** (`window.setSize`) — calc básica↔científica.
7. ✅ **Menú Ventana** (ADR-0090): NO en el topbar — en el **icono izquierdo** del chrome
   inyectado (Restaurar/Minimizar/Maximizar/Mitad izq/dcha/Centrar/Cerrar) →
   `window.tile`/`minimize`/`restore` → `winx_tile_app_view` en el compositor.

Pendiente menor: cursor `cur_w/cur_h` se sincroniza con lo aplicado por el compositor, no con
la geometría real que el cliente pueda renderizar (cog/WPE sin CSD = coinciden); minimizar
restaura vía el dock (`toplevel.activate`).

## Notas por app (rellenar al migrar/reconfigurar cada una)

Al migrar cada wxapp a Vite + @winxos/ui se anota aquí su tamaño preferido + mínimo y
si su UI resiste bien el resize (sin romper layout). Tabla de tamaños actual en
`winx_app_preferred_size` (server.c).

| App | Preferido | Mínimo | Resize OK | Notas |
|-----|-----------|--------|:---------:|-------|
| winx-calc | 340×520 | 280×420 | ✅ auto-grow | científica llama `window.setSize(480,600)` al cambiar de modo (Ctrl+2). UI reflowa OK. Falta validar el crecimiento de ventana en QEMU. |
