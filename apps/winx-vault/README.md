# WinX Vault (`winx-vault`)

> **Estado**: ✅ implementado (funcional) · **Tier**: 2 + 0 (tools AKI)
> **Stack**: 🦀 núcleo Rust (KDBX/cripto) + `.wxapp` React 18 + MUI v6 (winx-jr)
> **Convierte**: KeePassXC (GPL) · **Conserva**: formato **KDBX 4** (abierto)
> **ADR**: [ADR-0079](../../docs/decisions/ADR-0079-winx-vault-password-manager.md) · **Spec**: [tier2-winx-vault](../../docs/specs/tier2-winx-vault.md)

Gestor de contraseñas nativo, local y MIT que reemplaza a KeePassXC: quita el GPL del
Store e integra con el AKI y `winx-clipboard-manager`. Interoperable con bases `.kdbx`
existentes — **no reescribe la cripto** (usa crates RustCrypto auditadas).

## Integración AKI (MCP-first)
Provee `vault.list` / `vault.get` / `vault.put` / `vault.lock` (desbloqueo + confirmación).
Consume `clipboard.write` (autollenado con borrado temporizado, ADR-0017) y `fs.*`.

## Tarea a realizar
- [ ] Núcleo Rust: lectura/escritura **KDBX 4** (crate `keepass`), Argon2id, AES-256/ChaCha20 (RustCrypto), `zeroize`.
- [x] Tools AKI `vault.*` con desbloqueo y confirmación.
- [ ] UI `.wxapp`: lista de entradas, generador de contraseñas, TOTP, attachments.
- [ ] Autollenado vía `winx-clipboard-manager` con borrado a N segundos.
- [ ] Bloqueo por inactividad; clave maestra derivada del login.
- [ ] Tests round-trip KDBX (interop KeePassXC) + auditoría de seguridad antes de GA.

## Estructura
`src/App.tsx` (UI: desbloqueo, lista de entradas, revelar/copiar, generador) · `src/main.tsx` (entry) · `src/generate.ts` (`generatePassword`/`passwordStrength`) · `src/useVault.ts` (hook de estado de la bóveda) · `src/sidecar.ts` (cliente tipado `vault.*`; demo passphrase «demo») · `tests/{generate.test.ts,vault.test.ts}` · `sidecar/` (Rust `winx-vaultd`: Argon2id + AES-256-GCM, RustCrypto).

## Referencias
[ADR-0079](../../docs/decisions/ADR-0079-winx-vault-password-manager.md) · [spec](../../docs/specs/tier2-winx-vault.md) · [NATIVIZACION §3.4](../../docs/NATIVIZACION.md)
