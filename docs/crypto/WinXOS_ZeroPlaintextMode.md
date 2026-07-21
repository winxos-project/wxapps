# Zero-Plaintext Mode (ZPM) — WinXOS

> Fuente: ADR-0091 §7. Modo en el que **ningún dato de usuario permanece en texto plano** en
> reposo ni en tránsito, en ningún punto de su ciclo de vida. Cifrado por defecto.

## Capas

| Nivel | Qué cifra | Cómo |
| --- | --- | --- |
| **1 — FDE** | Disco completo | dm-crypt LUKS2 + AES-256-XTS; clave sellada en TPM 2.0 |
| **2 — Volúmenes** | `$HOME` del usuario | VeraCrypt (AES-256 o cascada AES+Serpent+Twofish); montaje post-login; volúmenes ocultos opcionales |
| **3 — Secretos** | Credenciales, tokens, claves SSH | WinX Vault: AES-256-GCM + Argon2id; acceso controlado por `winx-akid` |
| **4 — Comunicaciones** | Mensajería + IPC + mesh | E2EE por defecto (Signal PQXDH+SPQR); IPC TLS 1.3 + ML-KEM; mesh ChaCha20-Poly1305 |
| **5 — RAM** *(futuro)* | Memoria | AMD SME / Intel TME si el hardware lo soporta (post-v1.0) |

Todo algoritmo se resuelve vía `WinXCryptoProvider` (crypto-agility), nunca hardcoded.

## Gestión de claves en el ciclo de vida (ADR-0091 §7.3)

| Evento | Acción |
| --- | --- |
| Instalación | Genera master key + seal en TPM 2.0 |
| Login | Unseal TPM → monta volúmenes VeraCrypt |
| Sesión | Claves en RAM (cifrada si SME/TME) |
| Logout | Unmount + zeroize de claves en RAM |
| Suspensión | Claves al TPM; RAM sobrescrita |
| Hibernación | Imagen cifrada AES-256 |
| Backup | Cifrado AES-256-GCM |
| Fin de vida | Zeroize TPM + destrucción segura |

## Habilitación (instalador)

Pantalla "Seguridad": FDE (recomendado, TPM opt-in) · volumen VeraCrypt para `$HOME` (algoritmo
seleccionable, volumen oculto opcional) · ZPM completo (incluye swap/`/tmp`/logs) · modo sin cifrado
(no recomendado).

## Privacidad (ADR-0003)

Todas las capas son **locales**. Las comunicaciones cifradas (Signal/SimpleX) que usan red son
**egress opt-in declarado** vía Privacy Firewall (ADR-0089), nunca activadas por defecto.
