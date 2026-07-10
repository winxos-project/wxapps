# Spec — Manifest de apps nativas `.wxapp` (doble manifest)

> Contrato de empaquetado para las apps de nativización (ADR-0078). Lo valida
> `tools/lint/validate_wxapp.py` (gate CI). Decisión de sesión 2026-06-19:
> **doble manifest** — identidad de paquete en `manifest.toml`, UI + tools AKI
> en `wxapp.toml`.

## 1. `manifest.toml` — identidad del paquete (`.wxpkg`)

Igual que cualquier `.wxpkg` (ver `docs/dev/crear-paquetes.md §3.1`). Campos
requeridos: `[package].{id,name,version,tier,license}`, `[runtime].{host,entry}`.
Las **capacidades de sistema** (procesos a lanzar, caps de kernel) van en
`[permissions]` aquí — NO son tools MCP, son lo que el sandbox del paquete
autoriza.

```toml
[package]
id          = "winx-vpn"
name        = "WinX VPN"
version     = "0.1.0"
tier        = 3
license     = "MIT"
description = "GUI nativa de WireGuard (sidecar Rust)"

[runtime]
host    = "winx-jr"
webview = "wpe-webkit"
entry   = "dist/main.js"

[ui]
icon       = "winx-icon://network/shield"
exec       = "/usr/bin/winx-vpn"
categories = ["System", "Network"]

[permissions]
spawn     = ["wg", "wg-quick"]   # binarios que el sidecar puede ejecutar
caps      = ["CAP_NET_ADMIN"]    # capacidades de kernel acotadas
```

## 2. `wxapp.toml` — UI + tools AKI publicadas

Extiende el paquete con la declaración de UI (`[app]`, `[app.web]`), las tools
AKI que la app **consume** (`[app.permissions].aki`) y — **requisito P4** — las
tools que la app **publica** para que JarWinX Shell la conduzca (`[[app.tools]]`).

```toml
[app]
id           = "org.winxos.vpn"
display_name = "WinX VPN"
version      = "0.1.0"
runtime      = "WinX OS JR"

[app.permissions]
aki = ["net.connections", "net.dns"]   # tools que CONSUME del sistema

# ── P4: MCP-first — tools que PUBLICA (la superficie de su sidecar) ──
[[app.tools]]
id      = "vpn.status"
level   = "L1"                          # L1 lectura · L2 escritura/confirma · L3 irreversible
summary = "Estado de túneles y peers WireGuard"
params  = []

[[app.tools]]
id      = "vpn.up"
level   = "L2"
summary = "Levanta un túnel WireGuard"
params  = ["tunnel"]
```

## 3. Reglas de validación (gate P4)

1. Toda carpeta con `wxapp.toml` es una app nativa y **debe** tener también
   `manifest.toml`.
2. `manifest.toml`: `[package]` con `id`, `name`, `version`, `tier`(0–4),
   `license`; `[runtime]` con `host` y `entry`.
3. `wxapp.toml`: `[app]` con `id`, `display_name`, `version`.
4. **P4 (MCP-first):** las apps listadas en `tools/lint/wxapp-mcp-required.txt`
   deben declarar ≥1 `[[app.tools]]`. Cada tool: `id` con forma
   `namespace.accion` (`^[a-z][a-z0-9]*\.[a-z][a-z0-9_]*$`), `level` ∈
   {L1,L2,L3}, `summary` no vacío. El `namespace` debe coincidir con el de la app
   (warning si no). Las apps aún en scaffold sin `[[app.tools]]` → WARN, no FAIL.
5. El validador sale con código ≠0 si hay errores de esquema/identidad o si una
   app *required* incumple P4.
