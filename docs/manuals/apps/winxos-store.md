# winxos-store — Guía de uso

> **Tier**: 2 (GUI) + 3 (daemon cliente)
> **App**: `winxos-store-gui` (`.wxapp`) + daemon `winxos-store`
> **Spec**: [tier2-winxos-store-gui.md](../../specs/tier2-winxos-store-gui.md) · **ADR**: [ADR-0044](../../decisions/ADR-0044-store-and-update-server.md)
> **Última actualización**: 2026-06-24 (rc12)

---

## 1. Qué es

La **Store de WinX OS**: explora, instala y actualiza aplicaciones empaquetadas `.wxpkg`. Combina una
GUI Glass (`winxos-store-gui`) con un daemon cliente (`winxos-store`) que habla con `store.winxos.eu`.

## 2. Uso

- **Explorar/buscar** el catálogo; ver fichas con capturas y descripción.
- **Permisos antes de instalar**: cada app declara qué tools del AKI usa; la Store los muestra **antes**
  de instalar para que decidas con conocimiento.
- **Instalar / actualizar / eliminar**: la verificación de firma minisign y el hash reproducible los
  realiza `winxos-pkg`; la Store muestra el resultado.

## 3. Red y privacidad

- La **GUI no abre red**: todo el tráfico pasa por el daemon `winxos-store`, que es la **única excepción**
  al firewall deny-all y solo contacta `*.winxos.eu` ([ADR-0058](../../decisions/ADR-0058-hosts-segmented-bundles.md)).
- Sin telemetría, sin perfilado. No hay cuenta obligatoria.

## 4. Referencias
- [tier2-winxos-store-gui.md](../../specs/tier2-winxos-store-gui.md) · [07_WinX_StoreAndUpdate.md](../../07_WinX_StoreAndUpdate.md) · [wxpkg-format.md](../../specs/wxpkg-format.md).
