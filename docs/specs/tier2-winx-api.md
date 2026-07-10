# Spec — `winx-api`

> **Estado**: borrador v0.1
> **Tier**: 2 (app de desarrollo)
> **Owner**: equipo apps nativas
> **ADR**: [../decisions/ADR-0081-winx-api-rest-client.md](../decisions/ADR-0081-winx-api-rest-client.md) · estrategia [ADR-0078](../decisions/ADR-0078-catalog-nativization-strategy.md)

Reemplaza **Postman** (propietario, no OSI — ADR-0004) por un cliente nativo que
comparte modelo con el nodo HTTP de **JarWinX Flow** (ADR-0036). Ver [NATIVIZACION.md §3.2](../NATIVIZACION.md).

---

## 1. Identidad

- Nombre canónico: `winx-api` (kebab) · `WinX API` (UI) · `winx_api` (código).
- Lenguaje: **TypeScript** (UI `.wxapp` React+MUI sobre `winx-jr`).
- Origen: **propio** (MIT).
- Posición: app Tier 2; sin daemon (las peticiones salen del sandbox del runtime).

## 2. Responsabilidades

- **Hace**: colecciones de peticiones HTTP/REST, entornos y variables, historial, assertions/tests, generación de snippets; import de colecciones Postman y specs OpenAPI 3.1.
- **No hace**: cuenta/nube ni colaboración online; no es un proxy; no almacena secretos sin cifrar.

## 3. Interfaces públicas

| Interfaz | ABI |
|---|---|
| Formato de colección `winx-api` (JSON abierto) | estable v1 |
| Import: **Postman collection v2.1**, **OpenAPI 3.1** | externo |
| Export a paso de flujo `.lflow`/`.jxf` (nodo HTTP de JarWinX Flow) | estable v1 |
| Manifest `.wxapp` (`permissions: ["network:host:<declarado>", "fs.read:~/winx-api"]`) | estable v1 |

## 4. Dependencias

- **Runtime**: `winx-jr`, `winxos-compositor`; Privacy Firewall (whitelist de dominios). Sinergia con `jarwinx-flow` (ADR-0036) — opcional.
- **Build**: `winx-devkit-userspace`, Node/TS toolchain del devkit.
- **Conflictos**: ninguno.

## 5. Configuración

- Colecciones/entornos en `~/winx-api/` (formato abierto).
- `~/.config/winx-api/settings.toml`: proxy opcional, timeouts, almacén de secretos.

## 6. Privacidad y seguridad

- **Telemetría: cero**.
- **Red saliente**: solo los hosts declarados en los permisos del `.wxapp`; bloqueada por el **Privacy Firewall** si no están en whitelist.
- Secretos de entorno cifrados en disco (no en claro); enmascarados en UI/logs.

## 7. Empaquetado y build

- Formato: `.wxpkg` (`.wxapp`, sin sidecar).
- Hash reproducible (ADR-0045): **sí**.
- Firma: `release.key` (minisign).
- Multi-arch: **x86_64 + aarch64** (la UI es arch-agnóstica; el bundle se verifica en ambas).

## 8. Tests

- Import de una colección Postman y una spec OpenAPI; ejecución de sus peticiones.
- Export de una petición a un paso de JarWinX Flow (round-trip de modelo).
- Petición a dominio no permitido → bloqueada por Privacy Firewall.

## 9. Métricas de éxito

- Import de colección de 100 peticiones sin pérdida.
- Reutilización del modelo de petición por JarWinX Flow sin transformación manual.

## 10. Gaps / roadmap

- **v0.1**: peticiones, colecciones, entornos, historial.
- **v0.5**: assertions/tests, import Postman + OpenAPI, export a Flow.
- **v1.0**: runners/secuencias, almacén de secretos cifrado; multi-arch verde.
- TODOs en [../PENDIENTES.md](../ROADMAP.md).

## 11. Referencias

- ADRs: [ADR-0081](../decisions/ADR-0081-winx-api-rest-client.md), [ADR-0078](../decisions/ADR-0078-catalog-nativization-strategy.md), [ADR-0036](../decisions/ADR-0036-jarwinx-flow-nocode-engine.md), [ADR-0004](../decisions/ADR-0004-license-and-osi-only-dependencies.md)
- Docs: [NATIVIZACION.md](../NATIVIZACION.md), [10_Catalogo_Servicios.md §11.8](../10_Catalogo_Servicios.md)
