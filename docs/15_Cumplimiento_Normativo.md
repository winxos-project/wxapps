# 15 — Cumplimiento normativo: RGPD, Reglamento IA y otros marcos regulatorios

> **Estado**: borrador v0.1 — revisión legal pendiente antes de v1.0 GA
> **Fecha**: mayo 2026
> **Autor**: equipo WinX (elaborado con asistencia IA)
> **Ámbito**: WinX OS (código + infraestructura) como producto distribuido en la Unión Europea

> ⚠️ Este documento no constituye asesoramiento jurídico. Antes del lanzamiento público en la UE, debe ser revisado por un abogado especializado en privacidad y derecho tecnológico europeo.

---

## Resumen ejecutivo

| Regulación | Estado general | Riesgo | Acción prioritaria |
| --- | --- | --- | --- |
| **RGPD** (Reglamento 2016/679) | ⚠️ Parcial | Medio | Política de privacidad + DPA con hosting |
| **Reglamento IA** (2024/1689) | ✅ Bajo riesgo | Bajo | Documentación técnica JarWinX |
| **Ley de Resiliencia Cibernética (CRA)** | ⚠️ Parcial | Alto (v1.0) | SBOM + proceso de vulnerabilidades |
| **Directiva NIS2** | ✅ Eximidos (v1.0) | Bajo | Monitorizar según crecimiento |
| **ISO 27001** | ❌ No certificado | Medio | Opcional para mercado enterprise |
| **Common Criteria** | ❌ No certificado | Bajo (v1.0) | Diferir a v2.0+ |

---

## 1. RGPD — Reglamento General de Protección de Datos (2016/679)

### 1.1 Modelo de datos de WinX

WinX como sistema operativo tiene un perfil de datos muy inusual:

```
Caso normal (SaaS/app web):
  Usuario → datos → servidor del proveedor → proveedor = responsable del tratamiento

Caso WinX:
  Usuario → datos → disco local del usuario → usuario = responsable de SUS propios datos
```

WinX el producto **no recoge datos de los usuarios finales**. Sin embargo, la infraestructura externa (Store Server, Update Server) sí puede tratar datos personales.

### 1.2 Análisis por componente

#### 1.2.1 WinX OS (cliente)

| Principio RGPD | Art. | Estado | Notas |
| --- | --- | --- | --- |
| Licitud, lealtad, transparencia | 5.1.a | ✅ | OS sin telemetría, código abierto auditable |
| Limitación de finalidad | 5.1.b | ✅ | Los datos del usuario no salen del equipo |
| Minimización de datos | 5.1.c | ✅ | Cero recogida por el sistema en sí |
| Exactitud | 5.1.d | ✅ | N/A para datos de terceros |
| Limitación del plazo de conservación | 5.1.e | ✅ | Datos bajo control exclusivo del usuario |
| Integridad y confidencialidad | 5.1.f | ✅ | Cifrado en tránsito (TLS), audit log con hash-chain |
| Privacidad por diseño | 25 | ✅ | Deny-all firewall, WINX_TELEMETRY=OFF |
| Seguridad del tratamiento | 32 | ✅ | Ed25519 en paquetes y audit log |
| Notificación de brechas | 33/34 | ⚠️ | Solo aplicable a la infraestructura del Store/Update |

**Conclusión cliente OS**: cumplimiento sustancial. WinX es respetuoso con el RGPD por diseño.

---

#### 1.2.2 Store Server y Update Server (infraestructura VPS)

Aquí sí existe tratamiento de datos personales:

| Dato tratado | Base jurídica | Estado | Problema |
| --- | --- | --- | --- |
| Dirección IP al descargar paquetes | Interés legítimo (seguridad) | ⚠️ | Falta política de retención documentada |
| Cuenta de publisher (nombre, email) | Contrato (Art. 6.1.b) | ⚠️ | Falta política de privacidad + formulario de recogida conforme |
| Historial de descargas por publisher | Contrato | ⚠️ | Falta determinación de plazo de retención |
| Logs del servidor | Interés legítimo | ⚠️ | Falta política de retención (máx. recomendado: 30 días) |

**Acciones requeridas para Store/Update Server**:

- [ ] **A1**: Redactar una **Política de Privacidad** pública para `store.winxos.eu` / `update.winxos.eu`. Publicar en `https://winxos.eu/legal/privacy`.
- [ ] **A2**: Implementar **formulario de consentimiento** al registrar cuenta de publisher (checkbox + enlace a política).
- [ ] **A3**: Definir **plazos de retención** para logs (máx. 30 días para IPs), cuentas (mientras activas + 1 año), historial de descargas (1 año fiscal).
- [ ] **A4**: Firmar un **Acuerdo de Encargado del Tratamiento (DPA)** con el proveedor del VPS (ej. Hetzner, OVH, Vultr) que garantice procesamiento en la UE o con garantías adecuadas.
- [ ] **A5**: Implementar endpoint de **ejercicio de derechos**: `POST /v1/account/gdpr-request` (acceso, supresión, portabilidad) en la API del Store Server.
- [ ] **A6**: Documentar el **Registro de Actividades de Tratamiento (RAT)** según Art. 30, por si el proyecto supera los 250 empleados/colaboradores o trata datos de riesgo.

---

#### 1.2.3 IA local (JarWinX Shell, WinX Speech)

| Aspecto | Estado | Notas |
| --- | --- | --- |
| Inferencia 100% local | ✅ | whisper.cpp, winx-models (llama.cpp) — ningún dato sale del equipo |
| Datos de voz (Art. 9 — datos biométricos) | ✅ | Tratados solo localmente; no se almacenan por defecto |
| Transcripciones JarWinX Meet | ✅ | Solo locales (`~/Documents/Reuniones/`) |
| Historial de conversaciones JarWinX | ✅ | `~/.local/share/jarwinx-shell/history.db` — control del usuario |

**Conclusión IA local**: totalmente conforme. La naturaleza local de toda la IA es la mejor garantía posible desde el punto de vista del RGPD.

---

### 1.3 Designación de DPO

El **Delegado de Protección de Datos** es obligatorio cuando (Art. 37):
- La actividad principal consiste en tratamiento a gran escala, o
- Se tratan categorías especiales de datos a gran escala.

Para WinX en v1.0: probablemente **no obligatorio** (proyecto open source, escala inicial reducida). Sin embargo, se recomienda designar un **punto de contacto de privacidad** (`privacy@winxos.eu`) accesible para los interesados.

- [ ] **A7**: Crear alias `privacy@winxos.eu` y configurar proceso de respuesta en <72h (obligatorio para notificaciones de brecha, Art. 33).

---

## 2. Reglamento de IA de la UE — Reglamento (UE) 2024/1689

> El Reglamento IA de la UE entró en vigor el 1 de agosto de 2024. La mayoría de obligaciones aplican desde el 2 de agosto de 2026 (Capítulos III, IV, V, VI, XII) y agosto de 2027 para el resto.

### 2.1 Clasificación de sistemas IA de WinX

#### JarWinX Shell

| Categoría de riesgo | ¿Aplica? | Justificación |
| --- | --- | --- |
| **Prácticas prohibidas** (Art. 5) | ❌ No | WinX no implementa scoring social, manipulación subliminal, vigilancia biométrica masiva |
| **Alto riesgo** (Anexo III) | ❌ No | JarWinX Shell no toma decisiones sobre empleo, crédito, educación, justicia ni infraestructuras críticas |
| **Riesgo limitado** (Art. 50) | ✅ Aplica | JarWinX Shell es un chatbot/asistente que interactúa con usuarios |
| **Riesgo mínimo** | N/A | — |

**JarWinX Shell es un sistema de IA de riesgo limitado.**

#### WinX Speech (STT/TTS)

- Herramienta local de transcripción. No toma decisiones autónomas.
- **Riesgo mínimo**. Sin obligaciones específicas del Reglamento IA.

#### Modelos de lenguaje locales (ejecutados por winx-models)

- WinX **no provee ni entrena** los modelos de lenguaje. El runtime local es **winx-models** (llama.cpp); los modelos GGUF pueden venir horneados en la ISO o ser aportados/descargados por el usuario.
- WinX actúa como **integrador** (deployer), no como proveedor de modelo GPAI.
- La responsabilidad de cumplimiento del modelo GPAI recae sobre el proveedor del modelo (Meta para Llama3, Microsoft para Phi3, etc.).

### 2.2 Obligaciones para sistemas de riesgo limitado (Art. 50)

| Obligación | Estado | Acción |
| --- | --- | --- |
| Informar al usuario que interactúa con IA | ✅ | JarWinX Shell se presenta claramente como IA |
| No inducir a confusión sobre naturaleza IA | ✅ | El branding "JarWinX IA" es explícito |
| Contenido de IA generado: identificación (deepfakes) | ✅ N/A | WinX no genera multimedia sintético por defecto |

### 2.3 Documentación técnica requerida

Para cualquier sistema IA desplegado (incluso riesgo limitado), el Reglamento IA recomienda documentación técnica. Para JarWinX Shell:

- [ ] **B1**: Crear `docs/AIAct_LumeX_TechnicalDoc.md` con:
  - Descripción del sistema (propósito, capacidades, limitaciones).
  - Descripción de los datos de entrada/salida.
  - Arquitectura técnica (modelo base, capa AKI).
  - Riesgos identificados y medidas de mitigación.
  - Información de contacto para reclamaciones.

### 2.4 Obligaciones como deployer (Art. 26)

WinX, al integrar modelos GPAI de terceros via winx-models, es un **deployer**:

| Obligación | Estado | Notas |
| --- | --- | --- |
| Usar el sistema conforme a las instrucciones del proveedor | ✅ | Modelos de terceros con sus respectivas licencias |
| No modificar el sistema IA de forma que aumente el riesgo | ✅ | AKI solo añade herramientas, no modifica el modelo |
| Supervisión humana | ✅ | Toda acción destructiva requiere confirmación del usuario |
| Informar a los usuarios | ⚠️ | Falta documentación de usuario sobre capacidades y limitaciones de la IA |

- [ ] **B2**: Añadir en `user/05_IA_JarWinX.md` (y en la UI de primer arranque de JarWinX Shell) una sección de "Limitaciones conocidas del asistente IA".
- [ ] **B3**: Documentar en la UI que el modelo activo puede cometer errores y que el usuario es responsable de verificar las acciones que confirma.

### 2.5 Modelo de Gobernanza IA (Art. 26.6)

Para organizaciones que despliegan IA de alto riesgo se requiere un sistema de gestión. Para riesgo limitado, se recomienda:

- [ ] **B4**: Designar un **responsable de IA** en el proyecto (`ai-governance@winxos.eu`).
- [ ] **B5**: Crear un proceso interno de revisión antes de añadir nuevas tools MCP que puedan elevar el nivel de riesgo.

---

## 3. Ley de Resiliencia Cibernética (CRA) — Reglamento (UE) 2024/2847

> El CRA es la regulación más relevante para WinX como OS. Aplica a **productos con elementos digitales** (PED) distribuidos en la UE. En vigor desde diciembre 2024; obligaciones de notificación desde septiembre 2026; cumplimiento pleno desde **diciembre 2027**.

### 3.1 Clasificación de WinX bajo el CRA

| Categoría | Descripción | WinX |
| --- | --- | --- |
| **Predeterminados** | Productos sin funciones críticas | No |
| **Importantes - Clase I** (Anexo I) | OS de propósito general para consumidores | ✅ **WinX encaja aquí** |
| **Importantes - Clase II** | Hipervisores, PKI, firewalls industriales | No |
| **Críticos** | Hardware de seguridad certificado | No |

Como **OS de propósito general Clase I**, WinX requiere **evaluación de conformidad por tercero** (a diferencia de la autoevaluación permitida para productos predeterminados).

### 3.2 Obligaciones CRA

| Obligación | Art./Anexo | Estado | Acción |
| --- | --- | --- | --- |
| **Seguridad por diseño** (sin credenciales por defecto, superficie mínima) | Anexo I §1 | ✅ | Cumple: deny-all firewall, sin telemetría |
| **SBOM** (Software Bill of Materials) en formato machine-readable | Anexo I §1(3) | ❌ | No existe aún |
| **Sin vulnerabilidades explotables conocidas** al lanzar | Anexo I §1(2) | ⚠️ | Depende de auditoría antes del release |
| **Actualizaciones de seguridad disponibles** ≥5 años | Anexo I §1(4) | ⚠️ | Compromiso no documentado aún |
| **Proceso de gestión de vulnerabilidades** documentado | Anexo II | ❌ | No existe proceso formal |
| **Notificación de vulnerabilidades activamente explotadas** a ENISA en 24h | Art. 14 | ❌ | No existe proceso |
| **Notificación de incidentes** a CERT/autoridad nacional en 72h | Art. 14 | ❌ | No existe proceso |
| **Documentación técnica** para evaluación de conformidad | Art. 31 | ⚠️ | Parcial (ADRs + docs técnicos) |
| **Declaración de conformidad UE (DoC)** | Art. 28 | ❌ | Requiere evaluación por tercero |
| **Marcado CE** | Art. 30 | ❌ | Requiere DoC previa |
| **Información al usuario sobre actualizaciones y soporte** | Anexo II §7 | ⚠️ | Falta en documentación de usuario |

**Acciones requeridas antes de distribución comercial en UE:**

- [ ] **C1**: **Generar SBOM** en formato SPDX 2.3 o CycloneDX 1.6 para cada release. Integrar en el pipeline `make release`.
  ```bash
  # Propuesta: añadir al Makefile
  sbom: syft scan . --output spdx-json=out/winx-$(VERSION)-sbom.spdx.json
  ```
- [ ] **C2**: Crear `SECURITY.md` formal con:
  - Proceso de reporte de vulnerabilidades (email firmado GPG a `security@winxos.eu`).
  - SLA de respuesta: acuse en 48h, parche en 90 días para críticas.
  - Política de divulgación coordinada (coordinated disclosure).
- [ ] **C3**: Documentar compromiso público de **actualizaciones de seguridad por 5 años** desde el lanzamiento de cada versión mayor.
- [ ] **C4**: Designar un **representante CRA** en la UE (persona física o jurídica) si el proyecto no tiene sede legal en la UE.
- [ ] **C5**: Contratar **organismo de certificación notificado** (Notified Body) para la evaluación de conformidad como OS Clase I antes de distribución en la UE.
- [ ] **C6**: Crear proceso de notificación a **ENISA** y al CERT nacional correspondiente para incidentes de seguridad.

> 📅 **Prioridad temporal**: las obligaciones de notificación (Art. 14) aplican desde septiembre 2026 — antes del objetivo GA v1.0. El cumplimiento pleno (CE marking) aplica desde diciembre 2027.

---

## 4. Directiva NIS2 — Directiva (UE) 2022/2555

La NIS2 aplica a **entidades esenciales e importantes** en sectores críticos (energía, transporte, infraestructura digital, etc.).

### 4.1 ¿Aplica WinX a NIS2?

Para v1.0, **probablemente no** como entidad directamente regulada:
- Las obligaciones recaen sobre las organizaciones que **usan** infraestructuras digitales críticas.
- WinX como proveedor de software podría estar en el ámbito si se clasifica como "proveedor de servicios digitales" a gran escala.

Sin embargo, los clientes enterprise/gobierno que adopten WinX **sí** estarán bajo NIS2 y exigirán evidencias de seguridad del software que usan.

| Aspecto | Estado | Recomendación |
| --- | --- | --- |
| Gestión de riesgos de ciberseguridad | ⚠️ | Documentar proceso formal (input para CRA C2) |
| Gestión de la cadena de suministro | ✅ | Política upstream-sync (ADR-0005) + SBOM (C1) |
| Continuidad del negocio | ⚠️ | Documentar política de versiones LTS |
| Notificación de incidentes | ❌ | Mismo proceso que CRA C6 |

- [ ] **D1**: Crear `docs/LTS_Policy.md` documentando qué versiones tienen soporte LTS y por cuánto tiempo.

---

## 5. ISO 27001 — Gestión de la Seguridad de la Información

WinX actualmente **no está certificado** en ISO 27001. Para v1.0 no es obligatorio, pero puede ser un diferenciador para clientes enterprise.

### 5.1 Controles ISO 27001:2022 ya implementados

| Control | Estado | Evidencia |
| --- | --- | --- |
| A.5.30 Continuidad TI | ⚠️ | Parcial |
| A.8.7 Protección contra malware | ✅ | Deny-all firewall, ClamAV addon |
| A.8.9 Gestión de configuración | ✅ | Reproducible builds, ADRs |
| A.8.25 Ciclo de vida de desarrollo seguro | ✅ | SPDX headers, CI con clippy/shellcheck |
| A.8.26 Requisitos de seguridad de apps | ✅ | AKI permission model, audit log |
| A.8.29 Pruebas de seguridad | ⚠️ | KASAN/UBSAN en CI; falta penetration testing |
| A.5.6 Contacto con autoridades | ❌ | Falta proceso formal (relacionado con C6) |

**Recomendación**: diferir certificación ISO 27001 a v2.0. Implementar controles críticos que coinciden con CRA (SBOM, gestión de vulnerabilidades, proceso de incidentes) como paso previo.

---

## 6. Common Criteria (ISO/IEC 15408)

La evaluación **Common Criteria** (CC) es el estándar internacional para certificar la seguridad de productos de TI. Muy valorado en contratos gubernamentales y defensa.

- **EAL1-EAL2**: básico, coste moderado (~50-100k€).
- **EAL3-EAL4**: riguroso, requerido para muchas licitaciones públicas (~200-500k€).
- **EAL5-EAL7**: formal, para equipamiento crítico de seguridad nacional.

**Recomendación para WinX**: diferir a v2.0. El objetivo inmediato es el marcado CE (CRA) que ya requiere un organismo notificado. Una vez obtenido ese proceso, la documentación sirve de base para CC EAL2.

---

## 7. FIPS 140-3 (Estándares criptográficos NIST)

FIPS 140-3 certifica módulos criptográficos. Obligatorio para contratos con el gobierno federal de EE.UU.

WinX usa:
- **Ed25519** para firmas de paquetes y audit log — algoritmo aprobado FIPS.
- **BLAKE2s** para el hash-chain del audit log — no está en FIPS 140-3; necesitaría cambiarse a **SHA-256** o **SHA3-256** para cumplimiento.
- **TLS 1.3** (OpenSSL) en el Store/Update Server — el módulo OpenSSL tiene validación FIPS disponible.

- [ ] **E1** (si se busca mercado federal US): evaluar cambio de BLAKE2s → SHA3-256 en el audit log del AKI. Requiere ADR.

---

## 8. Plan de acción priorizado

### Antes del lanzamiento v1.0 (crítico)

| # | Acción | Regulación | Responsable propuesto |
| --- | --- | --- | --- |
| C2 | Proceso formal gestión de vulnerabilidades + SECURITY.md | CRA | @core-team |
| A1 | Política de privacidad pública (Store/Update) | RGPD | @legal-contact |
| A4 | DPA con proveedor VPS | RGPD | @infra-team |
| C1 | Generación de SBOM en pipeline release | CRA | @build-team |
| A7 | Alias privacy@winxos.eu + proceso de respuesta | RGPD | @core-team |
| B2/B3 | Limitaciones IA en UI primer arranque y docs | Regl. IA | @ux-team |

### Antes de distribución comercial en UE (CRA deadline sep-2026 para notificaciones)

| # | Acción | Regulación | Responsable propuesto |
| --- | --- | --- | --- |
| C6 | Proceso notificación ENISA / CERT nacional | CRA / NIS2 | @security-team |
| A2/A5 | Formulario consentimiento + endpoints GDPR en Store | RGPD | @backend-team |
| C3 | Política pública de soporte LTS 5 años | CRA | @core-team |
| B1 | Documentación técnica AI Act (JarWinX) | Regl. IA | @ai-team |
| D1 | Política LTS documentada | NIS2 | @core-team |

### Antes de certificación CE (CRA deadline dic-2027)

| # | Acción | Regulación | Responsable propuesto |
| --- | --- | --- | --- |
| C4 | Representante CRA en UE | CRA | @legal-contact |
| C5 | Contratación organismo notificado (Notified Body) | CRA | @legal-contact |
| B4/B5 | Gobernanza IA formalizada | Regl. IA | @ai-team |

---

## 9. Lo que WinX hace bien por diseño

Es importante destacar que la arquitectura de WinX, diseñada antes de que estas regulaciones fueran plenamente aplicables, ya cumple de forma nativa muchos de los requisitos más exigentes:

| Requisito regulatorio | Cómo WinX lo cumple nativamente |
| --- | --- |
| Privacy by Design (RGPD Art. 25) | `WINX_TELEMETRY=OFF` hardcoded; firewall deny-all |
| Datos biométricos de voz protegidos (RGPD Art. 9) | STT/TTS 100% local, sin retención por defecto |
| Supervisión humana de IA (Regl. IA Art. 14) | Confirmación obligatoria para acciones destructivas en AKI |
| Transparencia del sistema IA (Regl. IA Art. 50) | JarWinX es explícitamente identificado como IA |
| Trazabilidad de acciones IA (CRA + Regl. IA) | Audit log append-only con hash-chain Ed25519 |
| Integridad del software (CRA Anexo I) | Paquetes firmados con minisign Ed25519; builds reproducibles |
| Seguridad de la cadena de suministro (CRA / NIS2) | Política upstream-sync (ADR-0005), SPDX headers |
| Sin credenciales por defecto (CRA Anexo I §1) | No hay contraseñas por defecto en ningún componente |

---

## 10. Referencias normativas

| Documento | Enlace |
| --- | --- |
| RGPD (Regl. 2016/679) | https://eur-lex.europa.eu/eli/reg/2016/679/oj |
| Reglamento IA UE (Regl. 2024/1689) | https://eur-lex.europa.eu/eli/reg/2024/1689/oj |
| Ley de Resiliencia Cibernética (Regl. 2024/2847) | https://eur-lex.europa.eu/eli/reg/2024/2847/oj |
| Directiva NIS2 (Dir. 2022/2555) | https://eur-lex.europa.eu/eli/dir/2022/2555/oj |
| ENISA — CRA guidance | https://www.enisa.europa.eu/topics/cyber-resilience-act |
| ISO 27001:2022 | ISO (acceso de pago) |
| Common Criteria portal | https://www.commoncriteriaportal.org |
| NIST FIPS 140-3 | https://csrc.nist.gov/publications/detail/fips/140/3/final |
| SPDX (SBOM format) | https://spdx.dev |
| CycloneDX (SBOM format) | https://cyclonedx.org |
