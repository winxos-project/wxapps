// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// speech.* bridge — voz del escritorio (orbe JarWinX / Intelligence).
// Habla DIRECTAMENTE con winx-speechd por su socket JSON-RPC líneado
// (/run/winx/speech.sock), sin pasar por winx-akid: el panel no necesita
// permisos AKI para dar voz al orbe, y funciona aunque el broker no esté.
// TTS out-of-box = espeak-ng (sin modelo); Piper si hay voz neural instalada.

const SOCK = process.env.SPEECH_SOCKET ?? "/run/winx/speech.sock";

let rpcId = 0;

/** Una petición JSON-RPC (una línea) → una respuesta (una línea). */
async function speechRpc(
  method: string,
  params: Record<string, unknown>,
  timeoutMs: number,
): Promise<Record<string, unknown>> {
  const id = ++rpcId;
  // JSON COMPACTO: el parser del daemon (json_mini) es minimalista.
  const line = JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n";

  return await new Promise((resolve, reject) => {
    let buf = "";
    let done = false;
    const timer = setTimeout(() => {
      if (!done) { done = true; reject(new Error(`speech: timeout ${timeoutMs}ms (${method})`)); }
    }, timeoutMs);

    Bun.connect({
      unix: SOCK,
      socket: {
        open(sock) {
          sock.write(line);
        },
        data(sock, chunk) {
          buf += new TextDecoder().decode(chunk);
          const nl = buf.indexOf("\n");
          if (nl < 0) return;
          if (!done) {
            done = true;
            clearTimeout(timer);
            try {
              const resp = JSON.parse(buf.slice(0, nl)) as {
                result?: Record<string, unknown>;
                error?: { message?: string };
              };
              if (resp.error) reject(new Error(resp.error.message ?? "speech error"));
              else resolve(resp.result ?? {});
            } catch (e) {
              reject(e as Error);
            }
          }
          sock.end();
        },
        error(_s, err) {
          if (!done) { done = true; clearTimeout(timer); reject(err); }
        },
        close() {
          if (!done) { done = true; clearTimeout(timer); reject(new Error("speech: socket cerrado sin respuesta")); }
        },
      },
    }).catch((err) => {
      if (!done) { done = true; clearTimeout(timer); reject(err as Error); }
    });
  });
}

export async function handle(fn: string, params: Record<string, unknown>): Promise<unknown> {
  switch (fn) {
    case "speak": {
      // TTS: sintetiza y reproduce. Fire-and-wait (el daemon responde al acabar
      // de encolar). Texto largo → lo truncamos a algo hablable.
      const text = typeof params.text === "string" ? params.text.trim() : "";
      if (!text) return { spoken: false };
      const MAX = 600; // ~45 s de espeak; suficiente para respuestas de chat
      const spoken = text.length > MAX ? `${text.slice(0, MAX)}…` : text;
      const req: Record<string, unknown> = { text: spoken };
      if (typeof params.rate === "number") req.rate = params.rate;
      if (typeof params.pitch === "number") req.pitch = params.pitch;
      await speechRpc("speech.tts", req, 30_000);
      return { spoken: true };
    }
    case "available": {
      // ¿Está winx-speechd escuchando? Sonda barata para que la UI degrade.
      try {
        await speechRpc("speech.tts", { text: "" }, 1500); // texto vacío = no-op
        return { available: true };
      } catch {
        return { available: false };
      }
    }
    default:
      throw new Error(`speech.${fn} not implemented`);
  }
}
