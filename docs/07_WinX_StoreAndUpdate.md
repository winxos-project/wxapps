# 07 — WinX Store Server + WinX System Update (VPS Ubuntu)

> Documento de analisis tecnico para dos servicios de backend de WinX desplegados en un VPS Ubuntu:
> 1) WinX Store Server (catalogo y distribucion de paquetes `.wxapp` / `.wxpkg`)
> 2) WinX System Update (actualizaciones de sistema base, kernel y desktop)

Ambos servicios se entregan como **dos repos independientes** dentro de la organizacion WinX,
desplegados en uno o varios VPS Ubuntu 24.04 LTS bajo dominios oficiales separados.

---

## TL;DR

- **Dos backends separados** desplegados en VPS Ubuntu 24.04 LTS:
  - `winx-store-server` → catálogo y distribución de paquetes `.wxapp` y `.wxpkg`.
  - `winx-update-server` → manifests, deltas y rollouts de actualizaciones del SO.
- Dominios oficiales **distintos** (`store.winxos.eu`, `update.winxos.eu`) con
  CDNs separadas para cachear binarios.
- Stack: **Rust (Axum) + PostgreSQL 16 + MinIO + Nginx**.
- Contratos de API **OpenAPI 3.1 congelados v1** (`openapi/store.v1.yaml`,
  `openapi/update.v1.yaml`); cualquier cambio rompe clientes Tier 1 (`winxos-pkg`,
  `winxos-update`, `winxos-store`).
- Firma criptográfica **minisign** obligatoria en todo paquete y manifest.
- **Cero telemetría invasiva**: solo métricas agregadas (downloads/día) sin
  identificadores de equipo.

---

## 0. Referencias a sistemas de apps existentes

El diseño se inspira en sistemas OSS maduros, evitando sus puntos debiles (telemetria, lock-in,
complejidad operativa). Tabla de referencia rapida:

| Sistema | Lo que adoptamos | Lo que evitamos |
| --- | --- | --- |
| **Flathub / Flatpak** ([flathub.org](https://flathub.org)) | OSTree-like delta updates, manifests declarativos, firmas GPG, runtimes versionados | Complejidad de sandbox portals, dependencia de bus session |
| **F-Droid** ([f-droid.org](https://f-droid.org)) | Repos firmados con index estatico, builds reproducibles, anti-features flags | UI cliente vieja, latencia de revision manual |
| **Snap Store** ([snapcraft.io](https://snapcraft.io)) | Canales (`stable`/`candidate`/`beta`/`edge`), refresh automatico, deltas | Backend cerrado (Canonical), telemetria opt-out |
| **Arch AUR + pacman repos** ([archlinux.org/mirrorlist](https://archlinux.org/mirrorlist)) | Mirrors comunitarios, db `repo.db.tar.zst` simple, PKGBUILD reproducible | Sin firma obligatoria en AUR, sin canales |
| **Debian APT + deb822** ([wiki.debian.org/DebianRepository](https://wiki.debian.org/DebianRepository)) | `Release`/`Packages` firmados con `InRelease`, pool por hash, mirror network | Formato textual lento, complejidad de suites |
| **Microsoft Store / MSIX** | Manifest XML por paquete, capabilities declarativas, delta updates en bloque | Cuenta MS obligatoria, telemetria, DRM |
| **Apple App Store / softwareupdate** | Catalogos firmados por arch, deltas binarios eficientes | Walled garden, sin codigo abierto |
| **Chrome OS Omaha** ([github.com/google/omaha](https://github.com/google/omaha)) | Protocolo de update con cohorts, A/B partitions, rollout por porcentaje | Acoplado a Google, telemetria |
| **Mozilla Balrog** ([github.com/mozilla-releng/balrog](https://github.com/mozilla-releng/balrog)) | Reglas declarativas de update, throttling, blocklist | Stack pesado para nuestro tamaño |
| **TUF** ([theupdateframework.io](https://theupdateframework.io)) | Modelo de confianza multi-rol (root/targets/snapshot/timestamp), revocacion | Curva de adopcion alta — usar TUF-lite |

WinX combina: **canales tipo Snap** + **index firmado tipo F-Droid/APT** + **deltas tipo OSTree**
+ **modelo de confianza TUF-lite** + **firma minisign** (en lugar de GPG).

---

## 1. Objetivo y alcance

Estos dos proyectos cubren la distribucion segura de software y de actualizaciones del SO sin romper
las reglas de WinX: privacidad, reproducibilidad, firma criptografica y soporte multi-arquitectura
x86-64 y aarch64.

Objetivos funcionales:

- Publicar paquetes de apps (`.wxapp`) y componentes (`.wxpkg`) para clientes WinX.
- Publicar metadatos y artefactos de update del sistema (Tier 0 y Tier 1, con gates de seguridad).
- Permitir canales `stable`, `beta` y `nightly` con rollback controlado.
- Entregar contenido por HTTPS con validacion de firma en cliente.

Objetivos no funcionales:

- Cero telemetria invasiva. Solo logs operativos anonimizados del servidor.
- Alta disponibilidad para descarga de metadatos y binarios.
- Integridad end-to-end (minisign + hashes SHA-256/512 + manifests inmutables).
- Escalado horizontal simple sobre VPS Ubuntu.
- Mirror-friendly: cualquier tercero puede replicar todo el contenido publico via `rsync` o HTTP.

---

## 2. Dominios y esquema de URLs

### 2.1 Dominios oficiales (propuesta)

| Dominio | Servicio | Notas |
| --- | --- | --- |
| `store.winxos.eu` | API + UI web del Store | HTTPS publico, sin auth para read |
| `cdn.store.winxos.eu` | Descarga de artefactos `.wxapp` / `.wxpkg` | Servido por Nginx o CDN edge |
| `update.winxos.eu` | API de System Update | HTTPS publico, manifests firmados |
| `cdn.update.winxos.eu` | Descarga de bundles de sistema | Separado del Store |
| `mirror.winxos.eu` | Indice de mirrors comunitarios | Lista firmada `mirrors.json` |
| `keys.winxos.eu` | Distribucion de claves publicas minisign + TUF root | Pinned en cliente, rotacion documentada |
| `status.winxos.eu` | Pagina de estado operativo | Sin telemetria, datos agregados |

Dominios alternativos sugeridos si `winxos.eu` no esta disponible: `winx.systems`, `winxos.org`, `getwinx.org`.

### 2.2 Esquema de URLs Store

```
https://store.winxos.eu/v1/index/{channel}/{arch}/index.json[.minisig]
https://store.winxos.eu/v1/index/{channel}/{arch}/index.json.zst
https://store.winxos.eu/v1/packages/{package_id}
https://store.winxos.eu/v1/packages/{package_id}/versions
https://store.winxos.eu/v1/packages/{package_id}/versions/{version}
https://store.winxos.eu/v1/search?q=...&category=...&arch=...&channel=...
https://store.winxos.eu/v1/publishers/{publisher_id}
https://store.winxos.eu/v1/categories

https://cdn.store.winxos.eu/pool/{ab}/{cd}/{sha256}.wxpkg
https://cdn.store.winxos.eu/pool/{ab}/{cd}/{sha256}.wxapp
https://cdn.store.winxos.eu/pool/{ab}/{cd}/{sha256}.minisig
https://cdn.store.winxos.eu/icons/{package_id}/{size}.webp
https://cdn.store.winxos.eu/screenshots/{package_id}/{n}.webp
```

Donde `{ab}` y `{cd}` son los dos primeros y siguientes dos caracteres del `sha256` (pool tipo Debian).
Canales validos: `stable`, `beta`, `nightly`. Arquitecturas: `x86_64`, `aarch64`.

### 2.3 Esquema de URLs System Update

```
https://update.winxos.eu/v1/channels
https://update.winxos.eu/v1/manifest/{channel}/{arch}/latest.json[.minisig]
https://update.winxos.eu/v1/manifest/{channel}/{arch}/{build_id}.json[.minisig]
https://update.winxos.eu/v1/rollback/{channel}/{arch}
https://update.winxos.eu/v1/policy/{channel}
https://update.winxos.eu/v1/revocations.json[.minisig]

https://cdn.update.winxos.eu/builds/{arch}/{channel}/{build_id}/full.img.zst
https://cdn.update.winxos.eu/builds/{arch}/{channel}/{build_id}/delta-from-{prev_build}.zst
https://cdn.update.winxos.eu/builds/{arch}/{channel}/{build_id}/manifest.json.minisig
https://cdn.update.winxos.eu/builds/{arch}/{channel}/{build_id}/SBOM.spdx.json
```

Protocolo cliente: HTTP/2 obligatorio, HTTP/3 (QUIC) recomendado. Range requests obligatorios
para resume de descarga.

---

## 3. Relacion con tiers WinX

| Servicio | Rol principal | Impacto en WinX |
| --- | --- | --- |
| WinX Store Server | Distribucion de apps y addons (Tier 4) + paquetes opcionales | No bloquea boot |
| WinX System Update | Actualizacion de sistema base (Tier 0/1) y componentes de desktop (Tier 2) | Critico, pero con rollback |

Regla de seguridad operativa:

- El Store nunca debe forzar update de componentes criticos del kernel.
- System Update y Store comparten mecanismos criptograficos, pero mantienen pipelines separados.
- Las claves de firma de Store y Update son **distintas** y rotan en ciclos independientes.

---

## 4. Proyecto A: WinX Store Server

### 4.1 Responsabilidad

Backend para discovery, indice, firma de metadata y distribucion de paquetes WinX:

- Catalogo de apps y paquetes por arquitectura.
- Busqueda y filtros por categoria, licencia, maintainer, version y compatibilidad.
- Entrega de manifests firmados y artefactos binarios.

### 4.2 Repositorio de codigo (GitHub/Gitea)

Repo unico: `winx-org/winx-store-server`.

```
winx-store-server/
├── crates/
│   ├── store-api/             # binario principal Axum (HTTP API)
│   ├── store-core/            # logica de dominio (packages, versions, channels)
│   ├── store-db/              # acceso PostgreSQL (sqlx + migraciones)
│   ├── store-storage/         # abstraccion S3/MinIO/filesystem
│   ├── store-index/           # generador de index.json firmado
│   ├── store-signer/          # wrapper minisign (offline + online verify)
│   └── store-cli/             # admin CLI (winx-storectl)
├── migrations/                # SQL versionado
├── deploy/
│   ├── docker-compose.yml
│   ├── nginx/
│   ├── systemd/
│   └── ansible/
├── openapi/store.v1.yaml      # contrato OpenAPI 3.1
├── docs/
│   ├── architecture.md
│   ├── publisher-guide.md
│   └── mirror-guide.md
└── tests/                     # integracion multi-arch
```

### 4.3 Componentes sugeridos

| Componente | Tecnologia recomendada | Motivo |
| --- | --- | --- |
| API Store | Rust (Axum/Actix) | Seguridad de memoria, rendimiento, tipado fuerte |
| Metadata DB | PostgreSQL 16 | Consultas de catalogo y versionado |
| Objeto binario | MinIO S3-compatible o filesystem + Nginx | Simplicidad y coste bajo en VPS |
| Cache | Redis (opcional) | Reducir latencia para queries de catalogo |
| Search index | Tantivy o Postgres FTS | Integracion con stack WinX |
| Reverse proxy | Nginx o Caddy | TLS, rate limiting, compresion |

### 4.4 Layout del filesystem en el VPS

```
/srv/winxos-store/
├── data/
│   ├── pool/                  # artefactos por hash (ab/cd/sha256.wxpkg)
│   ├── icons/
│   ├── screenshots/
│   └── incoming/              # uploads firmados pendientes de publicar
├── index/
│   ├── stable/x86_64/index.json{,.minisig,.zst}
│   ├── stable/aarch64/index.json{,.minisig,.zst}
│   ├── beta/...
│   └── nightly/...
├── keys/
│   ├── store.pub              # clave publica minisign actual
│   └── store.pub.history      # historial firmado de rotaciones
├── logs/
└── tmp/

/etc/winxos-store/
├── store.toml                 # config principal
└── publishers.d/              # ACLs por publisher
```

El directorio `data/pool` es replicable directamente via `rsync` por mirrors terceros.

### 4.5 API minima (v1) — OpenAPI 3.1

| Endpoint | Metodo | Uso |
| --- | --- | --- |
| `/v1/index/{channel}/{arch}/index.json` | GET | Indice global firmado por canal y arquitectura |
| `/v1/packages/{id}` | GET | Metadata de paquete |
| `/v1/packages/{id}/versions` | GET | Historial de versiones |
| `/v1/packages/{id}/versions/{version}` | GET | Metadata de version concreta |
| `/v1/search` | GET | Busqueda por texto y filtros |
| `/v1/publishers/{id}` | GET | Info de publisher |
| `/v1/categories` | GET | Taxonomia oficial |
| `/v1/admin/publish` | POST | Publicar (mTLS + token, ACL por publisher) |
| `/v1/admin/revoke` | POST | Revocar version (mTLS + token, audit log) |

Campos clave de metadata por paquete (formato JSON):

```jsonc
{
  "package_id": "org.example.miapp",
  "name": "Mi App",
  "publisher": "example.org",
  "license": "MIT",
  "categories": ["productivity"],
  "versions": [{
    "version": "1.2.3",
    "build_id": "20260518.1",
    "arch": "x86_64",
    "channel": "stable",
    "min_winx_version": "1.0.0",
    "dependencies": [{"id": "webkit-jsc", "semver": ">=2.44"}],
    "sha256": "...",
    "sha512": "...",
    "size": 12345678,
    "url": "https://cdn.store.winxos.eu/pool/ab/cd/<sha256>.wxapp",
    "signature": "<minisig>",
    "published_at": "2026-05-18T10:00:00Z",
    "revoked": false
  }]
}
```

### 4.6 Flujo de publicacion

1. Builder produce `.wxpkg`/`.wxapp` reproducible (SOURCE_DATE_EPOCH).
2. Pipeline calcula `sha256`/`sha512` y firma manifest con minisign **offline key**.
3. Maintainer hace `POST /v1/admin/publish` via mTLS con artefacto + manifest firmado.
4. Servidor verifica firma, deposita en `pool/` por hash y actualiza DB.
5. Job regenera `index.json` del canal, lo firma y publica.
6. Cliente WinX descarga `index.json[.minisig]`, valida firma, descarga paquete, valida hash.

---

## 5. Proyecto B: WinX System Update

### 5.1 Responsabilidad

Canal de actualizacion del sistema operativo con politicas mas estrictas que Store:

- Publicar snapshots/update bundles de sistema por arquitectura.
- Exponer manifests de update con dependencias, prerequisitos y scripts permitidos.
- Gestionar estrategias A/B, rollback y ventanas de mantenimiento.

### 5.2 Repositorio de codigo (GitHub/Gitea)

Repo unico: `winx-org/winx-update-server`.

```
winx-update-server/
├── crates/
│   ├── update-api/            # binario principal Axum
│   ├── update-core/           # dominio: builds, channels, rollouts
│   ├── update-db/             # PostgreSQL (schema 'update')
│   ├── update-storage/        # S3/MinIO bucket 'system-updates'
│   ├── update-policy/         # motor de reglas (cohorts, rollout %)
│   ├── update-deltagen/       # generador de deltas (bsdiff/zstd)
│   ├── update-signer/         # firma de manifests (minisign offline)
│   └── update-cli/            # admin CLI (winx-updatectl)
├── policies/                  # reglas declarativas YAML firmadas
├── migrations/
├── deploy/
│   ├── docker-compose.yml
│   ├── nginx/
│   └── systemd/
├── openapi/update.v1.yaml
├── docs/
│   ├── architecture.md
│   ├── release-manager.md
│   └── rollout-strategy.md
└── tests/
```

### 5.3 Componentes sugeridos

| Componente | Tecnologia recomendada | Motivo |
| --- | --- | --- |
| Update API | Rust (servicio separado del Store) | Separacion de riesgos y blast radius |
| Update metadata DB | PostgreSQL schema independiente | Trazabilidad de releases |
| Artifact store | MinIO bucket dedicado `system-updates` | Aislamiento de artefactos criticos |
| Policy engine | Reglas declarativas en TOML/YAML firmadas | Control de rollout y bloqueos |
| Notifier | SSE/WebSocket opcional | Aviso de updates al cliente |

### 5.4 Layout del filesystem en el VPS

```
/srv/winxos-update/
├── data/
│   ├── builds/
│   │   ├── x86_64/stable/{build_id}/full.img.zst
│   │   ├── x86_64/stable/{build_id}/delta-from-{prev}.zst
│   │   ├── x86_64/stable/{build_id}/manifest.json.minisig
│   │   ├── x86_64/stable/{build_id}/SBOM.spdx.json
│   │   └── aarch64/...
│   └── incoming/
├── manifests/
│   ├── stable/x86_64/latest.json{,.minisig}
│   ├── stable/aarch64/latest.json{,.minisig}
│   └── beta/...
├── policies/
│   └── {channel}.yaml.minisig
├── revocations.json.minisig
├── keys/
│   └── update.pub
└── logs/

/etc/winxos-update/
├── update.toml
└── release-managers.d/
```

### 5.5 API minima (v1) — OpenAPI 3.1

| Endpoint | Metodo | Uso |
| --- | --- | --- |
| `/v1/channels` | GET | Canales disponibles |
| `/v1/manifest/{channel}/{arch}/latest.json` | GET | Manifest de la ultima release firmado |
| `/v1/manifest/{channel}/{arch}/{build_id}.json` | GET | Manifest de build especifica |
| `/v1/rollback/{channel}/{arch}` | GET | Ultimo punto de rollback valido |
| `/v1/policy/{channel}` | GET | Politicas activas (rollout %, cohorts) |
| `/v1/revocations.json` | GET | Lista global de revocaciones |
| `/v1/admin/publish` | POST | Publicar build (mTLS + token release-manager) |
| `/v1/admin/promote` | POST | Promover build entre canales |
| `/v1/admin/pause` | POST | Pausar rollout activo |

Campos clave del manifest de update:

```jsonc
{
  "winx_version": "1.0.3",
  "build_id": "20260518.1",
  "arch": "x86_64",
  "channel": "stable",
  "release_date": "2026-05-18T10:00:00Z",
  "kernel_abi_target": "6.18.1-winx-1",
  "requires_reboot": true,
  "rollback_supported": true,
  "delta_from": ["20260510.2", "20260515.1"],
  "full_image": {"url": "...full.img.zst", "sha256": "...", "size": 524288000},
  "deltas": [{"from": "20260515.1", "url": "...delta...zst", "sha256": "...", "size": 18000000}],
  "sbom_url": "...SBOM.spdx.json",
  "signature": "<minisig>",
  "expires_at": "2026-11-18T00:00:00Z",
  "revocation_list_version": 42
}
```

### 5.6 Estrategia de rollout recomendada

1. `canary` interno (1-5%) — equipo WinX.
2. `beta` externo controlado (opt-in, sin SLA).
3. `stable` por olas (10% -> 25% -> 50% -> 100%).
4. Auto-pause si se supera umbral de fallos (telemetria de exito de update enviada **anonima y agregada**, opt-in).
5. Rollback automatico en cliente si arranque post-update falla 3 veces (A/B partitions).

---

## 6. Arquitectura de despliegue en VPS Ubuntu

### 6.1 Topologia minima (1 VPS, MVP)

- Ubuntu Server 24.04 LTS.
- Podman (preferido) o Docker para aislamiento.
- Nginx frontal con TLS (Let's Encrypt via `certbot` o CA propia).
- 2 servicios backend: `winxos-store-api`, `winxos-update-api` (systemd units).
- PostgreSQL 16 local con schemas `store` y `update`.
- MinIO single-node para artefactos en disco dedicado.

```
            ┌──────────────────────────────────────────┐
            │            VPS Ubuntu 24.04              │
            │  ┌────────────────────────────────────┐  │
  443/HTTPS │  │  Nginx (TLS, rate-limit, cache)    │  │
  ────────► │  └──────┬──────────────┬──────────────┘  │
            │         │              │                 │
            │  ┌──────▼──────┐ ┌─────▼────────┐        │
            │  │ store-api   │ │ update-api   │        │
            │  │ (Rust)      │ │ (Rust)       │        │
            │  └──────┬──────┘ └─────┬────────┘        │
            │         │              │                 │
            │  ┌──────▼──────────────▼────────┐        │
            │  │  PostgreSQL 16 (store|update) │       │
            │  └───────────────────────────────┘       │
            │  ┌───────────────────────────────┐       │
            │  │  MinIO (pool/, builds/)       │       │
            │  └───────────────────────────────┘       │
            └──────────────────────────────────────────┘
```

### 6.2 Topologia recomendada (3 VPS, produccion)

- VPS A `edge-1`: Nginx + APIs Store y Update (stateless, escalable).
- VPS B `db-1`: PostgreSQL primario + replica logica + backups cifrados (restic).
- VPS C `storage-1`: MinIO + worker async (firma de index, generacion de deltas).
- Opcional VPS D `mirror-eu-1`: read-only mirror servido por Nginx + rsync nocturno.

### 6.3 Requisitos orientativos

| Escenario | vCPU | RAM | Disco | Red |
| --- | --- | --- | --- | --- |
| Piloto interno | 4 | 8 GB | 300 GB SSD | 1 Gbps |
| Equipo mediano | 8 | 16 GB | 1 TB SSD | 1 Gbps |
| Produccion base | 16 | 32 GB | 2 TB SSD/NVMe | 2-5 Gbps |

Notas:

- Separar disco de DB y disco de artefactos.
- Habilitar snapshot diario y backup externo cifrado (restic + B2/S3 fuera del VPS).
- Reservar >= 1 TB para artefactos de System Update (full images + deltas historicos).

### 6.4 Stack systemd sugerido

```
winxos-store-api.service          # Rust binary, listen 127.0.0.1:8081
winxos-update-api.service         # Rust binary, listen 127.0.0.1:8082
winxos-store-indexer.timer        # regenera index.json firmado cada N min
winxos-update-promoter.timer      # avanza rollout por % segun policy
minio.service                   # object storage
postgresql@16-main.service
nginx.service
fail2ban.service
ufw.service                     # firewall (allow 22, 80, 443)
```

---

## 7. Seguridad y cumplimiento

Controles obligatorios:

- TLS 1.3 extremo a extremo.
- Firma minisign de todo manifest y payload.
- Claves de firma fuera del VPS (HSM o host offline de release).
- Principle of least privilege en DB, buckets y systemd services.
- Firewall deny-all con whitelist de puertos 443/22 (y 80 solo para ACME si aplica).
- Auditoria de cambios en metadata y publicacion de artefactos.

Controles recomendados:

- mTLS entre proxy y APIs internas.
- WAF basico + rate limit por IP (Nginx `limit_req`).
- SBOM SPDX por release y escaneo CVE en CI (`trivy`, `grype`).
- Lista de revocacion de paquetes/updates comprometidos publicada en `revocations.json.minisig`.
- Modelo TUF-lite: claves separadas para `root`, `targets`, `snapshot`, `timestamp`.
- Auditoria append-only de `publish`/`revoke`/`promote` en tabla `audit_log` + sink WORM.

---

## 8. Modelo de datos simplificado

### 8.1 Store

- `packages` (id, nombre, publisher_id, licencia, categorias).
- `package_versions` (package_id, version, arch, channel, sha256, sha512, size, signature, url, published_at).
- `package_dependencies` (version_id, dep_package_id, semver_range).
- `package_revocations` (version_id, reason, revoked_at).
- `publishers` (id, nombre, contact, pubkey_minisign, verified).
- `audit_log` (id, actor, action, target, payload_hash, ts).

### 8.2 Update

- `system_releases` (build_id, winx_version, arch, channel, abi_target, status).
- `release_payloads` (build_id, payload_type ['full'|'delta'], from_build, hash, size, uri).
- `release_policies` (channel, rollout_pct, pause_flag, constraints_json).
- `rollback_points` (arch, channel, build_id, created_at).
- `revocations` (build_id, reason, revoked_at, list_version).
- `audit_log` (id, actor, action, target, payload_hash, ts).

---

## 9. Integracion con cliente WinX

Cliente Store (`winx-storectl` CLI + UI React+MUI sobre `winx-jr` — ver Tier 3, seccion 13 en [03_Desktop_y_Servicios.md](03_Desktop_y_Servicios.md)):

- Endpoint base configurable en `/etc/winx/store.conf` (default `https://store.winxos.eu`).
- Consulta `index.json[.minisig]` y cachea en `~/.cache/winx/store/`.
- Descarga paquete via `cdn.store.winxos.eu` y valida firma + hash antes de instalar.
- Muestra confianza del publisher y nivel de riesgo (verified, community, unverified).
- Soporta mirrors comunitarios desde `mirror.winxos.eu/mirrors.json`.

Cliente System Update (`winxos-update` daemon Tier 1):

- Endpoint base en `/etc/winx/update.conf` (default `https://update.winxos.eu`).
- Evalua compatibilidad ABI y prerequisitos.
- Descarga delta o full bundle segun estado local.
- Ejecuta update atomico A/B con fallback y rollback automatico.
- Reporta estado tecnico minimo agregado (opt-in, sin identificadores personales).

---

## 10. Observabilidad sin telemetria invasiva

Metricas de servidor permitidas:

- Latencia por endpoint.
- Tasa de errores 4xx/5xx.
- Throughput de descargas.
- Estado de replicas y colas.

Prohibido registrar:

- HWID, seriales, contenido de archivos del usuario, prompts o datos personales.

Retencion recomendada:

- Logs operativos: 7-30 dias.
- Auditoria de publicacion: 180+ dias.

Stack sugerido: Prometheus + Grafana + Loki, todo on-VPS, sin SaaS externo.

---

## 11. Plan de implementacion sugerido

Fase 1 (MVP 6-8 semanas):

- API Store + API Update basicas.
- Firma de manifests y descarga segura.
- Canal `stable` unico.
- Despliegue en 1 VPS Ubuntu.

Fase 2 (8-12 semanas):

- Canales `beta` y `nightly`.
- Rollout por porcentaje y rollback automatico.
- Cache/CDN edge y replica de DB.

Fase 3 (12+ semanas):

- Multi-region mirror.
- Portal de maintainers con flujo de aprobacion.
- Politicas avanzadas por cohortes y hardware.
- Adopcion completa de TUF (root rotation, snapshot/timestamp roles).

---

## 12. Riesgos y mitigaciones

| Riesgo | Impacto | Mitigacion |
| --- | --- | --- |
| Compromiso de clave de firma | Critico | Firma offline, rotacion, revocacion inmediata |
| Corrupcion de artefacto en storage | Alto | Hashes fuertes, verificacion en cliente y servidor |
| Release defectuosa en stable | Alto | Canary + rollout gradual + rollback A/B |
| Saturacion de VPS en pico | Medio/Alto | Cache, rate limit, mirrors y escalado horizontal |
| Inconsistencia Store/Update | Medio | Pipelines separados y contratos API versionados |
| Mirror malicioso sirviendo contenido falso | Alto | Firma en cliente, mirrors solo sirven artefactos validados por hash |

---

## 13. Decisiones recomendadas para arrancar

1. Crear dos repos separados: `winx-org/winx-store-server` y `winx-org/winx-update-server`.
2. Implementar ambos en Rust (Axum + sqlx + tokio).
3. PostgreSQL 16 compartido con schemas separados (`store`, `update`).
4. Almacenar binarios en MinIO compatible S3 y servir descargas via Nginx desde `cdn.*`.
5. Firmar manifests con minisign usando clave offline (host air-gapped o HSM).
6. Empezar en 1 VPS Ubuntu 24.04 LTS con systemd; escalar a 3 VPS en produccion.
7. Reservar dominios `store.winxos.eu`, `update.winxos.eu`, `cdn.store.winxos.eu`, `cdn.update.winxos.eu`, `keys.winxos.eu`.
8. Contrato API congelado v1 via OpenAPI 3.1 en cada repo (`openapi/*.v1.yaml`).

---

**Documentos relacionados**: [01_Arquitectura_Kernel.md](01_Arquitectura_Kernel.md) · [02_Sistema_Base.md](02_Sistema_Base.md) · [03_Desktop_y_Servicios.md](03_Desktop_y_Servicios.md) · [04_Aplicaciones_Addons.md](04_Aplicaciones_Addons.md) · [05_ISO_v1_MVP.md](05_ISO_v1_MVP.md) · [06_Fuentes_OSS.md](06_Fuentes_OSS.md) · [10_Catalogo_Servicios.md](10_Catalogo_Servicios.md) · [11_UpstreamSyncPolicy.md](11_UpstreamSyncPolicy.md)
