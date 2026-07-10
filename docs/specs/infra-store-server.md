# Spec — Infra: Store Server (`store.winxos.eu`)

> **NOTA 2026-06-06**: la implementación de referencia vive actualmente en `infra/store-server/` (este repo, Rust+axum+SQLite). La migración a sister-repo `winx-store-server` (ADR-0009, §8.3) se hará al desplegar el VPS; el contrato `openapi/store.v1.yaml` congelado no cambia.

> **Estado**: borrador v0.1
> **Tier**: infra (NO es Tier 0–4; vive en VPS Ubuntu externo, repo hermano `winx-store-server`)
> **Owner**: SRE/infra
> **Documento arquitectónico**: [../07_WinX_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md).
> **ADR**: [../decisions/ADR-0044-store-and-update-server.md](../decisions/ADR-0044-store-and-update-server.md).

---

## 1. Identidad

- Nombre: `winx-store-server`.
- Lenguaje: Rust (preferente, MSRV 1.79).
- Base: propio.
- Licencia: MIT.
- Despliegue: VPS Ubuntu 24.04 LTS, reverse proxy nginx + TLS Let's Encrypt.
- Dominios: `store.winxos.eu`, `cdn.winxos.eu`, `keys.winxos.eu`.

## 2. Responsabilidades

- Catálogo de paquetes `.wxpkg` firmados con `release.key`.
- API REST consumida por `winxos-pkg` y `winxos-store` (Tier 1/3).
- Gestión publishers (registro, claves, paquetes).
- CDN de descarga (`.wxpkg` blobs).
- Búsqueda + categorías + ratings (sin tracking).
- **No** procesa pagos (modelo donation/open en v1).

## 3. Interfaces públicas

| Interfaz | ABI |
|---|---|
| OpenAPI 3.1 (`openapi/store.v1.yaml` en repo hermano) | **CONGELADA v1** (ADR-0009) |
| `GET /v1/packages` (list/search) | estable v1 |
| `GET /v1/packages/{name}/{version}` (metadata) | estable v1 |
| `GET /v1/packages/{name}/{version}/download` (blob, redirect a CDN) | estable v1 |
| `POST /v1/publishers/{id}/packages` (upload, auth required) | estable v1 |
| `GET /v1/keys` (claves públicas trusted) | estable v1 |
| Webhook / RSS de nuevas releases | estable v1 |

## 4. Dependencias

- Runtime: PostgreSQL 16, object storage (S3-compatible o disk), nginx, minisign tooling.
- Build: cargo + rust 1.79.
- No depende de WinX runtime; corre en Ubuntu.

## 5. Configuración

- `/etc/winxos-store/config.toml` (DB URL, S3 creds, keys path).
- TLS via certbot.

## 6. Privacidad y seguridad

- **Cero tracking** clientes (`winxos-pkg` request anónimo; no logs IP a largo plazo, default 7 días con anonimización).
- Sin cuentas usuarios finales (solo publishers).
- 2FA obligatorio publishers (TOTP).
- Verificación firma `release.key` antes de aceptar upload.
- Auditoría: rate-limit, fail2ban, WAF nginx.

## 7. Empaquetado y build

- Imagen contenedor (Docker/Podman) + systemd unit en VPS.
- Despliegue CI (GitHub Actions en repo `winx-store-server`).
- Backups DB diarios cifrados.

## 8. Tests

- Integration tests del API (Postman/Newman + Rust integration).
- Cliente conformance: `winxos-pkg` v1.0 contra mock server pasa toda la suite.
- Carga: 1000 req/s sin caída.

## 9. Métricas

| Métrica | v1.0 |
|---|---|
| Uptime | >99.5% |
| Latencia p95 `GET /v1/packages` | <200 ms |
| Throughput CDN download | >100 MB/s por blob |

## 10. Gaps

- IS.1: OpenAPI YAML escrita formalmente en repo hermano — bloquea cliente.
- IS.2: Spec proceso onboarding publisher.
- IS.3: Mirror policy (cuántos mirrors, geo-routing).
- IS.4: Política retención logs (auditoría privacidad).

## 11. Referencias

- [../07_WinX_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md).
- [../decisions/ADR-0044-store-and-update-server.md](../decisions/ADR-0044-store-and-update-server.md).
- [tier1-system-base.md §9 (winxos-pkg)](tier1-system-base.md) — cliente del API.

---

**Última actualización**: 2026-06-24 (rev. coherencia rc12)
