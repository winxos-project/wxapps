# ADR-0008: Política de ABI Freeze v1.0 (RF3)

- **Estado**: aceptado
- **Tier afectado**: 0, 1, infra
- **Autores**: maintainers WinX
- **Fecha**: 2026-06-01

---

## Contexto

RF3 marca el punto de no-retorno hacia WinX 1.0: todos los contratos públicos
que forman el "ABI del sistema" deben congelarse para que:

1. Los publishers de `.wxpkg` y `.wxtheme` puedan construir contra una API estable.
2. Las apps Win32/WinX-NT puedan asumir IDs de syscall inmutables.
3. Los builds sean comparables y verificables (repro-cert).
4. El sistema de actualizaciones (`winxos-update`) pueda operar sin romper
   instalaciones existentes.

Los contratos candidatos ya existían como borradores (varios documentados como
"FREEZE v1" desde RF0–RF1). RF3 formaliza el proceso de cierre y activa la
maquinaria de protección en CI.

---

## Decisión

### Contratos congelados en RF3 v1.0

| Contrato | Archivo | Estado previo | Acción RF3 |
|---|---|---|---|
| Syscall table NT v1 | `kernel/winx-nt/syscalls.def` | ~450 entradas definidas | **RATIFICADO 2026-06-01 (§8.3)** — 450 entradas FROZEN |
| AKI MCP API v1 | `kernel/aki/` | 40 tools documentadas | **RATIFICADO 2026-06-01 (§8.3)** — 40 tools + aki.ping FROZEN |

> **Catalogo AKI (nota 2026-06-18):** el catalogo VIGENTE es **v1.2 = 43 tools** (40 v1.0 RF3 + `clipboard.*` ADR-0017 + `process.write/resize` ADR-0060 + `jarwinx.aiml_match` ADR-0057). Estado de implementacion: **12 tools reales boot-verificadas / 31 ENOSYS** (NOTAS-INGENIERIA.md §9.25-9.26). Fuente canonica del catalogo: `kernel/aki/src/tools/` + `dispatch.rs`. El broker se reubica a daemon userspace `winx-akid` por [ADR-0071](ADR-0071-aki-kernel-vs-userspace-reevaluation.md).
| Store OpenAPI v1.0.0 | `openapi/store.v1.yaml` | `version: "1.0.0"` | **RATIFICADO 2026-06-01 (§8.3)** en rama protegida |
| Update OpenAPI v1.0.0 | `openapi/update.v1.yaml` | (análogo) | **RATIFICADO 2026-06-01 (§8.3)** en rama protegida |
| Formato `.wxpkg` v1 | `docs/specs/wxpkg-format.md` | borrador v0.1 | **FROZEN RF3** (2026-06-01) |
| Formato `.wxtheme` v1 | `docs/13_Temas_e_Iconografia.md` | spec sin versión | **FROZEN RF3** (2026-06-01) |
| Catálogo iconos FA 7.2.0 | `docs/13_Temas_e_Iconografia.md` + `icons/pin.txt` | pin.txt = 7.2.0 | **FROZEN RF3** (2026-06-01) |
| FS layout + mapeo NT v1 | `docs/12_FileSystem.md` | spec sin versión | **FROZEN RF3** (2026-06-01) |
| Nomenclatura perfiles ISO | `docs/05_ISO_v1_MVP.md` §3 / `ROADMAP.md` §3 | congelada RF0 | Confirmado frozen |
| Identificador mDNS | `apps/jarwinx-mesh/src/` `_jarwinx-mesh._tcp.local.` | congelado RF0 | Confirmado frozen |

### Mecanismo de protección

1. **`freeze-guard.yml`** (`.github/workflows/`) bloquea cualquier PR a `main`
   que modifique los paths listados en la tabla. El job falla con `exit 1`.
2. **`repro-build.yml`** endurecido (RF3): 3 runners, `exit 1` real si hashes
   divergen, `diffoscope` en artefacto adjunto, certificado `repro-cert-<arch>.txt`
   subido al artifact store con retención 90 días.
3. **Excepción del proceso**: para modificar un contrato congelado se requiere:
   a. ADR explícito con número superior (ADR-0038+) con estado "aceptado".
   b. Aprobación de @core-team en el PR (label `abi-change`).
   c. Bump de versión major del contrato afectado (e.g. `WXPKG_VERSION = 2`).
   d. Plan de migración documentado en el ADR.

### Repro-build certificate

`repro-build.yml` emite `repro-cert-<arch>.txt` en cada run de CI exitoso con:

```
REPRO_CERT arch=<arch> runners=A,B,C digest=<sha256-of-hashes> date=<ISO8601>
```

Estos certificados son la evidencia de reproducibilidad para el DoD de RF3.

---

## Consecuencias

- Los contratos marcados **FROZEN RF3** no pueden cambiar hasta v2.0 sin un ADR
  explícito y aprobación humana.
- Los 4 contratos que **requieren aprobación humana §8.3** siguen en estado
  pendiente hasta que el equipo core ratifique. CI no bloquea lectura de esos
  archivos; solo bloquea modificaciones en PRs a `main`.
- Publishers y devkit pueden asumir `.wxpkg` v1 y `.wxtheme` v1 como API estable
  desde este ADR.
- El pipeline de builds nocturnos pasará a fallar (en lugar de advertir) si los
  hashes divergen entre runners.

---

## Referencias

- ADR-0045 (reproducible builds y firma)
- ADR-0044 (Store & Update — contratos OpenAPI)
- ADR-0011 (filesystem virtual namespace)
- ADR-0019 (ntdll fork strategy — referencia a syscalls.def)
- ADR-0010 (AKI MCP broker Tier 0)
- `PROJECT-GUIDELINES.md` §8.3 (requisito aprobación humana)
- `ROADMAP.md` §RF3 (checklist)
