# ADR-0102: WinX-Browser — motor de renderizado y arquitectura del navegador nativo

- **Estado**: aceptado
- **Tier afectado**: 1 (motor compartido) · 2 (shell/UI) · 3 (puente IA)
- **Autores**: @javier
- **Fecha**: 2026-07-10

## Contexto

WinXOS necesita un navegador web nativo (`winx-browser`) que sea, además del navegador de propósito general del sistema, la materialización del diferenciador D2: un navegador **operable por IA** (JarWinX/AKI) de forma nativa, segura y auditable.

El documento de fundación (`Apps/winx/winx-browser/00_WinX-Browser_Fundacion_Proyecto.md`, copia de trabajo en `out/audit/`) fija los tres ejes del proyecto — seguridad, memoria, velocidad — y el principio rector: **independencia + robustez por encima de conveniencia inmediata**. La decisión pendiente era el motor de renderizado y su modelo de distribución.

Restricciones:

- El motor debe poder componerse con el sandbox del OS (namespaces + seccomp del fork 6.18).
- La capa de almacenamiento debe poder interceptarse para cumplir Zero-Plaintext Mode con `winxos-crypto-provider` ([ADR-0091](archive/ADR-0091_CryptoPolicy_WinXOS.md)).
- TLS debe negociar intercambio de clave híbrido post-cuántico (X25519MLKEM768) por defecto.
- La superficie de control para IA debe existir de fábrica y mediarse por el broker AKI ([ADR-0089](ADR-0089-aki-mcp-federation-broker.md)).
- Identidad visual Glass/macOS-like (ADR-0033); prohibido Fluent/Windows.

## Decisión

1. **Motor: Chromium (Blink + V8) embebido vía CEF**, con bindings Rust (`cef-rs`).
2. **Distribución: componente compartido a nivel de sistema** (`winxos-web-engine`, Tier 1, modelo *evergreen* análogo a WebView2): WinXOS lo versiona, firma y actualiza; ningún `.wxapp` embebe su propio motor. Reutilizable por cualquier `.wxapp` con contenido web.
3. **Estrategia de build**: CEF **prebuilt como puente** para M1–M2; migración a build reproducible desde fuente como requisito de independencia en M5.
4. **Arquitectura en 3 capas** (capas reutilizables):
   - `winxos-web-engine` (Tier 1) — render + red + almacenamiento; sandbox de renderers compuesto con el del OS; `process-per-site`; storage interceptado → `winxos-crypto-provider` (LEP/ZPM); TLS PQC.
   - `winx-browser` (Tier 2) — shell `.wxapp` delgado (UI Glass vía `@winxos/glass-chrome`, sesión, recuperación); cliente IPC del motor; modo degradado sin AKI.
   - `winxos-browser-akid` (Tier 3) — adaptador CDP ↔ AKI: expone el grupo de tools `browser.*` (3 K0 · 3 K1 · 1 K2) con consentimiento, allowlist y auditoría. El endpoint CDP es local y **nunca** se expone crudo a red ni a apps.
5. **Extensión del esquema `.wxapp`**: se añaden los campos opcionales `mcp_tools` (contrato declarativo de tools con clasificación K0/K1/K2) y `min_window` (especificación en `apps/winx-browser/schema/`).

## Alternativas consideradas

### Alternativa A — WPE WebKit
- Pros: Wayland-nativo sin GTK; huella de memoria menor; buen historial en embebidos.
- Contras: sin CDP maduro (la superficie de automatización es el corazón de D2); PQC en TLS por detrás de Chromium; menor compatibilidad con la web real.
- Descartada porque: sacrifica el diferenciador D2 y la compatibilidad, los dos criterios de mayor peso. Queda como plan B documentado si la pureza Wayland/memoria pasaran a dominar.

### Alternativa B — Servo/Verso (Rust)
- Pros: memory-safe, ligero, independencia estratégica de Google.
- Contras: compatibilidad web incompleta para contenido arbitrario; sin CDP equivalente; PQC inexistente de serie.
- Descartada porque: no está listo para un navegador de propósito general v1. **Se mantiene como track de I+D paralelo** (salida estratégica a largo plazo); no bloquea v1.

### Alternativa C — WebKitGTK / Electron
- Pros: madurez; ecosistema.
- Contras: WebKitGTK arrastra GTK (choca con el compositor Wayland propio); Electron duplica runtime por app (bloat, contrario al modelo de motor compartido).
- Descartada porque: incompatibles con la arquitectura Tier 2 y con el eje de memoria.

## Consecuencias

### Positivas

- CDP de serie → el puente IA D2 (`browser.*` mediado por AKI) funciona sobre un protocolo estándar y maduro.
- Sandbox de renderers líder de la industria, compuesto con el del OS: defensa en profundidad de dos capas independientes.
- X25519MLKEM768 negociado por defecto — alineado con ADR-0091 sin trabajo extra.
- Motor compartido: binario y memoria amortizados entre `winx-browser` y futuros `.wxapp` web.

### Negativas / riesgos

- **Huella de memoria de Chromium** (alto): mitigar con `process-per-site`, memory-saver y motor compartido; presupuestos como gates de CI en M5.
- **Zero-Plaintext no es gratis** (muy alto): Chromium escribe SQLite en claro por defecto; interceptar todas las rutas de almacenamiento es trabajo de integración obligatorio. El punto de intercepción se diseña en M1 aunque se implemente en M3.
- **Complejidad del build desde fuente** (medio): prebuilt como puente; la migración es objetivo de M5, no bloqueante.
- **Dependencia estratégica de un motor de Google**: track Servo/Verso como salida a largo plazo.
- **Licencias**: CEF/Chromium (BSD-style + dependencias variadas) → resolver antes de distribuir; SBOM + `THIRD-PARTY-NOTICES.md` (ADR-0074).

### Acciones derivadas

- [x] Registrar los 5 componentes y el grupo `browser.*` en `10_Catalogo_Servicios.md` (v1.4, 2026-07-10).
- [x] Extender el esquema `.wxapp` con `mcp_tools` y `min_window` (`apps/winx-browser/schema/`).
- [x] Esqueleto de repositorio `apps/winx-browser/` (workspace Cargo + pnpm, manifiesto, perfil sandbox, CI).
- [x] M1 — bring-up del motor: lógica completa sobre `RenderBackend` + **bring-up real vía DevTools**
  (`devtools-backend`, 2026-07-10: Blink/V8 real, CDP real, X25519MLKEM768 negociado y verificado).
  Punto de intercepción de storage diseñado e implementado (`EncryptedStore`).
- [x] M-CEF (infra, 2026-07-21) — pin `cef-rs =150.2.0` (CEF/Chromium 150) cableado al feature
  `cef-backend` + `packaging/cef-pin.toml` + `packaging/package-web-engine.sh` (resolución de
  índice, verificación sha256 fail-closed, manifest por-fichero y firma minisign, multi-arch
  linux64+linuxarm64). **Resta (build-gated Linux)**: ejecutar `--record` + empaquetado real y
  validar sandbox en hardware.
- [x] Integrar la extensión del esquema en el validador de manifiestos `.wxapp` común
  (2026-07-21: `tools/lint/validate_wxapp.py` valida `mcp_tools`/`min_window` en TOML y
  manifiestos JSON `*.wxapp.json`; `winx-browser` entra en el barrido CI: OK).
- [ ] Alta efectiva de los tools `browser.*` en el catálogo AKI (broker `winxos-akid`):
  **diff preparado y PENDIENTE de aprobación §8.3** — ver
  `apps/winx-browser/docs/PROPUESTA-8.3-browser-tools.md`.

## Verificación

- CI de `apps/winx-browser/` (`ci/pipeline.yml`): gates bloqueantes desde M3 — `zero-plaintext` (ningún artefacto sensible legible en claro), `pqc-tls` (negociación X25519MLKEM768 verificada), `fuzz-ipc`; desde M5 — presupuestos de memoria y first-meaningful-paint.
- El endpoint CDP solo escucha en local y solo `winxos-browser-akid` puede consumirlo; toda acción K1+ queda auditada y K2 exige consentimiento explícito (e2e en M4).
- El navegador arranca y navega con AKI deshabilitado (modo degradado) — test de humo en M2.
