# Informe técnico — ¿Tiene sentido blockchain en WinX?

> Análisis de viabilidad y conveniencia de aplicar tecnología blockchain / DLT (Distributed Ledger Technology) en los tres vectores de comunicación e intercambio de información del sistema WinX:
>
> 1. **WinX Store + System Update** (distribución de paquetes y actualizaciones).
> 2. **JarWinX Mesh** (Inter-WinX communication: federación de agentes IA y equipos).
> 3. **IA local / federada** (AKI, JarWinX Shell, inferencia distribuida, contexto compartido).
>
> Estado: **informe exploratorio**. No es ADR. No propone cambios de arquitectura. Sirve como base de discusión previa a cualquier ADR `feat(tierX): blockchain ...`.
>
> Fecha: 25 de mayo de 2026.
> Tier afectado (potencial): 3 + infra (Store/Update). **Tier 0 queda fuera de alcance por política** (ADR-0001, ADR-0005).

---

## 0. TL;DR

| Vector | ¿Blockchain aporta valor real? | Veredicto |
| --- | --- | --- |
| **Store / Update** (integridad y transparencia de paquetes) | Parcial — el 95% del beneficio ya lo dan **minisign + TUF-lite + Sigstore/Rekor (transparency log)** | **NO adoptar blockchain.** Sí adoptar **transparency log append-only verificable** (modelo Rekor / Certificate Transparency). |
| **JarWinX Mesh** (federación de agentes IA, auditoría inter-equipo) | Marginal — los problemas reales (mTLS, capabilities, audit log local) se resuelven mejor con **hash-chain firmada local** | **NO adoptar blockchain.** Sí mantener `mesh-audit.log` como **Merkle log append-only** firmado. |
| **IA local + contexto compartido** (provenance de respuestas, modelos, datasets) | Bajo — afecta latencia y privacidad. Lo útil es **content-addressable storage + firmas**, no consenso distribuido | **NO adoptar blockchain.** Sí adoptar **model cards firmadas + CAS por hash** (estilo OCI / IPFS local). |
| **Pagos / micropagos a publishers del Store** | Nicho — solo si WinX quisiera economía descentralizada de publishers, lo cual **contradice** la política de "cero cuenta cloud obligatoria" | **NO.** Fuera de scope v1.0–v2.0. |
| **Identidad de publishers / desarrolladores** | Limitado — DID/Verifiable Credentials puede tener interés futuro, pero `minisign` + WoT manual cubre v1.0 | **NO ahora.** Reevaluar en v2.0 si la red de publishers crece >1000. |

**Conclusión global**: Blockchain (entendida como ledger replicado con consenso distribuido tipo PoW/PoS/BFT) **no aporta beneficios netos a WinX en ninguno de los tres vectores**. Los problemas reales que la gente suele intentar resolver con blockchain (integridad verificable, transparencia, no-repudio, auditoría inmutable) **ya están resueltos en el diseño actual** con primitivas criptográficas más simples, más rápidas, más privadas y compatibles con la regla de oro de **cero telemetría y cero dependencia cloud**.

Lo que **sí** tiene sentido adoptar es el **subconjunto útil de las ideas blockchain**: árboles de Merkle, hash-chains firmadas, content-addressable storage y *transparency logs* públicos auditables (Rekor-style). Todo ello **sin** consenso distribuido, sin tokens, sin gas, sin nodos validadores.

---

## 1. ¿Qué problema resolvería blockchain en WinX?

Antes de decidir si una tecnología sirve, hay que enumerar los problemas. Para WinX los candidatos son:

| # | Problema | Vector |
| --- | --- | --- |
| P1 | Garantizar que un `.wxpkg` descargado no fue modificado | Store/Update |
| P2 | Garantizar que el servidor del Store no sirve binarios distintos a distintos usuarios (split-view attack) | Store/Update |
| P3 | Auditar quién publicó qué versión y cuándo, de forma no-repudiable | Store/Update |
| P4 | Revocar paquetes maliciosos y propagar revocación de forma confiable | Store/Update |
| P5 | Auditar inter-equipo qué tool MCP federada ejecutó qué peer y con qué argumentos | Mesh |
| P6 | Compartir contexto/snippets entre equipos WinX sin un servidor central | Mesh |
| P7 | Demostrar la procedencia (provenance) de una respuesta IA: qué modelo, qué versión, qué prompts | IA |
| P8 | Pagar a publishers de apps sin pasar por Stripe/PayPal | Store |
| P9 | Identidad descentralizada de publishers (sin GitHub/Google login) | Store |

Solo si una o varias de las propiedades **únicas** de blockchain (consenso bizantino entre partes que no se confían + ausencia de autoridad central + ledger replicado globalmente) resuelven mejor estos problemas, vale la pena pagar su coste (latencia, energía, complejidad, exposición de metadatos).

---

## 2. Análisis por vector

### 2.1 WinX Store + System Update

**Diseño actual** (ver [07_WinX_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md) y [ADR-0044](../decisions/ADR-0044-store-and-update-server.md)):

- Backend Rust+Axum centralizado en VPS Ubuntu (`store.winxos.eu`, `update.winxos.eu`).
- Todo paquete `.wxpkg`/`.wxapp` y todo manifest firmado con **minisign** (Ed25519).
- Modelo de confianza **TUF-lite** (roles root/targets/snapshot/timestamp).
- Mirrors comunitarios posibles (estilo Arch).
- CDN cachea binarios; el índice firmado se valida en cliente (`winxos-pkg`, `winxos-update`).
- Cero telemetría; métricas agregadas anónimas.

**¿Qué problemas quedan abiertos?**

- **P2 (split-view)**: el servidor podría firmar y servir un manifest distinto a un usuario específico (ataque dirigido) y otro al resto. TUF mitiga parcialmente con `timestamp.json` rotativo, pero no lo detecta de forma pública.
- **P3 (auditabilidad pública de publicaciones)**: hoy depende de confiar en los logs del VPS.
- **P4 (revocación)**: TUF tiene `targets` con `expires`, pero la lista de revocados no es auditable globalmente.

**¿Resuelve blockchain estos problemas mejor que las alternativas?**

| Propiedad | Blockchain pública (Ethereum-like) | Blockchain permissioned (Hyperledger) | **Transparency log** (Sigstore/Rekor, CT) | TUF actual |
| --- | --- | --- | --- | --- |
| Detecta split-view | Sí (todos ven el mismo ledger) | Sí | **Sí** (monitores independientes detectan inconsistencias) | No |
| Auditabilidad pública | Sí | Limitada | **Sí** (log append-only firmado, inclusion proofs Merkle) | No |
| Revocación verificable | Sí | Sí | **Sí** (entradas de revocación firmadas) | Parcial |
| Latencia de publicación | Alta (segundos–minutos) | Media | **Baja (ms)** | Baja |
| Coste operativo | Gas / nodos validadores | Cluster de nodos | **Un servicio extra + monitores opcionales** | Ya pagado |
| Privacidad del usuario | **Mala** (cada consulta deja rastro on-chain) | Media | **Buena** (cliente verifica con inclusion proof, no expone identidad) | Buena |
| Compatible "cero cloud obligatoria" | **No** (requiere wallet, RPC público) | No | **Sí** | Sí |
| Compatible reproducible builds | Indiferente | Indiferente | Sí | Sí |

**Conclusión Store/Update**:

- Blockchain **no aporta** ventaja sobre un **transparency log Merkle firmado** (modelo Rekor / Certificate Transparency).
- Las propiedades deseables (detección de split-view, auditoría pública de publicaciones, revocación verificable) se obtienen con un **append-only signed log** operado por el propio WinX + monitores independientes (cualquier mirror puede actuar como monitor).
- **Recomendación**: añadir en v1.x un servicio `transparency.winxos.eu` que publique entradas tipo:
  ```
  {"ts":"...","action":"publish","pkg":"vscodium","version":"1.91.0","arch":"x86_64","sha256":"...","publisher_pubkey":"..."}
  ```
  encadenadas en un árbol de Merkle, firmadas con la clave root TUF, y con `winxos-pkg` verificando inclusion proof antes de instalar. **Sin blockchain, sin tokens, sin consenso.**

### 2.2 JarWinX Mesh (Inter-WinX communication)

**Diseño actual** (ver [08_InterWinX_com.md](../08_InterWinX_com.md)):

- Daemon Tier 3 opcional `jarwinx-meshd`, mTLS + Noise XX, identidades Ed25519.
- Capabilities federadas explícitas (cada tool federada es opt-in con manifest).
- Audit log local `/var/log/winx/mesh-audit.log` append-only "signed chain" (ya previsto).
- Punto-a-punto o malla privada; **sin broker central**, sin discovery global.

**¿Qué aportaría una blockchain?**

| Caso | Justificación blockchain | Alternativa más simple |
| --- | --- | --- |
| Auditoría inmutable inter-equipo | "Que ningún nodo pueda alterar su log" | **Hash-chain firmada** (cada entrada lleva `prev_hash + sig`) replicada bajo demanda al peer. Equivalente, sin red P2P global. |
| Descubrimiento de peers sin servidor central | "DHT/IPFS-style discovery" | mDNS local + pinning manual por fingerprint (ya en diseño). Una DHT global expone metadatos. **Peor para privacidad.** |
| Reputación de peers | "Smart contract de reputación" | WoT (Web of Trust) manual o firmas cruzadas estilo PGP. Más simple, sin exponer la malla al exterior. |
| Coordinación de acciones inter-equipo | "Smart contracts" | RPC MCP con capabilities + commit/rollback application-level. No necesita ledger. |

**Problemas que blockchain *introduciría* en Mesh**:

1. **Viola el principio de "sin telemetría"**: una blockchain pública filtra metadatos (peers, frecuencia de acciones, IPs si no se usa Tor) a observadores externos.
2. **Viola "deny-all por defecto"**: requiere conectividad continua a la red blockchain.
3. **Viola "reversible"**: no se puede "desinstalar" del ledger global lo que ya se publicó.
4. **Latencia**: las acciones federadas requieren respuesta inmediata; un consenso bizantino añade segundos.
5. **Coste operativo + energético**: incompatible con un sistema operativo que apunta a equipos personales y pequeños home-labs.

**Conclusión Mesh**: blockchain **empeora** las propiedades clave de JarWinX Mesh. La auditoría inmutable se consigue con un **Merkle log firmado local + intercambio opcional de raíces firmadas entre peers** (que cualquier auditor humano puede verificar offline).

### 2.3 IA local y contexto compartido

**Diseño actual**:

- AKI (Tier 0) expone tools MCP solo por UNIX socket, deny-all.
- Inferencia 100% local (Ollama, modelos GGUF, etc.). JarWinX Speech idem.
- Modelos descargados son ficheros, podrían distribuirse vía Store con firma minisign.

**Casos donde alguien podría sugerir blockchain**:

| Idea | ¿Aporta valor en WinX? |
| --- | --- |
| "Cada respuesta IA va firmada y publicada en un ledger para garantizar provenance" | **No.** Filtra todas las consultas del usuario. Anti-privacidad. La provenance se logra firmando localmente la tupla `(modelo_hash, prompt_hash, timestamp, output_hash)` en el audit log local. |
| "Los modelos se distribuyen vía IPFS/Filecoin para evitar depender del Store" | **No es blockchain estrictamente**, es CAS. Adoptar CAS por hash es razonable; depender de Filecoin (con tokens) no lo es. Mirror P2P opcional sí, sobre BitTorrent / Webseed firmado. |
| "Inferencia distribuida con pago en tokens entre nodos de la malla" | **No.** Sale del scope WinX. Si se quiere compartir GPU entre amigos, se hace con capabilities Mesh y políticas locales, no con economía tokenizada. |
| "Datasets de fine-tuning compartidos con provenance blockchain" | **No para v1.x.** Si llega el momento, se trata como caso "transparency log de datasets", no como blockchain. |

**Conclusión IA**: blockchain **no resuelve ningún problema real** de la pila IA de WinX y crea riesgos directos sobre la privacidad (P3 del manifiesto WinX: cero telemetría, inferencia local).

---

## 3. Beneficios netos (resumen honesto)

### 3.1 Lo que blockchain *podría* aportar

- **Auditoría pública globalmente verificable** sin necesidad de confiar en un único servidor.
- **No-repudio** de publicaciones (publisher no puede negar haber publicado X).
- **Identidad descentralizada** de publishers (DID) sin GitHub/Google.
- **Mecanismos de pago** descentralizados (si alguna vez se quisiera monetización P2P).

### 3.2 Lo que cuesta

- **Privacidad**: cualquier ledger público filtra metadatos. WinX prohíbe esto.
- **Dependencia cloud / red**: blockchain pública requiere conectividad continua. Anti-MVP, anti-offline.
- **Energía y latencia**: incluso PoS añade latencia de confirmación y nodos validadores.
- **Complejidad operativa**: claves, wallets, nodos light/full, RPC providers (otro single point of failure).
- **Superficie de ataque legal/regulatorio**: tokens implican KYC/AML en muchas jurisdicciones.
- **Mantenimiento upstream**: ningún ecosistema blockchain está alineado con C/Rust kernel-space, Wine, ReactOS o el toolchain WinX. Sería **deuda técnica permanente**.
- **Viola ADR-0003 (privacy by design)** y rozaría violar **ADR-0008** (dependencias OSI) si se eligiera una chain con clausulas de token-utility o CLAs.

### 3.3 Lo que sí merece adoptarse (subset útil de "ideas blockchain")

| Idea | Adopción recomendada en WinX | Donde |
| --- | --- | --- |
| **Hash-chain firmada (append-only signed log)** | Sí | `mesh-audit.log`, `aki-audit.log`, audit IA local |
| **Árbol de Merkle + inclusion proofs** | Sí | Índice del Store, transparency log público |
| **Content-Addressable Storage por hash** | Sí | Pool de paquetes (ya estilo APT pool), caché de modelos |
| **Transparency log público estilo Rekor / CT** | Sí (v1.x o v2.0) | `transparency.winxos.eu` — único componente "blockchain-inspired" justificado |
| **Verifiable Credentials / DID** | Reevaluar v2.0 | Identidad de publishers si crece la red |
| **Consenso distribuido (PoW/PoS/BFT)** | **No** | — |
| **Tokens, gas, smart contracts** | **No** | — |
| **DHT / IPFS pública** | **No** (sí BitTorrent con webseed firmado) | Distribución opcional de paquetes |

---

## 4. Recomendaciones concretas

1. **No abrir ningún ADR para "blockchain en WinX"** en v1.0 ni v1.x. Cualquier propuesta debe presentarse como "transparency log" o "Merkle log firmado", **no** como blockchain.
2. **v1.x — Añadir Transparency Log al Store**: nuevo servicio `transparency.winxos.eu` con API:
   - `GET /v1/log/entries?from=N&to=M`
   - `GET /v1/log/proof?leaf_hash=...` (inclusion proof)
   - `GET /v1/log/sth` (signed tree head, rotado cada N segundos)

   `winxos-pkg` verifica inclusion proof antes de instalar. Cualquier persona puede ejecutar un **monitor** que descarga el log entero y verifica consistencia.
3. **v1.x — Formalizar `mesh-audit.log` como Merkle log firmado**: ya está previsto como "signed chain" en [08_InterWinX_com.md §1.3](../08_InterWinX_com.md); se cierra la spec con formato exacto de entrada, algoritmo de hash (BLAKE3) y rotación de claves.
4. **v1.x — Provenance IA local**: cada respuesta de JarWinX Shell anotada con `(modelo_hash, prompt_hash, output_hash, timestamp, sig)` en log local opcional. Sin red. Sin ledger.
5. **v2.0 — Reevaluar DID para publishers** solo si el catálogo supera ~1.000 publishers activos y la gestión manual de claves minisign se vuelve operativamente cara.
6. **Marcar como anti-patrón explícito** en `PROJECT-GUIDELINES.md §12`: *"Proponer blockchain / DLT con consenso distribuido como solución a problemas de WinX"* → alternativa: "transparency log + firmas + CAS".

---

## 5. Conclusión ejecutiva

WinX **no necesita blockchain** en Store, en Mesh ni en IA. Las propiedades atractivas de blockchain (integridad verificable, no-repudio, auditoría pública) se obtienen con primitivas criptográficas más simples (Merkle logs firmados, transparency logs estilo Rekor, content-addressable storage) que son:

- **Compatibles** con la regla de privacidad total y cero telemetría.
- **Compatibles** con offline-first y arranque mínimo.
- **Más rápidas**, más baratas, más auditables.
- **Sin dependencias** de ecosistemas crypto con tokens, gas, CLAs o jurisdicción regulatoria incierta.

Adoptar blockchain en WinX sería **sobre-ingeniería con coste neto positivo en complejidad y negativo en privacidad**, contradiciendo varios principios fundacionales del proyecto (ADR-0001, ADR-0003, ADR-0005, ADR-0008).

**Recomendación final: descartar blockchain. Adoptar el subset útil (Merkle logs + transparency logs + CAS) bajo nombres propios, sin terminología crypto, en releases v1.x.**

---

## 6. Referencias

- [docs/07_WinX_StoreAndUpdate.md](../07_WinX_StoreAndUpdate.md)
- [docs/08_InterWinX_com.md](../08_InterWinX_com.md)
- [docs/decisions/ADR-0003-privacy-by-design.md](../decisions/ADR-0003-privacy-by-design.md)
- [docs/decisions/ADR-0010-aki-mcp-broker-tier0.md](../decisions/ADR-0010-aki-mcp-broker-tier0.md)
- [docs/decisions/ADR-0045-reproducible-builds-and-signing.md](../decisions/ADR-0045-reproducible-builds-and-signing.md)
- [docs/decisions/ADR-0044-store-and-update-server.md](../decisions/ADR-0044-store-and-update-server.md)
- Sigstore / Rekor — <https://docs.sigstore.dev/logging/overview/>
- Certificate Transparency — <https://certificate.transparency.dev/>
- The Update Framework (TUF) — <https://theupdateframework.io/>
- minisign — <https://jedisct1.github.io/minisign/>
