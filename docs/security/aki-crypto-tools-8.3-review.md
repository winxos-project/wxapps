# Revisión de seguridad §8.3 — Tools AKI de criptografía (ADR-0091)

> **Estado: ✅ APROBADO — gate de DISEÑO §8.3 (2026-06-27).** El catálogo **core de 43 tools (v1.2)
> NO se modifica** (ADR-0008/0089). `crypto.*` (9) y `vault.volume.*` (5) se aprueban como **grupos
> aditivos semver-minor** (catálogo AKI → **v1.4, +14 tools**); `messaging.*` (8) se exponen por la
> **superficie IPC de `jarwinx-shell`** (`tools.list`/`tools.call`, ADR-0092), **fuera** del catálogo.
>
> **Alcance de la firma**: aprueba la **especificación + el enrutado** y fija las mitigaciones de abajo
> como **requisitos vinculantes**. NO certifica la implementación: el **alta efectiva** en
> `syscalls.def`/OpenAPI y el código se vuelven a verificar contra este checklist (check §8.3 de
> implementación) + auditoría LEP por fase (ROADMAP-SEGURIDAD).
>
> **Revisor:** Javier Navarro — Owner / Arquitecto WinXOS  ·  **Fecha:** 2026-06-27

## Criterios transversales (deben cumplirse para todo el grupo)

- [x] **Deny-all** por tool y por agente (ADR-0010): autorización explícita; instalar/exponer ≠ autorizar.
- [x] **Auditoría** hash-chain (blake2s) de cada invocación en `aki-audit.log`; destructivas piden confirmación.
- [x] **Secretos** (claves, passphrases) **nunca en claro**: vía WinX Vault (ADR-0079) / `winxos-crypto-provider`.
- [x] **Privacidad** (ADR-0003): sin red salvo egress declarado (Signal/SimpleX) vía Privacy Firewall.
- [x] **Crypto-agility**: toda operación pasa por `WinXCryptoProvider`; algoritmos de la política, no hardcoded.
- [x] **Reversibilidad/aislamiento** para operaciones de volumen/clave (ADR-0092 §2.8).
- [x] **Autonomía JarWinX**: estas tools quedan en zona §8.3 — la autonomía se detiene y pide aprobación.

## Grupo `crypto.*` (9 · proveedor `winxos-crypto-provider`)

| Tool | Nivel | Riesgo principal | Mitigación | OK |
| --- | --- | --- | --- | --- |
| `crypto.generate_keypair` | K1 | generación débil/RNG | RNG del kernel verificado; ML-KEM/ML-DSA | [x] |
| `crypto.encrypt_file` | K1 | clave en claro / algoritmo débil | provider + política; sin AES-128 | [x] |
| `crypto.decrypt_file` | K1 | exfiltración de plaintext | deny-all; salida controlada | [x] |
| `crypto.sign` | K1 | firma con clave equivocada | scope de clave; ML-DSA-87 | [x] |
| `crypto.verify` | K1 | bajo (solo lectura) | rechaza algoritmos prohibidos | [x] |
| `crypto.derive_key` | K2 | parámetros KDF débiles | Argon2id m=65536,t=3,p=4 forzado | [x] |
| `crypto.rotate_keys` | K2 | pérdida de acceso por rotación | rotación atómica + reversibilidad | [x] |
| `crypto.audit_policy` | K2 | fuga de configuración | solo lectura; sin material de clave | [x] |
| `crypto.update_policy` | K2 | downgrade a algoritmo débil | `validate()` rechaza prohibidos; K2 | [x] |

## Grupo `vault.volume.*` (5 · proveedor `winxos-veracrypt-service`)

| Tool | Nivel | Riesgo principal | Mitigación | OK |
| --- | --- | --- | --- | --- |
| `vault.volume.create` | K2 | volumen con cifrado débil | solo AES-256/cascada; sin opción débil | [x] |
| `vault.volume.mount` | K1 | montaje no autorizado | deny-all + passphrase/TPM | [x] |
| `vault.volume.unmount` | K1 | datos en claro tras unmount | zeroize de claves al desmontar | [x] |
| `vault.volume.status` | K1 | bajo (metadatos) | sin material de clave en la salida | [x] |
| `vault.volume.change_password` | K2 | pérdida de datos | rederivación Argon2id + reversibilidad | [x] |

## Grupo `messaging.*` (8 · `@winxos/signal-protocol` / `@winxos/simplex-adapter`)

> ✅ **Decidido (firma §8.3, 2026-06-27): IPC del shell** (`jarwinx-shell` `tools.list`/`tools.call`,
> ADR-0092 §2.3). **No** entran al catálogo AKI congelado.

| Tool | Nivel | Riesgo principal | Mitigación | OK |
| --- | --- | --- | --- | --- |
| `messaging.send_encrypted` | K1 | metadatos / red | Sealed Sender; egress declarado | [x] |
| `messaging.establish_session` | K1 | MITM en handshake | PQXDH + verificación de identidad | [x] |
| `messaging.verify_identity` | K1 | bajo | Safety Number | [x] |
| `messaging.simplex_create` | K1 | correlación de tráfico | sin IDs; Tor opcional | [x] |
| `messaging.simplex_invite` | K1 | reutilización de invitación | enlace de un solo uso | [x] |
| `messaging.rotate_prekeys` | K2 | desincronización de sesión | rotación gestionada por libsignal | [x] |
| `messaging.tor_enable` | K2 | red (Tor) | opt-in explícito; Privacy Firewall | [x] |
| `messaging.audit_sessions` | K2 | fuga de metadatos de sesión | solo estado; sin contenido | [x] |

## Decisión

- [x] **Aprobado** el alta de `crypto.*` (9) y `vault.volume.*` (5) como **grupos aditivos semver-minor**
      del catálogo AKI (el core de 43 v1.2 permanece intacto).
- [x] **Vía de `messaging.*` (8)**: **superficie IPC del shell** (ADR-0092 §2.3) — fuera del catálogo.
- [x] **Catálogo AKI → v1.4**: **+14 tools** (`crypto.*` 9 + `vault.volume.*` 5). `messaging.*` no cuenta
      en el catálogo (va por IPC).

### Condiciones del alta efectiva (check §8.3 de implementación, pendiente)

1. El código de cada tool pasa por `WinXCryptoProvider` (verificable por el linter de política) y respeta
   las mitigaciones marcadas arriba.
2. Auditoría hash-chain + deny-all operativos antes de habilitar.
3. `messaging.*`: egress (Signal/SimpleX/Tor) solo declarado, vía Privacy Firewall; nunca por defecto.
4. Re-verificación contra este checklist en la PR que da de alta los tools.

---

**Firma del revisor:** Javier Navarro — Owner / Arquitecto WinXOS  ·  **2026-06-27**
(Firma de DISEÑO §8.3. El alta efectiva requiere superar las condiciones de implementación de arriba.)
