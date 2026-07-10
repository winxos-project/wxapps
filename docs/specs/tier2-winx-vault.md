# Spec — `winx-vault`

> **Estado**: borrador v0.1
> **Tier**: 2 (app de escritorio) + 0 (tools AKI)
> **Owner**: equipo apps nativas
> **ADR**: [../decisions/ADR-0079-winx-vault-password-manager.md](../decisions/ADR-0079-winx-vault-password-manager.md) · estrategia [ADR-0078](../decisions/ADR-0078-catalog-nativization-strategy.md)

Convierte **KeePassXC** (GPL) a nativo. El motor que se conserva es el **formato KDBX**
(abierto); se reescribe la experiencia (UI + integración AKI). Ver [NATIVIZACION.md §3.4](../NATIVIZACION.md).

---

## 1. Identidad

- Nombre canónico: `winx-vault` (kebab) · `WinX Vault` (UI) · `winx_vault` (código).
- Lenguaje: **Rust** (núcleo KDBX/cripto) + **TypeScript** (UI `.wxapp` React+MUI).
- Origen: **propio** (MIT). Interoperable con KDBX 4 (no fork de KeePassXC).
- Posición: app Tier 2 sobre `winx-jr`; núcleo Rust como sidecar invocado por el AKI.

## 2. Responsabilidades

- **Hace**: abrir/crear/editar bases `.kdbx` (KDBX 4), entradas con usuario/contraseña/URL/notas, TOTP, attachments; generador de contraseñas; autollenado vía portapapeles con borrado temporizado.
- **No hace**: sincronización propia (delega en `winx-sync`/Syncthing o archivos); cripto a mano (usa crates RustCrypto); no expone secretos por red.

## 3. Interfaces públicas

| Interfaz | ABI |
|---|---|
| Tools AKI `vault.list` / `vault.get` / `vault.put` / `vault.lock` | estable v1 (requieren desbloqueo + confirmación) |
| Manifest `.wxapp` (`permissions: ["fs.read:~/Vaults", "aki", "clipboard.write"]`) | estable v1 |
| Formato de base: **KDBX 4** (interop KeePassXC/KeePass2) | externo, estable |
| Sidecar socket `/run/winx-jr/winx-vault.sock` | privado |

## 4. Dependencias

- **Runtime**: `winx-jr`, `winxos-compositor`, `aki` (tools `vault.*`, `clipboard.*` de ADR-0017).
- **Build**: `winx-devkit-userspace`, Rust 1.79, crates `keepass` (KDBX), RustCrypto (`aes`, `chacha20poly1305`, `argon2`), `zeroize`.
- **Conflictos**: ninguno (puede coexistir con el addon `keepassxc`).

## 5. Configuración

- `~/.config/winx-vault/settings.toml`: ruta de bases recientes, timeout de bloqueo, segundos de borrado de portapapeles.
- Bases del usuario en `~/Vaults/*.kdbx` (o ruta elegida). Sin estado en `/etc`.

## 6. Privacidad y seguridad

- **Telemetría: cero** (ADR-0003).
- **Red saliente: ninguna**, salvo import/export explícito iniciado por el usuario.
- Clave maestra derivada con **Argon2id**; secretos en memoria con `zeroize`; bloqueo automático por inactividad.
- `vault.get` exige base desbloqueada + confirmación; el portapapeles se borra tras N s (ADR-0017).
- Auditoría: cada acceso vía AKI queda en el log encadenado (ADR-0016).

## 7. Empaquetado y build

- Formato: `.wxpkg` (UI `.wxapp` + sidecar Rust).
- Hash reproducible (ADR-0045): **sí** (gate de release).
- Firma: `release.key` (minisign).
- Multi-arch: **x86_64 + aarch64** obligatorio.

## 8. Tests

- Unitarios Rust: round-trip KDBX 4 (abrir/guardar base creada por KeePassXC sin pérdida).
- Integración: `vault.get` requiere desbloqueo; borrado de portapapeles temporizado.
- Seguridad: `tcpdump` → cero red salvo import/export; fuzz del parser KDBX.
- Auditoría de seguridad del núcleo cripto antes de GA.

## 9. Métricas de éxito

- Apertura de base de 1.000 entradas < 300 ms.
- Cero hallazgos críticos en auditoría cripto.
- Paridad de features base con KeePassXC (entradas, TOTP, attachments) en v1.0.

## 10. Gaps / roadmap

- **v0.1**: núcleo KDBX 4 (lectura/escritura) + UI básica + `vault.list/get`.
- **v0.5**: TOTP, attachments, generador, `vault.put`, autollenado por portapapeles.
- **v1.0**: auditoría de seguridad; paridad de features; multi-arch verde.
- TODOs en [../PENDIENTES.md](../ROADMAP.md).

## 11. Referencias

- ADRs: [ADR-0079](../decisions/ADR-0079-winx-vault-password-manager.md), [ADR-0078](../decisions/ADR-0078-catalog-nativization-strategy.md), [ADR-0017](../decisions/ADR-0017-aki-clipboard-tools.md), [ADR-0003](../decisions/ADR-0003-privacy-by-design.md)
- Docs: [NATIVIZACION.md](../NATIVIZACION.md), [10_Catalogo_Servicios.md §11.8](../10_Catalogo_Servicios.md)
- Formato KDBX 4 (KeePass), crates RustCrypto.
