# Test Runner — AIML + ALIA (salamandra-7b)

**Validación de 18 test cases contra WinXOS JarWinX Shell**

---

## Descripción

Este test runner valida que el motor AIML existente de WinXOS sigue funcionando correctamente cuando se integra con los modelos ALIA (salamandra-7b-instruct) como fallback LLM.

**Estructura:**

1. **18 casos de prueba** cubriendo 4 categorías:
   
   - **Comandos** (5): abrir navegador, listar archivos, qué hora, crear carpeta, cerrar app
   - **Small talk** (5): hola, cómo estás, clima, chiste, adiós
   - **FAQ** (4): quién eres, qué puedes hacer, quién te creó, cómo reinicio
   - **Personalidad** (4): qué eres, idioma favorito, privacidad, necesito ayuda

2. **Estrategia de evaluación:**
   
   - Primero intenta resolver con AIML (costo 0, latencia ~0ms)
   - Si AIML no coincide o score < 0.85 → delega a salamandra-7b vía `ALIAProviderAdapter`
   - Valida respuesta contra patrones regex esperados

3. **Umbral de aceptación (ADR-0062):** ≥16/18 casos pasan (88.9%)

---

## Instalación Rápida

### Opción 1: Automática (recomendado)

```bash
chmod +x setup-alia-tests.sh
./setup-alia-tests.sh
```

Esto instala automáticamente todo lo necesario.

### Opción 2: Manual

```bash
# 1. Instalar ollama desde https://ollama.ai/download
# 2. Instalar Node.js 18+ desde https://nodejs.org

ollama pull hf.co/BSC-LT/salamandra-7b-instruct-GGUF
npm install --save-dev typescript ts-node @types/node

ollama serve &
npx ts-node aiml-alia-test-runner.ts
```

---

## Ejecución

```bash
./setup-alia-tests.sh
```

O si ya tienes ollama corriendo:

```bash
npx ts-node aiml-alia-test-runner.ts
```

---

## Interpretación de Resultados

### Ejemplo de salida exitosa

```
✅ Motor AIML cargado. 25 categorías.
✅ ALIA Backend OK. Latencia: 142ms
✅ Modelo cargado: salamandra-7b-instruct

[🧪 Ejecutando 18 test cases...]

[ 1] Open browser                  ✅ PASS | AIML  | 12ms
[ 2] List files                    ✅ PASS | AIML  | 8ms
...
[18] Help request                  ✅ PASS | ALIA  | 2301ms

📊 RESUMEN

Total tests:        18
Pasaron:            17
Fallaron:           1
Pass rate:          94.4%
Umbral aceptación:  16/18 (88.9%)

✅ ACEPTADO — Se cumple criterio de ADR-0062
```

### Métricas importantes

| Métrica                 | Significado                              |
| ----------------------- | ---------------------------------------- |
| **Pass rate**           | % tests que pasaron (≥88.9% es aceptado) |
| **P50 latencia**        | Mediana en ms (AIML <100ms, ALIA <3s)    |
| **P95 latencia**        | Peor caso 95% (debe ser <5s)             |
| **Categoría breakdown** | Porcentaje por tipo de test              |

---

## Troubleshooting

### "Backend ALIA no disponible"

```bash
ollama serve
# En otra terminal:
npx ts-node aiml-alia-test-runner.ts
```

### "Modelo no cargado"

```bash
ollama pull hf.co/BSC-LT/salamandra-7b-instruct-GGUF
```

### "Latencia muy alta (>10s)"

- Sin GPU: CPU solo es 6–8x más lento
  
  ```bash
  export OLLAMA_NUM_GPU=1
  ollama serve
  ```

- Poco RAM: necesitas ≥4 GB libre
  
  ```bash
  free -h
  ```

---

## Archivos de Salida

### test-results-TIMESTAMP.json

JSON completo con todos los resultados, métricas, latencias. Útil para análisis post-hoc.

---

## Próximos Pasos

Si ≥16/18 tests pasan:

1. **Fase 2: Integración APL en AKI**
   
   - Registrar `ALIAProviderAdapter.getMcpTools()` en AKI broker
   - Tests de conectividad MCP

2. **Testing en JarWinX Shell**
   
   - Conversaciones reales (multiturno)
   - Benchmark en hardware típico

3. **Fase 3: Pipeline de voz**
   
   - ESP32-S3 bridge
   - Modelo de voz ALIA

---

**Última actualización:** 2026-06-08  
**Estado:** Test runner operacional  
**Umbral:** 16/18 (88.9%)
