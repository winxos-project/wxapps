# ADR-0003: Privacidad por diseño — cero telemetría, deny-all firewall, inferencia 100% local

- **Estado**: aceptado
- **Tier afectado**: transversal (0, 1, 2, 3, 4)
- **Autores**: @core-team
- **Fecha**: 2026-05-18
- **Supersede**: —
- **Documentos relacionados**: [README.md](../../README.md), [.github/PROJECT-GUIDELINES.md §5](../../.github/PROJECT-GUIDELINES.md), [01_Arquitectura_Kernel.md §4.2](../01_Arquitectura_Kernel.md), [08_InterWinX_com.md](../08_InterWinX_com.md)

---

## Contexto

Los SOs de escritorio mainstream (Windows, macOS, Ubuntu, ChromeOS) incluyen por defecto:

- Telemetría obligatoria u opt-out con sub-canales no documentados.
- Identificadores hardware estables (HWID, MAC, advertising ID) enviados a servidores del fabricante.
- Servicios cloud activados por defecto (sincronización, búsqueda, asistente IA remoto).
- Crash reporting con dumps que pueden incluir datos sensibles.

Esto es incompatible con el público objetivo de WinX: desarrolladores, sysadmins, investigadores, profesionales con cargas de trabajo confidenciales, y usuarios que rechazan el modelo extractivo de datos.

Además, la creciente integración de IA en SOs amplifica el riesgo: agentes con acceso a ficheros, registro, procesos y red **no deben** poder filtrar contexto fuera del host.

## Decisión

WinX adopta **privacidad por diseño** como principio fundacional, materializado en tres pilares no negociables:

### 1. Cero telemetría

- **Prohibido** añadir cualquier endpoint de telemetría, analytics, crash reporting remoto o A/B testing en código WinX original o en forks upstream.
- Si un fork upstream incluye telemetría, el fork WinX la **elimina** y mantiene el parche (`patches/0XXX-disable-telemetry.patch`).
- Build-time flag `WINX_TELEMETRY=OFF` obligatorio en todos los binarios. Su valor solo puede ser `OFF` en releases oficiales; un binario con `ON` falla la verificación de release.
- **Prohibido** generar o transmitir HWID, UUID hardware, MAC, IMEI o cualquier fingerprint estable fuera del host.
- **Prohibido** dependencias que requieran cuenta cloud (Google, Microsoft, GitHub, Apple) para funcionar. Las cuentas son opt-in para features secundarias.

### 2. Red: deny-all por defecto

- Firewall `nftables` arranca en política `deny-all` salvo:
  - Loopback (`lo`).
  - DNS-over-HTTPS al resolver configurado (Unbound local por defecto).
  - Servicios explícitamente whitelisted por el usuario.
- Cualquier nueva llamada de red saliente en código WinX requiere:
  1. Justificación en PR.
  2. Entrada en la whitelist de auditoría `tools/privacy/network-whitelist.toml`.
  3. Aprobación humana (`.github/PROJECT-GUIDELINES.md §8.3`).
- Test CI obligatorio por release: `tcpdump` durante 24 h de funcionamiento básico → **cero bytes de egress no autorizados**.

### 3. Inferencia IA 100% local

- JarWinX (asistente IA del sistema, ver [ADR-0007](ADR-0007-rebranding-winxos-jarwinx.md)) ejecuta **toda** inferencia en el host: Ollama + llama.cpp + whisper.cpp + Piper.
- Sin servicio cloud LLM obligatorio. Si el usuario configura uno externo (opt-in explícito), aparece banner persistente en JarWinX Shell indicándolo.
- AKI / MCP Broker (Tier 0) **no acepta** conexiones TCP/UDP/QUIC: solo `UNIX socket /run/winx/aki.sock` (ver [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md)).
- Federación inter-WinX vía [JarWinX Mesh](../08_InterWinX_com.md) es **opcional**, deshabilitada por defecto, deny-all por peer y por capability.
- Auditoría inmutable de toda acción IA en `/var/log/winx/aki-audit.log` (append-only, hash chain).

### 4. Reglas adicionales para contribuidores

- Comentarios `// TELEMETRY:` o similares en código son señal de revisión obligatoria.
- Tests de privacidad en `tests/privacy/` (egress, leak HWID, strings telemetría en binarios) son **bloqueantes** en CI.
- Cualquier dependencia third-party se evalúa contra "telemetry?" en el PR review.

## Alternativas consideradas

### Alternativa A — Telemetría opt-out (como Ubuntu/Fedora)
- Pros: datos diagnósticos valiosos para el equipo; reduce fricción de onboarding.
- Contras: los usuarios no son conscientes de lo que se transmite; los metadatos son explotables; rompe el posicionamiento diferencial de WinX; incompatible con entornos de compliance estricto.
- **Descartada**: incompatible con el objetivo de privacidad total y el público objetivo de WinX.

### Alternativa B — Telemetría opt-in con sandbox
- Pros: permite obtener telemetría de usuarios que consienten; sandbox reduce riesgo.
- Contras: la infraestructura de telemetría es un vector de ataque; la reputación de WinX quedaría vinculada a una promesa frágil; complejidad de auditoría constante.
- **Descartada**: la promesa "opt-in seguro" es difícil de sostener a largo plazo y no vale el coste reputacional.

### Alternativa C — Firewall permissive-default con whitelist de telemetría conocida
- Pros: mayor compatibilidad con apps de terceros fuera de la caja.
- Contras: las conexiones "bien intencionadas" incluyen telemetría silenciosa de dependencias; no cumple el requisito de auditoría CI.
- **Descartada**: el deny-all es la única forma verificable de garantizar cero egress no autorizado.

### Alternativa D — Inferencia IA híbrida (local + nube opt-in, habilitado por defecto)
- Pros: mejor experiencia para usuarios con hardware modesto.
- Contras: habilitar por defecto convierte WinX en otro SO más con IA en la nube; el consentimiento "por defecto" no es consentimiento real.
- **Descartada**: la inferencia local es un requisito fundacional, no una feature. Nube es opt-in explícito con banner persistente.

## Consecuencias

### Positivas

- Diferenciación clara frente a Windows/macOS/ChromeOS.
- Aceptabilidad en entornos profesionales con compliance estricto (legal, sanitario, defensa).
- Reducción drástica de la superficie de ataque y de cadenas de suministro.
- Coherencia interna: usuarios y agentes IA confían en el mismo modelo.

### Negativas / riesgos

- Algunas features esperadas en mainstream **no existen** en WinX (recomendaciones cloud-driven, sincronización automática, búsqueda federada por defecto). Documentar y explicar.
- Inferencia local exige hardware razonable (CPU/GPU). Mitigación: modelos pequeños por defecto (Llama 3 8B, whisper base), upgrades opt-in.
- Mantenimiento de parches "anti-telemetría" en forks upstream (Firefox ESR, Thunderbird, VSCodium, etc.). Mitigación: usar variantes ya escrubadas cuando existen.

### Acciones derivadas

- [x] Crear `tools/privacy/network-whitelist.toml` + generador `gen-nft-ruleset.py` + gate CI (`privacy-audit.yml` job `firewall`). 2026-06-27
- [ ] Implementar tests en `tests/privacy/` (egress, HWID leak, strings de telemetría en binarios).
- [ ] Documentar en cada fork de upstream el parche anti-telemetría aplicado.
- [x] Configurar Unbound resolver local privacy-first en la imagen base (recursivo validante, DNSSEC, QNAME-min, sin logs; resolv.conf→127.0.0.1; egress del resolver permitido por uid en el firewall). DoT opt-in. (2026-06-27)
- [ ] Implementar `aki-audit.log` con hash chain (append-only) en [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md).

## Verificación

- CI por release: `tests/privacy/egress-check.sh` ejecuta `tcpdump` durante boot + idle 5 min → cero bytes a IPs externas no whitelisted.
- CI por PR: `tests/privacy/binary-scan.sh` escanea binarios en busca de strings de telemetría conocidas (dominios Google/MS/Sentry/Datadog...).
- `strings $(find /usr -name "*.so") | grep -iE "telemetry|analytics|sentry|crashreport"` devuelve cero coincidencias en builds de release.
- Compilación con `WINX_TELEMETRY=ON` falla el check de release (`tools/release/verify-privacy.sh`).

## Referencias

- [.github/PROJECT-GUIDELINES.md §5](../../.github/PROJECT-GUIDELINES.md) — regla operativa.
- [01_Arquitectura_Kernel.md §4.2](../01_Arquitectura_Kernel.md) — modelo de permisos AKI.
- [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md) — AKI UNIX-only.
- [ADR-0007](ADR-0007-rebranding-winxos-jarwinx.md) — JarWinX local.
- [08_InterWinX_com.md](../08_InterWinX_com.md) — federación opt-in.
