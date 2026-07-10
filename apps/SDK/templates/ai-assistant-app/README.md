# ai-assistant-app — Plantilla de app con IA local + voz

Plantilla que demuestra el patrón canónico para apps que usan **IA local** (Ollama vía `aki.call("ai.chat", ...)`) y **voz** (`@winx/speech` para STT/TTS). Toda la inferencia es local, sin servicios cloud.

## Casos de uso

- Asistente para tomar notas dictadas.
- Resumidor de documentos largos.
- Generador de borradores de emails / código.
- Agente conversacional especializado en un dominio.

## Estructura

Idéntica a `desktop-app` con:

- `manifest.winx.toml` con `tier_required = 3` y entitlements `ai.chat`, `speech.transcribe`, `speech.synthesize`.
- `src/components/AIChat.tsx` con streaming de respuestas.
- `src/components/VoiceInput.tsx` con STT.
- `src/components/VoiceOutput.tsx` con TTS opcional.

## Snippet canónico

```tsx
import { useState } from "react";
import { TextField, Button, Stack, Paper, Typography } from "@mui/material";
import { useAKI } from "@winx/aki";
import { useSpeech } from "@winx/speech";
import { FaIcon } from "@winx/icons";

export default function AIChat() {
  const aki = useAKI();
  const speech = useSpeech();
  const [input, setInput] = useState("");
  const [response, setResponse] = useState("");
  const [streaming, setStreaming] = useState(false);

  const ask = async () => {
    setStreaming(true);
    setResponse("");
    const stream = aki.stream("ai.chat", {
      messages: [{ role: "user", content: input }],
      model: "llama3",
    });
    for await (const chunk of stream) {
      setResponse((prev) => prev + chunk.content);
    }
    setStreaming(false);
  };

  const dictate = async () => {
    const text = await speech.transcribeOnce({ language: "es-ES" });
    setInput(text);
  };

  const readAloud = async () => {
    await speech.speak(response, { voice: "es_ES-davefx-medium" });
  };

  return (
    <Stack spacing={2} sx={{ p: 2 }}>
      <Stack direction="row" spacing={1}>
        <TextField
          fullWidth
          multiline
          rows={3}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Pregunta algo..."
        />
        <Button onClick={dictate} startIcon={<FaIcon name="microphone" />}>
          Dictar
        </Button>
      </Stack>
      <Button
        variant="contained"
        onClick={ask}
        disabled={streaming || !input}
        startIcon={<FaIcon name="robot" />}
      >
        {streaming ? "Pensando…" : "Preguntar a JarWinX"}
      </Button>
      {response && (
        <Paper sx={{ p: 2 }}>
          <Typography sx={{ whiteSpace: "pre-wrap" }}>{response}</Typography>
          <Button
            size="small"
            onClick={readAloud}
            startIcon={<FaIcon name="volume-high" />}
            sx={{ mt: 1 }}
          >
            Leer en voz alta
          </Button>
        </Paper>
      )}
    </Stack>
  );
}
```

## Esqueleto de `manifest.winx.toml`

```toml
[app]
id            = "com.tuempresa.mi-asistente"
name          = "Mi Asistente"
version       = "0.1.0"
description   = "Asistente con IA local y voz"
tier_required = 3                       # 3 = requiere JarWinX Shell + winx-speech

[build]
entrypoint = "src/main.tsx"
targets    = ["winx-x86_64", "winx-aarch64"]

[entitlements]
mcp_tools = [
  "ai.chat",
  "ai.list_models",
  "speech.transcribe",
  "speech.synthesize",
  "speech.list_voices",
  "notifications.send",
]

[entitlements.hardware]
microphone = true
```

## Compatibilidad con equipos sin tier 3

Tu app debe **comprobar disponibilidad** y degradar elegantemente:

```ts
const hasAI = await aki.isToolAvailable("ai.chat");
const hasSpeech = await aki.isToolAvailable("speech.transcribe");

if (!hasAI) {
  showMessage("Este equipo no tiene JarWinX Shell instalado. Instálalo desde el Store.");
}
```

---

> **TODO**: esta plantilla es un esqueleto documentado. Archivos completos cuando `@winx/speech` v0.2 esté listo.

## Documentación canónica

- IA local: [docs/manuals/developer/wxapp_Developer_Guide.md §9](../../../docs/manuals/developer/wxapp_Developer_Guide.md)
- Voz: [docs/03_Desktop_y_Servicios.md §10](../../../docs/03_Desktop_y_Servicios.md)
- JarWinX Shell: [docs/03_Desktop_y_Servicios.md §9](../../../docs/03_Desktop_y_Servicios.md)
