# Dominio de conocimiento: Criptografía y comunicaciones seguras (WinXOS)

> **Dominio del RAG del sistema de JarWinX** (ADR-0092 §2.5), **no un RAG aparte**. El indexador
> del sistema (`apps/jarwinx-shell`) ingiere `docs/` + `apps/SDK`; estos documentos + el SDK
> `winxos-crypto-provider`/`@winxos/crypto-provider` quedan disponibles para que JarWinX explique,
> genere y opere la criptografía de WinXOS con conocimiento de primera mano.
>
> **Política de origen**: ADR-0091 (Layered Encryption Policy). **Privacidad**: 100 % local, cero red
> (ADR-0003). El corpus **no contiene secretos**, solo documentación de arquitectura.

## Estructura del corpus (ADR-0091 §8.1)

El dominio se compone de **docs WinXOS-autoría** (versionadas aquí) + **specs upstream a ingerir**
(no se reescriben; se indexan desde su fuente durante la ingesta de Fase 1).

### WinXOS — autoría propia (en este repo, ya disponibles)

| Doc | Contenido |
| --- | --- |
| [WinXOS_CryptoProvider_API.md](WinXOS_CryptoProvider_API.md) | Interfaz `WinXCryptoProvider`, crypto-agility, `crypto-policy.json` |
| [WinXOS_ZeroPlaintextMode.md](WinXOS_ZeroPlaintextMode.md) | Guía ZPM (niveles 1–5) y gestión de claves |
| [jarwinx-system-prompt-crypto.md](jarwinx-system-prompt-crypto.md) | Extensión de dominio del system prompt de JarWinX |
| [../decisions/ADR-0091_CryptoPolicy_WinXOS.md](../decisions/ADR-0091_CryptoPolicy_WinXOS.md) | La política (fuente) |
| [../ROADMAP-SEGURIDAD.md](../ROADMAP-SEGURIDAD.md) | Plan de implementación por tier |

### Upstream — a ingerir en Fase 1 (no reescribir; indexar de su fuente)

- **Estándares NIST PQC**: FIPS 203 (ML-KEM), FIPS 204 (ML-DSA), FIPS 205 (SLH-DSA), NIST IR 8545, HQC.
- **Protocolos**: Signal PQXDH + SPQR (Triple Ratchet), Double Ratchet, SimpleX, TLS 1.3 + ML-KEM, WireGuard PQ.
- **Herramientas**: VeraCrypt (arquitectura, algoritmos, volúmenes ocultos), dm-crypt/LUKS2.
- **Teoría**: PQC overview, HNDL, Grover, Shor, retículos (LWE), forward secrecy/PCS, crypto-agility.
- **Modelos de amenaza**: WinXOS threat model, matriz de madurez cuántica, mitigaciones HNDL.

> Procedencia (ADR-0092 §2.8): cada entrada se marca con su origen (usuario / SDK / upstream / inferencia),
> es auditable y borrable. La ingesta upstream respeta licencias (ADR-0004) y no sale del equipo.

## Capacidades habilitadas (ADR-0091 §8.2)

Con este dominio, JarWinX responde con precisión a: "¿qué algoritmo uso para este volumen?",
"¿mi configuración resiste ataques cuánticos?", "¿cómo funciona el Zero-Plaintext Mode?",
"diferencia entre PQXDH y el Triple Ratchet", "¿qué tools del catálogo maneja el vault?".

## Estado (Fase 0)

- [x] Estructura del dominio + docs WinXOS-autoría + system prompt (este directorio).
- [x] SDK `winxos-crypto-provider` (Rust) + `@winxos/crypto-provider` (TS) disponibles para ingesta.
- [ ] **Fase 1**: ingesta efectiva (índice local incremental) de docs + SDK + specs upstream.
