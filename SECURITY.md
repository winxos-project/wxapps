# Política de seguridad — WinX

## Versiones soportadas

Hasta que WinX alcance v1.0, **todas** las versiones reciben parches de seguridad.

A partir de v1.0:

| Versión | Soporte                                 |
| ------- | --------------------------------------- |
| 1.x     | activa hasta EOL Linux 6.18 LTS (~2030) |
| < 1.0   | sin soporte                             |

## Reportar una vulnerabilidad

**NO abras un issue público** para bugs de seguridad.

Envía un correo cifrado (GPG) a:

- **security@winxos.eu** — clave pública: `keys.winxos.eu/security.asc`

Incluye:

1. Descripción del problema.
2. Pasos de reproducción.
3. Versión WinX afectada (`uname -a` + `winxos-pkg --version`).
4. Arquitectura (x86_64 / aarch64).
5. Impacto estimado (DoS / RCE / EoP / info-disclosure).
6. Si conoces el commit que introduce el bug, indícalo.

Te confirmaremos recepción en ≤ 72 h.

## Embargo y disclosure

- Período de embargo estándar: **90 días** desde el primer ack.
- Coordinación con distribuidores aguas abajo si aplica.
- CVE asignado por **MITRE** vía nuestro CNA contributor.
- Reporter acreditado en el advisory (a menos que pida anonimato).

## Alcance

**Dentro de scope**:

- Kernel (`kernel/`).
- Subsistemas base (`subsystems/`).
- AKI (todo lo que cruce `/run/winx/aki.sock`).
- Desktop y servicios (`apps/`).
- Toolchain de build (compromiso reproducible-build = security incident).
- Infra externa (`store.winxos.eu`, `update.winxos.eu`, `cdn.winxos.eu`).

**Fuera de scope** (reportar a upstream):

- CVEs ya conocidos de Linux upstream (reportar a Linus / distros).
- CVEs de upstream Wine, Bun, Qt6, etc. (reportar al proyecto upstream).
- Apps Tier 4 distribuidas como `.wxpkg` sin patches WinX.

## Bug bounty

No tenemos bug bounty monetario. Reconocimiento público + early-access a hardware de pruebas WinX.

## Reglas para agentes IA

- **Prohibido** que un agente IA reporte, mitigue o publique una vulnerabilidad sin revisión humana del equipo `@winx-os/security`.
- Un agente que encuentre lo que sospecha es un bug de seguridad debe abrir un **issue privado** con label `security-triage` y ping al equipo. Nunca commit + push de un fix sin revisión.

## Signing — ceremonia de claves y rotación (§7.4, ADR-0007)

### Inventario de claves (minisign Ed25519)

| Clave         | Firma                                  | Custodia                                 |
| ------------- | -------------------------------------- | ---------------------------------------- |
| `iso.key`     | ISOs oficiales (`.iso.minisig`)        | Offline (HSM/USB cifrado, 2 copias)      |
| `store.key`   | Paquetes `.wxpkg` del Store            | Offline; firma en host de empaquetado    |
| `update.key`  | Manifests de update por canal          | Offline; firma previa a publicar         |
| `release.key` | Bundles inter-tier firmados (ADR-0059) | Offline                                  |

**Regla**: ninguna clave privada toca el VPS ni el repo. Los servidores solo
sirven material público (`keys.winxos.eu`, ver `infra/deploy/nginx/`).

### Ceremonia de generación (ejecutar con 2 personas, host air-gapped)

1. Host limpio sin red (live USB). Verificar `minisign -v`.
2. Por cada clave: `minisign -G -p <name>.pub -s <name>.key` con passphrase
   distinta por clave (gestor de contraseñas offline del custodio).
3. Registrar fingerprint de cada `.pub` en `SIGNING_KEYS.md` + firmar el
   propio `SIGNING_KEYS.md` con `release.key`.
4. Copias: 2 USB cifrados (LUKS) en custodios distintos. Borrar del host.
5. Publicar los 4 `.pub` en `keys.winxos.eu` y en el rootfs
   (`/etc/winx/keys/`) del siguiente build.

### Rotación anual

1. Generar par nuevo (misma ceremonia). El `.pub` nuevo se publica con
   `previous_fingerprint` apuntando al anterior (`/v1/keys/release`).
2. Periodo de gracia 90 días: clientes aceptan ambas firmas.
3. Revocación de emergencia: publicar aviso firmado con la clave anterior +
   nueva entrada en `SIGNING_KEYS.md`; los clientes invalidan la clave
   comprometida vía update firmado con `release.key` vigente.

> La ejecución de la ceremonia requiere aprobación humana §8.3 y NO puede
> ser realizada por agentes IA (solo documentada).
