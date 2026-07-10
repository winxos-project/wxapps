# JarWinX-AIML — Base de Conocimiento + Integración

Capa de conocimiento AIML **nativa en TypeScript** para JarWinX Shell, el
agente IA Tier 3 de WinXOS. Resuelve comandos del sistema, identidad, FAQ y
small talk de forma **determinista e instantánea**, sin invocar el LLM.

Diseño acordado:

- **Motor**: implementación propia en TypeScript (corre sobre winx-jr, sin Python).
- **Integración dual**: capa previa al LLM **+** tool MCP `jarwinx.aiml_match`.
- **Cobertura**: comandos + personalidad + FAQ + small talk en español.

---

## Por qué AIML delante del LLM

El LLM (Ollama local) es potente pero lento y no determinista. Para un asistente
de sistema operativo, la mayoría de peticiones reales son comandos repetitivos
("abre el navegador", "sube el volumen", "qué hora es"). AIML los resuelve:

- **Al instante** — sin esperar la inferencia del modelo.
- **De forma exacta** — "apaga el equipo" siempre dispara la misma tool, nunca una alucinación.
- **Auditable** — cada respuesta viene de una regla que puedes leer y versionar.
- **Sin gasto de cómputo** — el LLM queda libre para lo que de verdad lo necesita.

Cuando AIML no encuentra coincidencia (confianza < umbral), devuelve
`handled=false` y JarWinX continúa con su ReActLoop + Ollama habitual.

---

## Estructura del paquete

```
jarwinx-aiml/
├── engine/                       Motor AIML nativo (TypeScript)
│   ├── types.ts                  Tipos, normalización, tokenización
│   ├── parser.ts                 Parser de archivos .aiml
│   ├── graphmaster.ts            Árbol de matching con wildcards _ y *
│   ├── renderer.ts               Render de plantillas (srai, random, oob…)
│   └── engine.ts                 Clase AimlEngine (orquestador)
├── knowledge/                    Bases de conocimiento (.aiml)
│   ├── comandos.aiml             Comandos del sistema → tools AKI
│   ├── personalidad.aiml         Identidad y carácter de JarWinX
│   ├── faq.aiml                  Preguntas frecuentes sobre WinXOS
│   └── smalltalk.aiml            Conversación casual en español
├── integration/
│   └── jarwinx-aiml-layer.ts     Capa previa + tool MCP + despacho de intents
└── test.ts                       Validación end-to-end (18 casos)
```

---

## Cómo funciona el matching

El input del usuario se normaliza (mayúsculas, sin acentos, sin puntuación) y se
busca en el **Graphmaster**, un árbol que indexa los patrones palabra a palabra.
Soporta dos wildcards, con el orden de prioridad clásico de AIML:

1. `_` — captura de máxima prioridad
2. palabra literal
3. `*` — captura de mínima prioridad

Las capturas (`<star/>`) **conservan el texto original** del usuario (con su caso
y acentos), aunque el matching se haga sobre la versión normalizada. Así
`"abre el Navegador"` captura `el Navegador`, no `EL NAVEGADOR`.

### Etiquetas de plantilla soportadas

| Etiqueta                                            | Función                                                  |
| --------------------------------------------------- | -------------------------------------------------------- |
| `<srai>`                                            | Recursión simbólica: re-consulta otro patrón (sinónimos) |
| `<random><li>`                                      | Elige una respuesta al azar (da naturalidad)             |
| `<star/>`, `<star index="n"/>`                      | Inserta la captura del wildcard                          |
| `<bot name="..."/>`                                 | Predicado del bot (name, os, version…)                   |
| `<get>` / `<set>`                                   | Variables de sesión                                      |
| `<uppercase>` `<lowercase>` `<sentence>` `<formal>` | Formato de texto                                         |
| `<oob><tool name="..">JSON</tool></oob>`            | **Intención de tool AKI** (ver abajo)                    |

---

## Conexión con el AKI: intenciones de tool

Cuando un comando requiere acción del sistema, la plantilla AIML emite un bloque
out-of-band con la tool a invocar:

```xml
<category>
  <pattern>ABRE *</pattern>
  <template>
    Abriendo <star/>.
    <oob><tool name="apps.launch">{ "app": "<star/>" }</tool></oob>
  </template>
</category>
```

El motor separa el **texto hablado** ("Abriendo el navegador") de la **intención**
(`apps.launch {app:"el navegador"}`). JarWinX habla el texto y despacha la
intención contra el AKI vía `dispatchIntents()`.

Las tools usadas en `comandos.aiml` ya están alineadas con el AKI de WinXOS:
`apps.launch`, `apps.close`, `system.status`, `system.memory`, `audio.volume_up`,
`display.set_theme`, `notifications.show`, `screenshot.capture`, `session.lock`, etc.
Las que aún no existan como tool real se ignoran de forma segura y se registran.

---

## Integración A — Capa previa al LLM

En el ReActLoop de JarWinX Shell, antes de llamar a Ollama:

```ts
import { buildEngine, preLlmRoute, dispatchIntents } from "./integration/jarwinx-aiml-layer";

// Al arrancar el Shell (una sola vez):
const engine = buildEngine({
  comandos:     readPackageFile("knowledge/comandos.aiml"),
  personalidad: readPackageFile("knowledge/personalidad.aiml"),
  faq:          readPackageFile("knowledge/faq.aiml"),
  smalltalk:    readPackageFile("knowledge/smalltalk.aiml"),
}, { name: "JarWinX", os: "WinXOS", version: "1.0" });

// En cada turno del usuario:
const pre = preLlmRoute(engine, userText);
if (pre.handled) {
  // AIML resolvió: hablar y ejecutar tools, sin tocar el LLM.
  speak(pre.text);                                   // → speech.speak
  await dispatchIntents(pre.intents, akiCall,        // → tools del AKI
    ["apps.launch","system.status","audio.volume_up", /* whitelist del modo */]);
} else {
  // Sin coincidencia: flujo normal con Ollama.
  await runReActLoop(userText);
}
```

`akiCall(tool, args)` es la función JSON-RPC sobre Unix socket que JarWinX ya usa
para hablar con el AKI (`/run/winx/aki.sock`).

---

## Integración B — Tool MCP `jarwinx.aiml_match`

Registra la base AIML como una tool más del AKI, para que la consulte cualquier
componente (jarwinx-flow, otra app, o el propio LLM en modo tool-use):

```ts
import { createAimlTool } from "./integration/jarwinx-aiml-layer";

const aimlTool = createAimlTool(engine);
aki.registerTool(aimlTool);   // expuesta como "jarwinx.aiml_match"
```

Llamada (JSON-RPC 2.0):

```json
{ "jsonrpc":"2.0","id":1,"method":"tools/call",
  "params":{ "name":"jarwinx.aiml_match",
             "arguments":{ "text":"haz una captura de pantalla" } } }
```

Respuesta:

```json
{ "matched": true,
  "text": "Capturando la pantalla.",
  "score": 1.0,
  "intents": [ { "tool": "screenshot.capture", "args": { "mode": "full" } } ] }
```

---

## Modos de JarWinX y whitelist

El AKI limita las tools por modo. La capa AIML respeta esa whitelist: pásala a
`dispatchIntents()` y las intenciones fuera de la lista se descartan de forma
segura. En `--mode meet` (asistente de voz) las permitidas son del grupo
`speech.*` y `notifications.*`; para control de sistema completo se usa un modo
con `apps.*`, `system.*`, `audio.*`, `display.*` habilitados.

---

## Validación

`test.ts` carga las 4 bases reales (104 categorías) y ejecuta 18 casos
representativos: comandos con wildcard, sinónimos vía srai, acentos y puntuación,
identidad, FAQ, small talk con random, y un caso impredecible que **debe** delegar
en el LLM. Resultado: **18/18**.

```bash
esbuild test.ts --bundle --platform=node --outfile=test.cjs
node test.cjs
```

---

## Cómo ampliar la base

Añadir un comando nuevo es escribir una categoría:

```xml
<category>
  <pattern>PON MUSICA</pattern>
  <template>
    Reproduciendo música.
    <oob><tool name="media.play">{ "source": "biblioteca" }</tool></oob>
  </template>
</category>
```

Sinónimos sin duplicar lógica, vía `<srai>`:

```xml
<category>
  <pattern>REPRODUCE MUSICA</pattern>
  <template><srai>PON MUSICA</srai></template>
</category>
```

Recargar (o `engine.loadAiml(nuevoTexto)` en caliente) y listo. El propio
mecanismo de Targeting de AIML (registrar inputs sin match para crear nuevas
categorías) puede alimentarse de los casos que hoy caen al LLM.

---

## Roadmap de integración

1. **Hecho** — Motor TS + 4 bases + capa dual, validado (18/18).
2. Empaquetar como módulo dentro de `jarwinx-shell` (winx-jr).
3. Conectar `dispatchIntents` al `akiCall` real del Shell.
4. Registrar `jarwinx.aiml_match` en el manifiesto de tools del AKI.
5. Alimentar nuevas categorías desde el log de "casos → LLM" (Targeting).
6. Añadir contexto `<that>` para diálogos de confirmación (apagar, reiniciar).

---

*JarWinX-AIML · WinXOS Tier 3 · Junio 2026*
---

## Integración del cerebro ALEXIA (fusión de personalidad y conocimiento)

A la base original de JarWinX (comandos, identidad, FAQ y small talk) se ha
**fusionado el cerebro conversacional en español ALEXIA** (GTI, Universidade de
Vigo, 2008; ver crédito de origen abajo), repropósito para WinXOS. Aporta una
cobertura conversacional muy amplia: emociones y estados de ánimo, familia,
profesiones, nacionalidades, edad, apariencia, atributos psicológicos, astrología,
saludos/despedidas e insultos.

### Qué cambió en la fusión

- **Corpus**: de 4 bases (~104 categorías) a **22 bases (~8.493 categorías)**.
- **Voz neutra de JarWinX**: ALEXIA tenía voz femenina. La auto-referencia
  femenina estaba centralizada en el hub `<srai>botgirl</srai>`; al neutralizarlo
  (en `jarwinx-overrides.aiml`) se neutraliza todo el corpus de apariencia de una
  vez. El intro femenino (`beginstatement`) se reescribió a JarWinX.
- **Sin interrogatorio proactivo**: JarWinX **recuerda** datos que el usuario da
  (nombre, etc.) y permite borrarlos (`BORRA MI INFORMACION` / `OLVIDAME`), pero
  **no interroga** por iniciativa propia. El motor `askquestion` queda desactivado.
- **Prioridad ante colisiones**: el núcleo JarWinX (`comandos`, `personalidad`,
  `faq`, `smalltalk`) se carga **el último** y gana a las categorías homónimas de
  ALEXIA; `jarwinx-overrides.aiml` gana a todo (orden en `buildEngine`).
- **Deferral al LLM intacto**: se **descartaron los catch-all universales** (`*`
  sin `<that>`) del corpus importado, para que la entrada desconocida siga
  devolviendo `matched=false` y JarWinX delegue en Ollama.

### Mejoras del motor para soportar el corpus

- **Contexto `<that>` / `<topic>`** (antes parseado pero ignorado): el Graphmaster
  guarda varias categorías por nodo y elige la más específica según la última
  respuesta del bot; con backtracking si ninguna encaja. Habilita los flujos
  guiados sí/no de WinX y las capturas contextuales de ALEXIA.
- **Etiquetas nuevas en el renderer**: `<gender>` (intercambio de género 3ª
  persona, ~2.000 usos en ALEXIA), `<person2>` (1ª↔3ª persona) y `<input/>`.
- **Normalización de patrones**: los patrones del corpus se re-normalizaron desde
  el backup acentuado con la **misma `normalize()`** del motor (acentos fuera,
  `ñ→N`), de modo que la entrada del usuario y los patrones casan siempre.

### Validación

`test-merge.ts` carga las 22 bases y ejecuta 27 casos de un turno + 3 multi-turno
(`<that>`): no regresión de comandos/identidad, conocimiento importado, voz neutra,
sin interrogatorio, `ñ`/acentos, flujos guiados de WinX y deferral al LLM.
Resultado: **30/30**.

```bash
esbuild test-merge.ts --bundle --platform=node --format=cjs --outfile=tm.cjs
node tm.cjs   # ejecutar desde la raíz del paquete (lee knowledge/)
```

### Crédito de origen

El corpus conversacional en español proviene de **ALEXIA** (cerebro AIML 1.0.1,
Grupo de Tecnología de la Información, Universidade de Vigo, 2008), reutilizado y
adaptado a la personalidad de JarWinX. Se reconoce y agradece ese trabajo original.
