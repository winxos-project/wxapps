// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import { useState, useEffect, useCallback, useRef } from "react";
import type { AvatarState, IntelligenceStateEvent, VoicePrompt } from "../types";

/** Nombre del canal InterWinX que publica Intelligence. */
const INTERWINX_CHANNEL = "org.winx.intelligence";

/** Tiempo de inactividad (ms) tras el cual se vuelve a "idle". */
const IDLE_TIMEOUT_MS = 8000;

/**
 * Estados que NO deben volver a "idle" por timeout: requieren una transición
 * explícita del agente o una acción del humano.
 *  · `asking`  → espera la respuesta del humano (voz/diálogo).
 *  · `paused`  → kill-switch activo hasta que el humano lo reanude.
 */
const STICKY_STATES: ReadonlySet<AvatarState> = new Set<AvatarState>([
  "asking",
  "paused",
]);

/** Mock de estado para desarrollo (cuando WINX_DEV_MOCK=1). */
const DEV_MOCK_CYCLE: AvatarState[] = [
  "idle", "perceiving", "thinking", "working", "communicating", "correcting", "asking",
];

/**
 * Habla una pregunta por voz (TTS) cuando el agente entra en estado `asking`.
 * Carga `@winx/speech` dinámicamente; si no está disponible, es un no-op.
 */
async function speakVoicePrompt(voice: VoicePrompt): Promise<void> {
  try {
    const mod = await import("@winx/speech" as string);
    const SpeechRuntime = mod.SpeechRuntime as
      | { isAvailable: () => Promise<boolean> }
      | undefined;
    if (SpeechRuntime && !(await SpeechRuntime.isAvailable())) return;
    const Speech = mod.Speech as
      | (new () => { speak: (t: string) => Promise<void> })
      | undefined;
    if (!Speech) return;
    await new Speech().speak(voice.prompt);
  } catch {
    // Motor de voz no disponible — la pregunta sigue visible en la burbuja.
  }
}

/**
 * Hook principal del estado del avatar.
 *
 * En modo nativo, se suscribe al bus InterWinX de Intelligence.
 * En modo web (mock), cicla por los estados para facilitar el desarrollo.
 * Transcurrido IDLE_TIMEOUT_MS sin eventos, vuelve a "idle" (salvo estados
 * "pegajosos" como `asking`/`paused`).
 */
export function useAvatarState(): {
  state: AvatarState;
  message: string;
  voice: VoicePrompt | null;
  setState: (s: AvatarState, msg?: string) => void;
} {
  const [state, setStateInternal] = useState<AvatarState>("idle");
  const [message, setMessage] = useState<string>("");
  const [voice, setVoice] = useState<VoicePrompt | null>(null);
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isMock = process.env["WINX_DEV_MOCK"] === "1";

  const setState = useCallback((s: AvatarState, msg = "") => {
    setStateInternal(s);
    setMessage(msg);
    if (s !== "asking") setVoice(null);

    // Reiniciar timer de retorno a idle
    if (idleTimerRef.current !== null) {
      clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (s !== "idle" && !STICKY_STATES.has(s)) {
      idleTimerRef.current = setTimeout(() => {
        setStateInternal("idle");
        setMessage("");
      }, IDLE_TIMEOUT_MS);
    }
  }, []);

  // ── Modo mock: ciclo automático para desarrollo ─────────────────────────
  useEffect(() => {
    if (!isMock) return;

    let idx = 0;
    const messages: Record<AvatarState, string> = {
      idle: "En espera…",
      perceiving: "Observando el sistema…",
      thinking: "Procesando consulta…",
      working: "Ejecutando tarea autónoma…",
      communicating: "Generando respuesta…",
      correcting: "Refinando salida…",
      asking: "¿Confirmas esta acción?",
      paused: "En pausa (kill-switch)",
    };

    const cycle = (): void => {
      const s = DEV_MOCK_CYCLE[idx % DEV_MOCK_CYCLE.length] as AvatarState;
      idx++;
      setState(s, messages[s]);
      if (s === "asking") {
        setVoice({ id: `mock-${idx}`, prompt: messages.asking, expects: "confirm" });
      }
    };

    cycle();
    const interval = setInterval(cycle, 3500);
    return () => clearInterval(interval);
  }, [isMock, setState]);

  // ── Modo real: bus InterWinX ─────────────────────────────────────────────
  useEffect(() => {
    if (isMock) return;

    // Importación dinámica para evitar errores en entorno web/browser
    let unsubscribe: (() => void) | null = null;

    void (async () => {
      try {
        const { InterwinxOS } = await import("@winxos/interwinxos" as string);
        const bus = new InterwinxOS("org.winx.jarwinx.avatar");

        unsubscribe = bus.subscribe(
          `${INTERWINX_CHANNEL}:state.changed`,
          (payload: unknown) => {
            const event = payload as IntelligenceStateEvent;
            if (event?.state) {
              setState(event.state, event.message ?? "");
              if (event.state === "asking" && event.voice) {
                setVoice(event.voice);
                void speakVoicePrompt(event.voice);
              }
            }
          },
        );
      } catch {
        // InterWinX no disponible — permanecer en idle
      }
    })();

    return () => {
      unsubscribe?.();
    };
  }, [isMock, setState]);

  // Limpieza del timer al desmontar
  useEffect(() => {
    return () => {
      if (idleTimerRef.current !== null) {
        clearTimeout(idleTimerRef.current);
      }
    };
  }, []);

  return { state, message, voice, setState };
}
