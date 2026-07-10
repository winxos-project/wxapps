# Spec — Infra: System Update Server (`update.winxos.eu`)

> **NOTA 2026-06-06**: la implementación de referencia vive actualmente en `infra/update-server/` (este repo, Rust+axum+SQLite). La migración a sister-repo `winx-update-server` (ADR-0009, §8.3) se hará al desplegar el VPS; el contrato `openapi/update.v1.yaml` congelado no cambia.

> **Estado**: borrador v0.1
> **Tier**: infra (NO es Tier 0–4; VPS Ubuntu externo, repo hermano `winx-update-server`)
> **Owner**: SRE/infra
> **Documento arquitectónico**: [../07_WinX_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md).
> **ADR**: [../decisions/ADR-0044-store-and-update-server.md](../decisions/ADR-0044-store-and-update-server.md).

---

## 1. Identidad

- Nombre: `winx-update-server`.
- Lenguaje: Rust.
- Base: propio.
- Licencia: MIT.
- Despliegue: VPS Ubuntu 24.04 LTS, nginx + TLS.
- Dominio: `update.winxos.eu`.

## 2. Responsabilidades

- Servir manifests firmados (`release.key`) de updates de **Tier 0/1** (kernel + sistema base) por canal (`lts`, `stable`, `beta`).
- Servir blobs delta y full de kernel/initramfs/rootfs base.
- **NO** sirve paquetes app — eso es `store.winxos.eu`.
- Cliente: `winxos-update` (Tier 1).

## 3. Interfaces públicas

| Interfaz | ABI |
|---|---|
| OpenAPI 3.1 (`openapi/update.v1.yaml` en repo hermano) | **CONGELADA v1** (ADR-0009) |
| `GET /v1/channels/{channel}/latest` (manifest firmado JSON) | estable v1 |
| `GET /v1/channels/{channel}/{version}/manifest.minisig` (firma) | estable v1 |
| `GET /v1/channels/{channel}/{version}/{arch}/kernel.img.zst` | estable v1 |
| `GET /v1/channels/{channel}/{version}/{arch}/rootfs.tar.zst` | estable v1 |
| `GET /v1/channels/{channel}/{version}/{arch}/delta-from-{prev}.zst` (opcional) | estable v1 |

## 4. Dependencias

- Runtime: object storage (S3-compatible o disk), nginx, minisign verification toolchain.
- Build: cargo + rust 1.79.

## 5. Configuración

- `/etc/winxos-update/config.toml` (storage backend, keys, canales habilitados).
- TLS via certbot.

## 6. Privacidad y seguridad

- **Anonimato request** (sin HWID, sin user-agent identifying); cliente `winxos-update` envía solo `arch` + `current_version` + `channel`.
- Logs IP rotados <7 días, anonimizados.
- Manifest verification minisign **antes** de servir blob (defensa lado servidor también).
- Validación de manifests firmados: rebajado/replay attack bloqueado por `version` monotónica + signed timestamp.

## 7. Empaquetado y build

- Imagen contenedor + systemd unit.
- Despliegue CI desde repo hermano.

## 8. Tests

- Conformance: `winxos-update v1.0` contra mock server.
- Validar firma minisign en cada manifest servido.
- Carga: 500 req/s manifest + sustained 50 MB/s blob.

## 9. Métricas

| Métrica | v1.0 |
|---|---|
| Uptime | >99.9% |
| Latencia p95 manifest | <100 ms |
| Throughput blob delivery | >100 MB/s |

## 10. Gaps

- IU.1: OpenAPI YAML formal en repo hermano.
- IU.2: Política rollback canal (cómo retirar release rota).
- IU.3: Mirror geo-distribuido.
- IU.4: Signing ceremony para `release.key` documentada.

## 11. Referencias

- [../07_WinX_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md).
- [../decisions/ADR-0044-store-and-update-server.md](../decisions/ADR-0044-store-and-update-server.md).
- [tier1-system-base.md §10 (winxos-update)](tier1-system-base.md) — cliente.

---

**Última actualización**: 2026-06-24 (rev. coherencia rc12)
