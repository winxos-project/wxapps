# ADR-0095: lsass — Autoridad de Seguridad Local (subsystems/lsass)

- **Estado**: aceptado
- **Tier afectado**: 1 (`subsystems/lsass/`, Rust)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-27
- **Documentos relacionados**: [ADR-0016](ADR-0016-aki-hardened-isolation.md) (aislamiento AKI), [ADR-0086](ADR-0086-winx-nt-executive-architecture.md) (subsistema Se/tokens del ejecutivo), [ADR-0087](ADR-0087-csrss-win32-environment-subsystem.md) (csrss)

> Documenta retroactivamente un área construida (`subsystems/lsass/`) sin ADR canónico
> (Apéndice A de `ROADMAP-Faltantes.md`). LSA/autenticación/SAM no estaban cubiertos por ningún ADR.

---

## Contexto

WinX necesita una autoridad de seguridad local que gestione identidades (SID), credenciales
(hashes), la base SAM y la autenticación, de forma análoga a `lsass.exe` en Windows pero
clean-room y en Rust. Es la pieza que el subsistema `Se` (tokens) del ejecutivo
([ADR-0086](ADR-0086-winx-nt-executive-architecture.md)) y el login del escritorio consultan.

## Decisión

`subsystems/lsass/` (Rust, Tier 1 userspace) implementa:

- **Identidades y SAM**: SID, hashes de credenciales, base de cuentas + CLI de administración.
- **Sesiones de logon**: módulo `session` con LUID por sesión + **política de bloqueo** por
  intentos fallidos (umbral / ventana / duración, *clock-free* para ser testeable), base del
  futuro RPC `LsaLogonUser`.
- **Frontera**: Tier 1, sin GUI; expone su servicio por IPC local. No abre red ([ADR-0003](ADR-0003-privacy-by-design.md)).

Reglas:

1. Algoritmos de credenciales y derivación se alinean con la política de cifrado
   ([ADR-0091](ADR-0091_CryptoPolicy_WinXOS.md)); nada de criptografía ad-hoc.
2. La autenticación del greeter gráfico usa PAM (login del escritorio); `lsass` cubre el modelo
   NT de seguridad para apps Win32.

## Consecuencias

- **Positivas**: modelo de seguridad NT coherente y testeable; base para tokens del ejecutivo.
- **Riesgos**: el RPC `LsaLogonUser` completo y la integración con `Se` del ejecutivo dependen
  del avance de WinX-NT ([ADR-0086](ADR-0086-winx-nt-executive-architecture.md)).

## Verificación

- Módulo `session`: 16 `cargo test` (LUID + política de bloqueo) — commit `9c7c69e`.
- [ ] RPC `LsaLogonUser` + integración con el subsistema `Se` del ejecutivo.

## Referencias

- `subsystems/lsass/README.md`, [ADR-0086](ADR-0086-winx-nt-executive-architecture.md), [ADR-0091](ADR-0091_CryptoPolicy_WinXOS.md).
