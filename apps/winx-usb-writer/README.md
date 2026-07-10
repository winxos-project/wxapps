# WinX USB Writer (`winx-usb-writer`)

> **Estado**: ✅ implementado (funcional) · **Tier**: 2 (GUI) + 3 (sidecar)
> **Stack**: 🦀 sidecar Rust + `.wxapp` React 18 + MUI v6 (winx-jr)
> **Convierte**: Etcher · útil para distribuir el propio WinXOS

Grabadora de imágenes ISO a USB con verificación (sustituto nativo de Etcher).

## Integración AKI (MCP-first)
Provee `usb.list` / `usb.write` / `usb.verify` (sidecar privilegiado, confirmación fuerte).

## Tarea a realizar
- [ ] Sidecar Rust: escritura por bloques (`dd`-like) + verificación de hash.
- [x] Detección de dispositivos extraíbles (excluir discos del sistema).
- [ ] Tools AKI `usb.*` con confirmación muy explícita (destructivo).
- [ ] UI `.wxapp`: seleccionar ISO + dispositivo + progreso/verificación.

## Estructura
`src/App.tsx` (UI `ToolListApp`: unidades + acción «Escribir ISO…») · `src/main.tsx` (entry) · `src/usb.ts` (resumen de estado) · `src/sidecar.ts` (cliente tipado `usb.*`) · `tests/{app.test.ts,usb.test.ts}` · `sidecar/` (Rust `winx-usb-writerd`, envuelve `lsblk`/`dd`).

## Referencias
[NATIVIZACION §3.6](../../../docs/NATIVIZACION.md) · [10_Catalogo_Servicios §11.5](../../../docs/10_Catalogo_Servicios.md)
