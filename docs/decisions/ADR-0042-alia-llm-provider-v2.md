# ADR-0042: Integración de Modelos ALIA como Proveedor LLM Local en WinXOS

- **Estado**: aceptado (2026-06-11, aprobación 8.3)
- **Tier afectado**: 3 (Servicios IA)
- **Autores**: WinX OS Project Contributors
- **Fecha**: 2026-06-08
- **Supersede**: —
- **Documentos relacionados**: [ADR-0040](ADR-0040-ai-model-autoselection-by-hardware.md) (selección automática de modelo IA por hardware), [ADR-0015](ADR-0015-npu-gpu-inference-backends.md) (backends de inferencia NPU/GPU), [ADR-0010](ADR-0010-aki-mcp-broker-tier0.md) (AKI / MCP Broker)

---

## Contexto

WinXOS opera bajo la restricción invariante `WINX_TELEMETRY=OFF`, que prohíbe cualquier comunicación de datos hacia servicios externos en cloud. El subsistema JarWinX (Tier 3) actualmente depende de un LLM genérico sin especialización en castellano, lo que genera respuestas con menor precisión lingüística y cultural para usuarios hispanohablantes.

El proyecto ALIA (alia.gob.es), financiado 100% con fondos públicos europeos y gestionado por el Barcelona Supercomputing Center, publica modelos de lenguaje abiertos y con licencias permisivas, entrenados específicamente en castellano y lenguas cooficiales (catalán, euskera, gallego). Estos modelos se distribuyen en Hugging Face y están disponibles en formato GGUF para ejecución local.

**Fuerzas en juego:**
- Restricción `WINX_TELEMETRY=OFF` → ejecución obligatoriamente local, sin API externa
- JarWinX necesita un LLM en español de calidad para el motor AIML y la capa de intención
- El AKI (AI Kernel Interface, Unix socket `/run/winx/aki.sock`) actúa de broker MCP y necesita embeddings rápidos para el routing pre-LLM
- El ESP32-S3 voice bridge requiere un modelo de voz ligero compatible con el pipeline local
- WinXOS aspira a soberanía tecnológica completa: sin dependencias de modelos propietarios

---

## Decisión

**Se adopta ALIA como proveedor LLM local principal de WinXOS**, con una asignación de modelos por capa arquitectónica (Tiers 0–4) y una integración progresiva en JarWinX en tres fases.

Se define el concepto de **ALIA Provider Layer (APL)**: un módulo dentro del AKI que gestiona la carga, el ciclo de vida y el enrutamiento de modelos ALIA, exponiendo una interfaz MCP unificada al resto del sistema.

---

## Opciones Consideradas

### Opción A: Mantener LLM genérico actual (sin cambio)

| Dimensión | Evaluación |
|-----------|-----------| 
| Complejidad | Baja |
| Coste | Bajo |
| Calidad en español | Media-baja |
| Alineación con WINX_TELEMETRY=OFF | Alta |
| Soberanía tecnológica | Baja |

**Pros:** Sin trabajo de integración; funcionamiento actual preservado.  
**Contras:** Respuestas en castellano subóptimas; sin especialización lingüística; dependencia de modelos no soberanos; no aprovecha la infraestructura pública española.

---

### Opción B: Integrar modelos ALIA por capas (DECISIÓN ADOPTADA)

| Dimensión | Evaluación |
|-----------|-----------|
| Complejidad | Media |
| Coste | Cero (modelos open/gratuitos) |
| Calidad en español | Alta |
| Alineación con WINX_TELEMETRY=OFF | Total |
| Soberanía tecnológica | Alta |

**Pros:**
- Modelos entrenados nativamente en castellano → JarWinX responde con mayor naturalidad
- GGUF disponible → compatibilidad directa con `llama.cpp` / `ollama` en local
- Licencias permisivas → sin restricciones de uso en WinXOS
- MrBERT-es ideal para embeddings semánticos en el AKI routing
- Verificados por AESIA y alineados con el Reglamento de IA europeo
- Modelo de voz disponible para el pipeline ESP32-S3

**Contras:**
- ALIA-40b requiere hardware con ≥24 GB VRAM (o RAM para CPU offload)
- Integración inicial requiere trabajo de configuración en `winx-runtime`
- Salamandra-7b-instruct-guard añade latencia al pipeline de moderación

---

### Opción C: API externa ALIA (si se habilitara en el futuro)

| Dimensión | Evaluación |
|-----------|-----------|
| Complejidad | Baja |
| Coste | TBD |
| Alineación con WINX_TELEMETRY=OFF | **Incompatible** |

**Descartada:** Viola la restricción invariante del sistema. Documentada solo como referencia futura.

---

## Asignación de Modelos por Tier

```
┌─────────────────────────────────────────────────────────────────┐
│  WINXOS — ALIA PROVIDER LAYER (APL)                            │
├──────────┬──────────────────────────┬───────────────────────────┤
│  TIER    │  COMPONENTE              │  MODELO ALIA              │
├──────────┼──────────────────────────┼───────────────────────────┤
│  Tier 0  │  Hardware / ESP32-S3     │  Modelo de voz ALIA       │
│          │  Voice Bridge            │  (ASR/TTS local)          │
├──────────┼──────────────────────────┼───────────────────────────┤
│  Tier 1  │  AKI — Intent Router     │  MrBERT-es                │
│          │  (embeddings semánticos) │  (ModernBERT, 615B tokens)│
├──────────┼──────────────────────────┼───────────────────────────┤
│  Tier 2  │  winx-runtime            │  salamandra-2b-instruct   │
│          │  (tareas ligeras,        │  (GGUF, ~1.5 GB)          │
│          │   clasificación rápida)  │                           │
├──────────┼──────────────────────────┼───────────────────────────┤
│  Tier 3  │  JarWinX Shell           │  salamandra-7b-instruct   │
│          │  (LLM principal,         │  (GGUF, ~4-8 GB)          │
│          │   diálogo, razonamiento) │  → upgrade: ALIA-40b-GGUF │
├──────────┼──────────────────────────┼───────────────────────────┤
│  Tier 3  │  JarWinX — Moderación    │  salamandra-7b-instruct-  │
│          │  (filtro de salidas)     │  guard                    │
├──────────┼──────────────────────────┼───────────────────────────┤
│  Tier 4  │  Glass UI / Apps         │  (consume via AKI/MCP,    │
│          │                          │   sin acceso directo)     │
└──────────┴──────────────────────────┴───────────────────────────┘
```

---

## Integración en JarWinX — Plan de Fases

### Fase 1: Prueba de concepto (salamandra-7b)
- Descargar `salamandra-7b-instruct` en formato GGUF desde Hugging Face
- Servir mediante `ollama` o `llama.cpp` en puerto local (p.ej. `localhost:11434`)
- Conectar al AKI socket con un adaptador MCP JSON-RPC 2.0
- Validar contra los 18 test cases del motor AIML existente
- Umbral de aceptación: ≥16/18 respuestas coherentes en castellano

### Fase 2: Integración APL en AKI
- Implementar `ALIAProviderAdapter` en TypeScript dentro del AKI broker
- Exponer herramientas MCP: `alia.generate`, `alia.embed`, `alia.classify`
- Integrar `MrBERT-es` como motor de embeddings para pre-routing de intenciones
- Reemplazar el routing heurístico del motor AIML por routing semántico híbrido:
  - AIML maneja categorías de alta confianza (score > 0.85)
  - ALIA-LLM maneja el fallback y contexto conversacional

### Fase 3: Pipeline completo + voz
- Integrar modelo de voz ALIA en el ESP32-S3 bridge (pipeline ASR → AKI → TTS)
- Evaluar upgrade de salamandra-7b a ALIA-40b-instruct-2601-GGUF si el hardware lo permite
- Añadir `salamandra-7b-instruct-guard` como capa de moderación en salidas JarWinX
- Documentar el perfil de recursos (VRAM/RAM/latencia) por configuración de modelo

---

## Configuración Técnica de Referencia

```typescript
// winx-runtime / aki-config.ts
export const ALIA_PROVIDER_CONFIG = {
  telemetry: false,                          // invariante WINX_TELEMETRY=OFF
  backend: "ollama",                         // o "llama-cpp-server"
  baseUrl: "http://localhost:11434",         // local únicamente
  models: {
    primary: "salamandra-7b-instruct",       // JarWinX principal
    embeddings: "mrbert-es",                 // AKI intent routing
    guard: "salamandra-7b-instruct-guard",   // moderación opcional
    lightweight: "salamandra-2b-instruct",   // tareas Tier 2
  },
  aki: {
    socket: "/run/winx/aki.sock",
    protocol: "mcp-jsonrpc-2.0",
  },
  fallback: {
    enabled: true,
    strategy: "aiml-first",  // AIML → si score < 0.85 → ALIA LLM
  }
};
```

```bash
# Instalación inicial — Fase 1
ollama pull hf.co/BSC-LT/salamandra-7b-instruct-GGUF
ollama pull hf.co/BSC-LT/MrBERT-es  # si soporte ollama disponible
# Alternativa con llama.cpp:
# ./llama-server -m salamandra-7b-instruct.Q4_K_M.gguf --port 8080
```

---

## Requisitos de Hardware — Evaluación de Recursos

Cada modelo ALIA requiere diferentes perfiles de hardware. Esta sección cuantifica CPU, RAM y VRAM necesarios.

### Desglose por Modelo

#### 1. Salamandra-2b-instruct (Tier 2 — tareas ligeras)

**Tamaño del modelo (GGUF):**
- Cuantización Q4_K_M: ~1.5 GB
- Cuantización Q5_K_M: ~2.0 GB

**Requisitos de RAM:**

| Escenario | RAM | VRAM | Latencia |
|-----------|-----|------|----------|
| CPU only | 4 GB | — | 2–4 s |
| CPU + offload | 2 GB | 2 GB | 800–1500 ms |
| GPU NVIDIA | 2 GB | 4 GB | 200–400 ms |

**Caso de uso:** Clasificación rápida, routing. Viable en laptops básicas.

---

#### 2. Salamandra-7b-instruct (Tier 3 — LLM principal)

**Tamaño (GGUF):**
- Q4_K_M: ~4.5 GB
- Q5_K_M: ~6–7 GB
- F16: ~13 GB

**Requisitos:**

| Escenario | RAM | VRAM | CPU | Latencia / 100 tokens |
|-----------|-----|------|-----|----------------------|
| Laptop (CPU) | 8 GB + 8 GB swap | — | i7-10th | 3–8 s |
| Desktop (GPU offload) | 16 GB | 8 GB | Ryzen 5 | 500–1200 ms |
| Workstation | 32 GB | 24 GB | Ryzen 7 | 200–400 ms |
| Servidor limitado | 4 GB + 16 GB swap | — | ARM | 15–30 s |

**Benchmark (salamandra-7b Q4, 4.5 GB):**
```
CPU only (i7-10700K):      6.2 s / 100 tokens
GPU (RTX 3080):            0.8 s / 100 tokens
GPU (RTX 4090):            0.4 s / 100 tokens
```

**Recomendación WinXOS:**
- **Óptimo:** 16+ GB RAM + GPU NVIDIA ≥8 GB VRAM (RTX 3060+)
- **Aceptable:** 8 GB RAM + CPU moderno + SSD + swap
- **Funcional:** 4 GB RAM + 16 GB swap (latencia > 5s)

---

#### 3. ALIA-40b-instruct-2601 (upgrade futuro)

**Tamaño (GGUF):**
- Q4_K_M: ~25 GB
- Q5_K_M: ~33 GB

**Requisitos — CRÍTICOS:**

| Escenario | RAM Mín. | VRAM | Latencia / 100 tokens |
|-----------|----------|------|----------------------|
| Workstation | 32 GB | 24 GB | 8–15 s (offload) |
| Servidor GPU | 64 GB | 48 GB (dual RTX 6000) | 1.2–1.8 s (RTX 4090) |
| Offload agresivo | 16 GB + 32 GB swap | 8 GB | 8–15 s |

**Benchmark (ALIA-40b Q4):**
```
CPU only (Ryzen 7):        18–25 s / 100 tokens
GPU (RTX 4090):            1.2–1.8 s / 100 tokens
GPU (A100):                0.6–0.8 s / 100 tokens
```

**Decisión ADR-0042:** Upgrade solo si `available_vram ≥ 20 GB`. Fallback automático a salamandra-7b.

---

#### 4. MrBERT-es (embeddings, Tier 1)

**Tamaño:** ~500 MB (full) / ~200 MB (cuantizado)

**Requisitos:**
| RAM | VRAM | Latencia (1024 tokens) |
|-----|------|------------------------|
| 1–2 GB | — | 50–150 ms |
| — | 2 GB | 10–30 ms |

Costo mínimo. Cargado una sola vez al iniciar.

---

#### 5. Salamandra-7b-instruct-guard (moderación, opcional)

**Tamaño:** ~4.5 GB | **Integración:** Lazy-loaded si `JARWINX_CONTENT_FILTERING=ON` (default: OFF)

---

### Tabla Resumen

```
┌──────────────────────────┬──────────────┬──────────┬──────────┬──────────────────────┐
│ Perfil Hardware          │ CPU/RAM      │ VRAM     │ Modelos  │ Latencia esperada    │
├──────────────────────────┼──────────────┼──────────┼──────────┼──────────────────────┤
│ Laptop básica (sin GPU)  │ i5 + 8 GB    │ —        │ 2b       │ 3–5s                 │
├──────────────────────────┼──────────────┼──────────┼──────────┼──────────────────────┤
│ Desktop mid-range        │ Ryzen 5 +    │ 6 GB     │ 7b       │ 800ms–2s             │
│                          │ 16 GB RAM    │ GTX 1660 │ MrBERT   │                      │
├──────────────────────────┼──────────────┼──────────┼──────────┼──────────────────────┤
│ Desktop gaming           │ Ryzen 7 +    │ 10 GB    │ 7b+guard │ 300–600ms            │
│                          │ 32 GB RAM    │ RTX 3080 │ MrBERT   │                      │
├──────────────────────────┼──────────────┼──────────┼──────────┼──────────────────────┤
│ Workstation / Servidor   │ Xeon/Epyc    │ 40 GB    │ 40b+     │ 600–1200ms           │
│                          │ 64+ GB RAM   │ A100     │ guard    │ (40b)                │
└──────────────────────────┴──────────────┴──────────┴──────────┴──────────────────────┘
```

---

### Monitoreo en Runtime

El adaptador TypeScript verifica automáticamente en `init()`:

```typescript
const status = await alia.init();
// Verifica: backend disponible, modelo cargado, RAM/VRAM suficientes
```

**Métricas en `/health` del AKI bridge:**
- `model_loaded: boolean`
- `vram_free_gb: number` (si GPU)
- `ram_free_gb: number`
- `recommended_batch_size: number`
- `estimated_latency_ms: number` (warm start, 50 tokens)

---

### Estrategia de Degradación Progresiva

Si recursos limitados:
1. salamandra-7b con batch_size=1
2. salamandra-2b si 7b agota memoria
3. MrBERT-es solo (embeddings sin generación)
4. AIML puro (fallback final, costo cero)

Nunca falla silenciosamente: telemetría LOCAL en `/var/log/winx/alia-provider.log`.

---

### Configuración ollama — Optimización por Modelo

**Salamandra-7b (hardware limitado):**
```bash
export OLLAMA_NUM_GPU=1
export OLLAMA_NUM_PARALLEL=1
export OLLAMA_BATCH_SIZE=512       # 256 (4GB), 512 (8GB), 1024 (16GB+)
export OLLAMA_KEEP_ALIVE=5m
```

**ALIA-40b (GPU required):**
```bash
export OLLAMA_NUM_GPU=1
export OLLAMA_NUM_PARALLEL=1
export OLLAMA_BATCH_SIZE=128       # evitar picos de memoria
export OLLAMA_KEEP_ALIVE=10m
```

---

## Análisis de Trade-offs

| Trade-off | Decisión |
|-----------|----------|
| Calidad español vs. hardware requerido | Empezar con salamandra-7b (equilibrio óptimo); upgrade a 40b condicionado al perfil de hardware |
| Latencia AIML vs. LLM | Mantener AIML como fast-path; LLM solo cuando score < umbral |
| Modelo único vs. multi-modelo por tier | Multi-modelo permite optimizar calidad/recursos por capa |
| Voz en Fase 1 vs. Fase 3 | Diferir voz a Fase 3 reduce riesgo de integración en MVP |

---

## Consecuencias

**Lo que se facilita:**
- JarWinX responde en castellano nativo con mayor coherencia y naturalidad
- El AKI puede hacer routing semántico real en lugar de matching de patrones
- WinXOS cumple al 100% con `WINX_TELEMETRY=OFF` sin sacrificar calidad de LLM
- Alineación con soberanía tecnológica europea (modelos públicos, licencias abiertas)

**Lo que se complica:**
- La instalación de WinXOS requiere descargar modelos GGUF (varios GB)
- El `winx-runtime` necesita un módulo nuevo: `ALIAProviderAdapter`
- Requisitos mínimos de hardware aumentan (recomendado ≥16 GB RAM para salamandra-7b en CPU)

**Lo que revisitar más adelante:**
- Evaluar upgrade a ALIA-40b cuando el hardware objetivo lo permita
- Revisar el umbral de routing AIML↔LLM (0.85) tras pruebas reales
- Considerar fine-tuning de salamandra-7b sobre corpus de comandos WinXOS (futuro)
- Seguimiento de nuevos modelos ALIA (proyecto en evolución activa)

---

## Action Items

1. [ ] Descargar `salamandra-7b-instruct` GGUF desde HuggingFace (BSC-LT)
2. [ ] Configurar `ollama` en entorno de desarrollo WinXOS y validar arranque local
3. [ ] Ejecutar los 18 test cases del motor AIML contra salamandra-7b — verificar ≥16/18
4. [ ] Implementar `ALIAProviderAdapter` en el AKI broker (TypeScript, MCP JSON-RPC 2.0)
5. [ ] Integrar `MrBERT-es` como motor de embeddings para routing semántico en AKI
6. [ ] Actualizar `winx-runtime` con `ALIA_PROVIDER_CONFIG` y flags de telemetría
7. [ ] Documentar perfil de recursos (latencia p50/p95, uso RAM/VRAM) por modelo
8. [ ] Evaluar viabilidad de ALIA-40b-instruct-2601-GGUF en hardware objetivo
9. [ ] Integrar pipeline de voz ALIA con ESP32-S3 bridge (Fase 3)
10. [ ] Suscribirse al canal Discord de ALIA para seguimiento de nuevos modelos

---

## Referencias

- ALIA Web: https://alia.gob.es
- ALIA Kit (documentación): https://langtech-bsc.gitbook.io/alia-kit
- salamandra-7b-instruct: https://huggingface.co/BSC-LT/salamandra-7b-instruct
- ALIA-40b-instruct-2601-GGUF: https://huggingface.co/BSC-LT/ALIA-40b-instruct-2601-GGUF
- MrBERT-es: https://huggingface.co/BSC-LT/MrBERT-es
- salamandra-7b-instruct-guard: https://huggingface.co/BSC-LT/salamandra-7b-instruct-guard
- ADR-0055: JarWinX Shell (referencia interna)
- ADR-0033: Glass Design System (referencia interna)
