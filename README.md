# WinX Apps — Servicios (Tier 3) y Addons (Tier 4)

> Repositorio de **aplicaciones y servicios** de WinX OS. Contiene los componentes de **Tier 3** (servicios de usuario, incluidos los servicios de IA/JarWinX) y **Tier 4** (addons opcionales) que se ejecutan sobre el sistema base.

Este repositorio complementa al **sistema base** (Tiers 0–2: kernel, sistema base y desktop), publicado por separado en [`winxos-project/winxos`](https://github.com/winxos-project/winxos). Las apps aquí publicadas se ejecutan sobre ese sistema base.

---

## Alcance de este repositorio

| Tier | Contenido |
| ---- | --------- |
| **Tier 3 — Servicios** | Servicios de usuario y de IA/JarWinX: `jarwinx-intelligence`, `jarwinx-shell`, `jarwinx-flow`, `jarwinx-meet`, `jarwinx-mesh`, `jarwinx-server`, `winx-speech`, `winx-tts`, `winx-voiced`, `winx-voice-bridge`, `winx-vpn`, `winx-sync`/`winx-syncd`, `winx-cloud`/`winx-cloud-sync`, `winx-firewall-gui`, `winx-vault`, `winx-crypt`, `winx-backup`, `winx-disk-manager`, `winx-containers`, `winx-recall`, `winx-metrics`, `winx-security-audit`, `winx-shares`, `winx-usb-writer`, `winx-wine-manager`, `winxos-store`, `winx-models`, `winx-satd` (satélites JarWinX Orb, protocolo `wxsat/1`), y el runtime de apps `winx-jr`. |
| **Tier 4 — Addons** | Aplicaciones opcionales del WinX Store (p. ej. `winx-mail`). |

Incluye además el **SDK de apps** (`apps/SDK`, paquetes `@winxos/*`) y las herramientas de build (`apps/tools`) necesarias para compilar las `.wxapp`.

**No se incluye** el sistema base (Tiers 0–2) — está en [`winxos-project/winxos`](https://github.com/winxos-project/winxos).

---

## Runtime de aplicaciones

Las apps de WinX se distribuyen como paquetes **`.wxapp`** (React 18 + MUI + TypeScript) y se ejecutan mediante **`winx-jr`** (runtime incluido en este repo, `apps/winx-jr`) sobre WebView WPE/WebKit en sesión Wayland. Los servicios de IA locales usan modelos que se descargan en tiempo de instalación (no se versionan binarios de modelos en este repositorio).

---

## Cómo empezar

- Estructura de una app y su empaquetado: [`docs/specs/wxapp-manifest.md`](docs/specs/wxapp-manifest.md), [`docs/specs/wxpkg-format.md`](docs/specs/wxpkg-format.md).
- SDK y kit de desarrollo: [`apps/SDK/README.md`](apps/SDK/README.md), [`docs/specs/winx-devkit.md`](docs/specs/winx-devkit.md).
- Directrices obligatorias para contribuidores: [`.github/PROJECT-GUIDELINES.md`](.github/PROJECT-GUIDELINES.md).
- Cómo contribuir: [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Privacidad

Igual que el sistema base: telemetría cero, inferencia LLM 100% local, firewall `deny-all` por defecto. Los servicios de IA (Tier 3) no dependen de cuentas ni de servicios cloud de terceros.

## Licencia

Código WinX original bajo **MIT** (ver [`LICENSE`](LICENSE)). Componentes de terceros bajo sus licencias originales (ver [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md)).
