# ADR-0004: Licencia MIT para código WinX original y dependencias solo OSI-approved

- **Estado**: aceptado
- **Tier afectado**: transversal
- **Autores**: @core-team
- **Relacionado**: [ADR-0074](ADR-0074-firmware-nonfree-iso-exception.md) — excepción acotada para firmware de GPU no-libre (GuC/HuC) necesario para el arranque gráfico.
- **Fecha**: 2026-05-18
- **Supersede**: —
- **Documentos relacionados**: [LICENSE](../../LICENSE), [06_Fuentes_OSS.md](../06_Fuentes_OSS.md), [.github/PROJECT-GUIDELINES.md §6](../../.github/PROJECT-GUIDELINES.md)

---

## Contexto

WinX combina código propio + decenas de forks upstream con licencias muy distintas (GPL 2.0, GPL 3.0, LGPL 2.1, MPL 2.0, BSD-2/3, MIT, Apache 2.0, etc.). Sin una política clara de licencias se acumulan problemas:

- Componentes con cláusulas "non-commercial" o "anti-competition" sin OSI approval.
- Mezcla de GPL+ en componentes que se enlazan estáticamente con MIT (contaminación inadvertida).
- CLAs de empresas que rebatean propiedad intelectual (Microsoft CLA, Oracle CLA).
- Dudas sobre redistribución de modelos IA con licencias custom (Meta Llama, etc.).

El proyecto necesita reglas firmes y auditables.

## Decisión

### 1. Licencia del código WinX original: **MIT**

- Texto íntegro: ver [LICENSE](../../LICENSE).
- Header obligatorio en cada archivo nuevo de código propio:

  ```
  // SPDX-License-Identifier: MIT
  // Copyright (c) 2026 WinX OS Project Contributors
  ```

  Equivalentes para C (`/* */`), shell (`#`), TOML (`#`), Markdown (HTML comment).

- Justificación: MIT es la licencia OSS más permisiva ampliamente aceptada, compatible con la mayoría de upstreams y minimiza fricción para distribuidores comerciales e integradores.

### 2. Forks de upstream

- **Mantener headers originales** del upstream.
- Modificaciones a código bajo copyleft (Linux GPLv2, glibc LGPL, Wine LGPL, ReactOS GPL/LGPL) **heredan la licencia upstream**.
- Archivos **nuevos** dentro de un fork: dual MIT + licencia upstream cuando sea compatible. Si el upstream es GPLv2-only y el nuevo archivo va in-kernel, será **GPLv2-only**.
- Documentar todos los parches en `patches/` con cabecera `SPDX-FileCopyrightText:` + `SPDX-License-Identifier:` apropiados.

### 3. Lista cerrada de licencias **permitidas**

| Licencia | Componentes típicos | In-kernel? | Static link MIT? |
| --- | --- | --- | --- |
| MIT | código propio, Bun, opencode, wlroots (parcial) | sí (kernel-MIT) | sí |
| BSD-2/3 | OpenSSL alt, PipeWire libs | sí | sí |
| Apache 2.0 | algunos crates Rust, Candle | userspace | sí (con NOTICE) |
| Mozilla Public License 2.0 | rustls, Thunderbird parts | userspace | sí (per-file) |
| MPL 2.0 | Firefox | userspace | enlace dinámico |
| LGPL 2.1 | glibc, JavaScriptCore | userspace | **solo enlace dinámico** |
| LGPL 3.0 | algunos componentes opcionales | userspace | **solo enlace dinámico** |
| GPL 2.0 (only / +) | Linux kernel, ReactOS code, eSpeak-ng | sí (kernel) | no enlazar a MIT estáticamente |
| GPL 3.0 | userspace tools | userspace | aislado |
| AGPL 3.0 | MinIO, Grafana, Loki (infra externa) | no aplicable | proceso aislado en VPS |
| ISC | algunos crates DNS | userspace | sí |
| Zlib | SDL2 | userspace | sí |

### 4. Prohibido añadir

- Licencias **no OSI-approved** (incluye "Source Available", "BUSL", "SSPL", "Elastic 2", "JSON License", "Confluent Community License").
- Cláusulas **non-commercial** ("CC BY-NC", "anti-competition", "ethical source v1.x", licencias custom de modelos LLM con NC).
- **CLA exclusivos** (Microsoft CLA, Oracle CLA): nunca firmamos CLA con asignación de copyright en upstream-contribs en nombre del proyecto.
- **GPL/AGPL en componentes Tier 0 kernel-space** que no sean Linux mainline (la base Linux ya es GPLv2; añadir más copyleft incrementaría problemas).

### 5. Reglas LGPL y enlace dinámico

- Todo componente LGPL (glibc, JavaScriptCore, GTK4, Qt6 GPL exception cuando aplica) se enlaza **dinámicamente**.
- Empaquetado: `libXXX` en su propio `.wxpkg`, instalable y reemplazable por el usuario final (cumple cláusula LGPL 6).
- Caso explícito: **JavaScriptCore** dentro de `winx-jr` → `libjsc.so` separada (ver [ADR-0035](ADR-0035-bun-as-winx-jr-runtime.md)).

### 6. Modelos IA y datos

- **Modelos LLM**: solo se preinstalan modelos con licencia OSS / Open RAIL-M / similar que permitan redistribución y uso comercial. Llama 3 (Meta Llama License) es aceptable por su redistribución permitida; modelos con restricciones más severas se ofrecen como descarga opt-in del usuario, **no se incluyen en la ISO**.
- **Voces TTS** (Piper): solo voces MIT/CC-BY o equivalentes.
- **Datasets de fine-tuning** (ej. wake word JarWinX, ver [ADR-0007](ADR-0007-rebranding-winxos-jarwinx.md)): los publica el proyecto bajo CC-BY 4.0 con consentimiento explícito de los contribuidores.

### 7. Atribución y third-party notices

- Cada ISO incluye `/usr/share/doc/winx/THIRD-PARTY-NOTICES.txt` con el listado completo de componentes, versión, licencia y copyright.
- Generación automática a partir del SBOM SPDX (ver [ADR-0045](ADR-0045-reproducible-builds-and-signing.md)).
- Disponible también vía `winxos-pkg licenses [paquete]`.

### 8. Proceso para nuevas dependencias

1. PR introduce dependencia.
2. CI ejecuta `cargo deny check` (Rust) / verificación equivalente (npm `license-checker`, C/C++ vendoring).
3. PR review verifica licencia contra esta lista.
4. Si licencia **no listada**: requiere ampliación de este ADR (sucesor) antes de merge.
5. Actualizar [06_Fuentes_OSS.md](../06_Fuentes_OSS.md) con la nueva entrada.

## Alternativas consideradas

### Alternativa A — GPL v3 para código WinX original
- Pros: máxima protección copyleft; garantiza que derivados sean libres.
- Contras: incompatible con GPLv2-only de Linux kernel para código in-kernel; reduce la adopción por empresas que redistribuyen; obliga a derivados a ser GPLv3 (incompatible con muchos upstreams).
- **Descartada**: incompatible con el kernel Linux base (GPLv2-only) y con el objetivo de amplia redistribución.

### Alternativa B — Apache 2.0
- Pros: muy permisiva; cláusula de patentes explícita (protección adicional).
- Contras: incompatible con GPLv2-only sin cláusula "any version" (combinación estaticamente con Linux kernel es problemática); header más verboso.
- **Descartada**: la incompatibilidad con GPLv2-only de Linux en Tier 0 es un bloqueador.

### Alternativa C — Licencias permisivas sin restricción de dependencias (añadir SSPL/BUSL si necesario)
- Pros: acceso a componentes populares como MongoDB, Redis, Elasticsearch.
- Contras: SSPL/BUSL son "open-washing" — no OSI-approved; los usuarios no tendrían libertad de redistribución real; incompatible con el posicionamiento de WinX.
- **Descartada**: violación del principio OSI-only del proyecto.

## Consecuencias

### Positivas

- Cero ambigüedad legal en distribución comercial y mirror de terceros.
- Cadena de licencias auditable vía SBOM.
- Compatibilidad amplia con upstream OSS, minimiza fricción de contribución.
- Cierra la puerta a "open-washing" (SSPL/BUSL).

### Negativas / riesgos

- Algunas dependencias atractivas quedan fuera (ej. MongoDB SSPL, Redis post-2024 RSAL, Elasticsearch SSPL). Mitigación: alternativas OSS (PostgreSQL, Valkey, OpenSearch).
- Empaquetado adicional de libs LGPL (varios `.wxpkg`). Coste operacional, no funcional.
- Trabajo de auditoría continua para evitar regresiones.

### Acciones derivadas

- [ ] Configurar `cargo deny` con la lista de licencias aprobadas de este ADR.
- [ ] Integrar `license-checker` (npm) y equivalente C/C++ en CI.
- [ ] Generar `THIRD-PARTY-NOTICES.txt` automáticamente desde SBOM en el pipeline de release.
- [ ] Revisar todos los modelos LLM preinstalados antes de v1.0 para verificar redistribución permitida.

## Verificación

- `cargo deny check licenses` pasa sin warnings en todos los workspace crates.
- `license-checker --onlyAllow "MIT;BSD-2-Clause;BSD-3-Clause;Apache-2.0;MPL-2.0;LGPL-2.1-only;LGPL-3.0-only;GPL-2.0-only;ISC;Zlib"` pasa en `apps/winx-jr/`.
- `/usr/share/doc/winx/THIRD-PARTY-NOTICES.txt` existe en la ISO y lista todos los componentes.
- `grep -rE "SSPL|BUSL|BSL|non-commercial|proprietary" toolchain/signing/approved-licenses.toml` devuelve cero.

## Referencias

- [LICENSE](../../LICENSE) — texto MIT.
- [06_Fuentes_OSS.md](../06_Fuentes_OSS.md) — catálogo completo por tier.
- [.github/PROJECT-GUIDELINES.md §6](../../.github/PROJECT-GUIDELINES.md) — regla operativa.
- [SPDX License List](https://spdx.org/licenses/).
- [OSI Approved Licenses](https://opensource.org/licenses).
