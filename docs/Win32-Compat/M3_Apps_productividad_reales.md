# M3 — "Apps de productividad reales"

**Hito de substrato · Capas 5–6** · Habilita: **D2, D3, D4** (las tres fases diferenciadoras de núcleo)
Dependencias: M2 cerrado, COM/RPC, registro, comctl32, DirectWrite, Winsock.

> **El hito que define si WinXOS es competitivo o solo "otro Wine bonito".** M3 hace correr software real, y es el suelo sobre el que se montan las tres fases diferenciadoras que constituyen la tesis. Si solo se llega hasta un hito, debe ser este.

---

## 1. Objetivo

Instaladores reales se ejecutan y aplicaciones de productividad de complejidad media (clase app MFC/empresarial: contabilidad, gestión, editores ricos) **funcionan de verdad**: instalan, persisten configuración, manejan datos, hablan con la red.

Prueba de superación: un instalador comercial real completa su instalación y la app resultante realiza su flujo principal de trabajo end-to-end.

## 2. Qué hay que tener

### 2.1 COM / RPC (capa 5)
- Modelo de apartamentos: STA/MTA, marshaling básico.
- `CoCreateInstance`, registro de clases COM, in-proc servers.
- Automation/IDispatch (muchas apps de productividad dependen de OLE Automation).
- DCOM solo si el nicho lo exige (caro; diferir si se puede).

### 2.2 Registro (capa 5)
- Hives, claves, valores con semántica Windows.
- Persistencia, transacciones básicas.
- Es donde apps e instaladores guardan estado: imprescindible para que "recuerden" tras reiniciar.

### 2.3 Sistema de archivos completo (capa 5)
- Letras de unidad, case-insensitivity robusta, rutas largas.
- Alternate Data Streams si alguna app objetivo los usa.
- **Punto de inserción de D3** (cifrado transparente entra aquí).

### 2.4 Controles comunes y texto (capas 4–6)
- comctl32: treeviews, listviews, tabs, toolbars, diálogos comunes (abrir/guardar/imprimir).
- DirectWrite/Uniscribe: renderizado de texto rico, ligaduras, scripts complejos.
- **UI Automation / MSAA server-side** — base técnica de D2; M3 debe exponerlo correctamente.

### 2.5 Red (capa 6)
- Winsock → sockets BSD: TCP/UDP, resolución DNS, básicos de WinHTTP/WinINet.

## 3. Aquí nacen D2, D3 y D4

M3 es el suelo común de las tres fases diferenciadoras de núcleo. La secuencia recomendada una vez M3 es funcional:

| Orden | Fase | Por qué este orden |
|-------|------|--------------------|
| 1º | **D2** (puente IA) | Es la killer feature; máximo valor diferencial. Depende del UIA/MSAA de §2.4. |
| 2º | **D4** (sandboxing) | Seguridad de comportamiento; el namespace/seccomp base da contención rápida. Protege antes de exponer más. |
| 3º | **D3** (crypto/ZPM) | Bloqueado por ADR-0091 §8.3; avanzar cuando el review apruebe. Inserta en el FS de §2.3. |

D2 primero porque es el valor; D4 cerca porque pilotar apps (D2) sin confinarlas (D4) es un riesgo; D3 cuando desbloquee §8.3.

## 4. Criterios de aceptación

- [ ] Un instalador comercial real completa instalación (incluyendo escritura a registro y FS).
- [ ] Una app MFC/empresarial de complejidad media ejecuta su flujo principal end-to-end.
- [ ] COM Automation funciona (al menos IDispatch in-proc).
- [ ] El estado persiste correctamente entre reinicios (registro + archivos).
- [ ] La app expone un árbol UI Automation/MSAA navegable (prerrequisito de D2).
- [ ] Red funcional (la app puede, p. ej., sincronizar o licenciarse online).
- [ ] Estabilidad: la app sobrevive una sesión de trabajo prolongada sin degradarse.
- [ ] Validado en hardware real.

## 5. Riesgos

- **COM es un pozo.** Es la superficie más grande y traicionera de M3. Acotar a lo que las apps objetivo realmente usan; importar de Wine; resistir la tentación de completitud.
- **"Muchas apps rotas" vs "pocas apps perfectas".** El criterio de M3 debe ser *profundidad* sobre un set pequeño de apps objetivo, no *amplitud* superficial. Definir 3–5 apps "faro" y hacerlas funcionar perfectamente.
- **Estabilidad bajo uso real.** Apps de productividad se usan horas. Un leak o corrupción que no aparece en M1/M2 aparece aquí. M3 es también el primer test serio de robustez del executive.
- **Exposición de accesibilidad.** Si el UIA/MSAA server-side queda a medias, D2 (la killer feature) se construye sobre arena. Tratar §2.4 como requisito duro de M3, no como extra.

## 6. Por qué este es EL hito

Tras M3, WinXOS puede afirmar con evidencia: *"corre tus apps de Windows de siempre, y vía D2/D3/D4 las hace operables por IA, cifradas y confinadas de un modo que Windows nunca ofreció."* Ese es el producto. M1 y M2 son el camino; M3 es la llegada al territorio donde el proyecto es defendiblemente mejor que las alternativas.

→ M4 y M5 son extensiones opcionales según nicho (gráficos pesados, cross-arch). No bloquean la tesis.
