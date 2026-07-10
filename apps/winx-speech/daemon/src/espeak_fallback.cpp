// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * EspeakFallback — minimal TTS fallback backed by libespeak-ng.
 *
 * Used when piper is not available (e.g., model not downloaded).
 * espeak-ng is LGPL 3.0, linked dynamically (-lespeak-ng).
 */

#include "winx_speech.h"

#include <cstdio>
#include <cstdlib>
#include <mutex>
#include <string>

#include <espeak-ng/speak_lib.h>

namespace winx {

namespace {

std::once_flag g_init_once;
bool           g_init_ok = false;

void initialize_espeak_once() {
    // AUDIO_OUTPUT_PLAYBACK: espeak-ng pushes audio to the default PCM device
    // (PulseAudio / PipeWire-Pulse / ALSA) synchronously. Returns the chosen
    // sample rate on success or -1 on failure.
    const int rate = espeak_Initialize(AUDIO_OUTPUT_PLAYBACK, 0, nullptr, 0);
    if (rate < 0) {
        std::fprintf(stderr, "EspeakFallback: espeak_Initialize failed\n");
        g_init_ok = false;
        return;
    }
    g_init_ok = true;
    // Register one-shot cleanup; espeak-ng holds no per-call state.
    std::atexit([]() { espeak_Terminate(); });
}

} // namespace

EspeakFallback::EspeakFallback(const SpeechConfig &cfg) : cfg_(cfg) {}

bool EspeakFallback::init() {
    std::call_once(g_init_once, initialize_espeak_once);
    if (!g_init_ok) return false;

    // Voz espeak = un CÓDIGO DE IDIOMA ("es", "en", "es-419"…), NO un modelo
    // neuronal. Antes se usaba `cfg_.tts_voice` (la ruta del .onnx de Piper), que
    // `espeak_SetVoiceByName` rechaza -> el fallback quedaba inutilizado. Se toma
    // de `SPEECH_ESPEAK_VOICE`, o "es" (el sistema es es_ES). Si falla, se
    // CONTINÚA con la voz por defecto de espeak (sigue siendo funcional): no
    // invalidamos el fallback por no poder fijar el idioma preferido.
    const char *env = std::getenv("SPEECH_ESPEAK_VOICE");
    const char *voice = (env && *env) ? env : "es";
    const espeak_ERROR rc = espeak_SetVoiceByName(voice);
    if (rc != EE_OK) {
        std::fprintf(stderr,
                     "EspeakFallback: voz '%s' no disponible (%d) — uso voz por defecto\n",
                     voice, static_cast<int>(rc));
    }
    return true;
}

bool EspeakFallback::speak(std::string_view text) {
    if (!g_init_ok) return false;
    // espeak_Synth requires a NUL-terminated buffer and a byte count that
    // INCLUDES the trailing NUL (per the libespeak-ng contract).
    const std::string buf(text);
    const espeak_ERROR rc = espeak_Synth(
        buf.c_str(),
        buf.size() + 1,
        /*position=*/0,
        POS_CHARACTER,
        /*end_position=*/0,
        espeakCHARS_AUTO,
        /*unique_identifier=*/nullptr,
        /*user_data=*/nullptr);
    if (rc != EE_OK) {
        std::fprintf(stderr, "EspeakFallback: espeak_Synth failed (%d)\n",
                     static_cast<int>(rc));
        return false;
    }
    // Block until playback completes so callers can sequence utterances.
    return espeak_Synchronize() == EE_OK;
}

} // namespace winx
