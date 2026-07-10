# ai-summarizer

App que toma un texto largo y lo resume usando IA local (Ollama vía `ai.chat`). Opcionalmente lee el resumen en voz alta con `speech.synthesize`.

## Qué demuestra

- `ai.chat` con **streaming** (la respuesta aparece progresivamente).
- `ai.list_models` para que el usuario elija qué modelo usar.
- `speech.synthesize` para TTS de salida.
- `speech.list_voices` para selector de voz.
- Manejo de **tier 3** con degradación elegante (`aki.isToolAvailable`).
- Cancelación de stream con `AbortController`.
- Indicador de progreso con tokens/segundo.

## Qué NO demuestra

- STT de entrada (ver patrón en `templates/ai-assistant-app/`).
- Multi-turno (el chat es one-shot resumen).

## Patrón clave — streaming + cancelación

```ts
import { useAKI } from "@winx/aki";

const aki = useAKI();
const controller = new AbortController();

const stream = aki.stream(
  "ai.chat",
  {
    model: "llama3:8b",
    messages: [
      { role: "system", content: "Resume el siguiente texto en 3 frases concisas." },
      { role: "user", content: longText },
    ],
    temperature: 0.3,
  },
  { signal: controller.signal },
);

try {
  for await (const chunk of stream) {
    if (chunk.type === "content") {
      setSummary((prev) => prev + chunk.content);
    } else if (chunk.type === "done") {
      setStats({ tokens: chunk.totalTokens, ms: chunk.elapsedMs });
    }
  }
} catch (err) {
  if (err.name === "AbortError") {
    // usuario canceló — comportamiento esperado
  } else {
    throw err;
  }
}
```

## Patrón clave — degradación tier

```tsx
const [aiReady, setAiReady] = useState(false);
const [speechReady, setSpeechReady] = useState(false);

useEffect(() => {
  Promise.all([aki.isToolAvailable("ai.chat"), aki.isToolAvailable("speech.synthesize")]).then(
    ([ai, speech]) => {
      setAiReady(ai);
      setSpeechReady(speech);
    },
  );
}, []);

if (!aiReady) {
  return (
    <EmptyState
      icon="robot"
      title="IA local no disponible"
      description="Este equipo no tiene JarWinX Shell instalado."
      action={{ label: "Instalar desde el Store", onClick: () => aki.call("packages.open_store", { id: "org.winx.jarwinx-shell" }) }}
    />
  );
}
```

## `manifest.winx.toml`

```toml
[app]
id            = "org.winx.examples.ai-summarizer"
name          = "AI Summarizer"
version       = "0.1.0"
tier_required = 3

[build]
entrypoint = "src/main.tsx"
targets    = ["winx-x86_64", "winx-aarch64"]

[entitlements]
mcp_tools = [
  "ai.chat",
  "ai.list_models",
  "speech.synthesize",
  "speech.list_voices",
  "packages.open_store",
]
```

---

> **TODO**: código fuente completo cuando `@winx/aki` v0.2 con streaming esté listo.
