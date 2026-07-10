// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { useAKI } from "@winxos/aki";

export interface SpeechClient {
  transcribeOnce(opts?: { language?: string; timeoutMs?: number }): Promise<string>;
  speak(text: string, opts?: { voice?: string }): Promise<void>;
  listVoices(language?: string): Promise<
    Array<{ id: string; name: string; language: string; gender: "male" | "female" | "neutral" }>
  >;
}

export function useSpeech(): SpeechClient {
  const aki = useAKI();
  return {
    async transcribeOnce({ language = "es-ES" } = {}) {
      // Real impl records mic to a temp wav, then calls speech.transcribe.
      const r = await aki.call("speech.transcribe", { audioPath: "/tmp/winx-speech-input.wav", language });
      return r.text;
    },
    async speak(text, { voice } = {}) {
      await aki.call("speech.synthesize", { text, voice });
    },
    listVoices: (language) => aki.call("speech.list_voices", { language }),
  };
}
