# ADR-0044: WinX Store Server y WinX System Update como repos hermanos en VPS Ubuntu

- **Estado**: aceptado
- **Tier afectado**: Infraestructura externa (no es un tier WinX)
- **Autores**: @core-team
- **Fecha**: 2026-05-18
- **Supersede**: —
- **Documentos relacionados**: [07_WinXOS_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md)

---

## Contexto

WinX necesita un mecanismo seguro, privado y multi-arquitectura para:

1. Distribuir paquetes `.wxpkg` y apps `.wxapp` de Tier 4.
2. Distribuir actualizaciones del sistema base (Tier 0/1) y de desktop (Tier 2).

Opciones evaluadas:

- **A. Reutilizar Flathub/F-Droid/Snap**: descartado por dependencia de terceros, telemetría y modelo de confianza incompatible.
- **B. Empotrar el backend dentro del repo `winx/`**: descartado por mezclar ciclos de vida muy distintos (SO vs servicio web) y bloat del árbol fuente.
- **C. Dos repos hermanos `winx-store-server` y `winx-update-server` en `winx-org/`, desplegados en VPS Ubuntu, con APIs versionadas OpenAPI 3.1**. **Elegida**.

## Decisión

1. Crear dos repos independientes:
   - `winx-org/winx-store-server`
   - `winx-org/winx-update-server`
2. Implementar ambos en Rust (Axum + sqlx + tokio).
3. PostgreSQL 16 compartido, schemas separados (`store`, `update`).
4. MinIO single-node (MVP) y bucket dedicado por servicio.
5. Nginx frontal con TLS 1.3, rate-limit y cache.
6. Firma de manifests con **minisign** en clave offline (host air-gapped).
7. Modelo de confianza **TUF-lite** (root/targets/snapshot/timestamp), claves `store.pub` y `update.pub` independientes de `iso.pub`.
8. Contratos congelados v1 en `openapi/store.v1.yaml` y `openapi/update.v1.yaml`.
9. Canales `stable`, `beta`, `nightly`. Arquitecturas `x86_64`, `aarch64`.
10. Dominios oficiales: `store.winxos.eu`, `cdn.store.winxos.eu`, `update.winxos.eu`, `cdn.update.winxos.eu`, `mirror.winxos.eu`, `keys.winxos.eu`, `status.winxos.eu`.
11. Cero telemetría invasiva. Métricas operativas agregadas (latencia, 4xx/5xx, throughput) sin HWID/IP de usuario.
12. Cualquier tercero puede mirror el contenido público vía `rsync` o HTTP.

## Alternativas consideradas

### Alternativa A — Reutilizar Flathub / F-Droid / Snap
- Pros: infraestructura existente; comunidad amplia; sin coste de mantenimiento de servidor.
- Contras: dependencia de terceros para funcionalidad crítica del SO; telemetría propia de las plataformas; modelo de confianza incompatible (WinX no puede controlar la firma de sus propios paquetes); Snap requiere snap daemon con conexión a Canonical.
- **Descartada**: dependencia inaceptable de terceros para distribución de componentes de sistema.

### Alternativa B — Backend embebido en el repo `winx/`
- Pros: un solo repositorio; CI unificado.
- Contras: ciclos de vida muy distintos (OS release vs despliegue de backend web); bloat del árbol fuente; el backend web tiene dependencias que no deben entrar en el SO; dificulta el depliegue independiente.
- **Descartada**: mezclar el SO con el backend de distribución es contrario al principio de separación de responsabilidades.

### Alternativa C — Un único servidor Store+Update
- Pros: menos repos; un solo despliegue.
- Contras: blast radius mayor (un bug en Store afecta a Update); schemas de datos muy distintos; canales de release distintos.
- **Descartada**: la independencia de Store vs Update reduce riesgo operacional y clarifica responsabilidades.

## Consecuencias

### Positivas

- Ciclos de release independientes del SO.
- Blast radius reducido: un bug en Store no rompe Update y viceversa.
- Cualquier tercero puede self-hostear su instancia apuntando los clientes con `/etc/winx/store.conf` y `/etc/winx/update.conf`.
- Contratos OpenAPI garantizan compatibilidad cliente/servidor cross-arch.

### Negativas / riesgos

- Operación de 1-3 VPS Ubuntu (coste y mantenimiento).
- Necesidad de procesos de rotación de claves minisign documentados (ver §7 de [07_WinXOS_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md)).
- MinIO y Grafana/Loki son AGPL 3.0: aceptable porque son procesos aislados, no enlazados al cliente.

### Acciones derivadas (reglas operativas)

- Cambios en `openapi/store.v1.yaml` u `openapi/update.v1.yaml` requieren aprobación humana (ver `.github/PROJECT-GUIDELINES.md` §8.3).
- Cambios en esquema de URLs públicas requieren aprobación humana.
- Rotación de claves minisign nunca la ejecuta un agente IA.
- Despliegue en producción nunca lo ejecuta un agente IA.
- Prefijos de commit: `infra/store`, `infra/update`, `infra/cdn`.

## Verificación

- `openapi-validator store.v1.yaml` y `update.v1.yaml` pasan sin errores.
- Tests de integración del cliente `winxos-pkg` contra la API Store en staging.
- Tests del cliente `winxos-update` contra la API Update en staging.
- `curl https://store.winxos.eu/health` devuelve `200 OK` (post-despliegue).
- Audit de tráfico de red: el cliente `winxos-pkg` no envía HWID ni MAC al servidor.
