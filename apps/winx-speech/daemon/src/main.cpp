// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * winx-speechd — WinX Speech Daemon.
 *
 * Entry point.  Initialises PipeWire, whisper.cpp STT, piper TTS, and the
 * IPC socket (/run/winx/speech.sock), then enters the main event loop.
 *
 * Build: clang++-18 -std=c++20 (see Makefile)
 */

#include "winx_speech.h"
#include "json_mini.h"

#include <cstdlib>
#include <cstdio>
#include <cctype>
#include <csignal>
#include <stdexcept>
#include <string>

static volatile sig_atomic_t g_running = 1;

static void on_signal(int /*sig*/) noexcept { g_running = 0; }

int main(int /*argc*/, char ** /*argv*/) {
    std::signal(SIGINT,  on_signal);
    std::signal(SIGTERM, on_signal);

    const char *socket_path = std::getenv("SPEECH_SOCKET");
    if (!socket_path) socket_path = "/run/winx/speech.sock";

    const char *stt_model = std::getenv("SPEECH_STT_MODEL");
    if (!stt_model) stt_model = "models/ggml-base.en.bin";

    const char *tts_voice = std::getenv("SPEECH_TTS_VOICE");
    if (!tts_voice) tts_voice = "models/es_ES-mls-medium.onnx";

    // Motor nativo winx-tts: directorio del modelo (config.json + model.safetensors).
    const char *tts_model_dir = std::getenv("SPEECH_TTS_MODEL_DIR");
    if (!tts_model_dir) tts_model_dir = "models/voices/es_ES";

    winx::SpeechConfig cfg{
        .socket_path   = socket_path,
        .stt_model     = stt_model,
        .tts_voice     = tts_voice,
        .tts_model_dir = tts_model_dir,
        .sample_rate   = 16000,
    };

    winx::PipeWireCapture capture(cfg);
    winx::WhisperEngine   whisper(cfg);
    winx::WinxTtsEngine   winxtts(cfg); // motor nativo (preferente, W1/W2)
    winx::PiperEngine     piper(cfg);   // fallback neural (requiere modelo .onnx)
    winx::EspeakFallback  espeak(cfg);  // fallback SIEMPRE disponible (sin modelo)
    winx::IpcSocket       ipc(cfg);

    const bool mock_audio = (std::getenv("WINX_MOCK_AUDIO") != nullptr);
    // Disponibilidad real de captura/STT (degradación elegante, ver abajo).
    bool cap_ok = false;
    bool stt_ok = false;
    bool piper_ok = false;
    bool winxtts_ok = false;
    bool espeak_ok = false;

    if (mock_audio) {
        // In mock mode skip real hardware init — IPC-only smoke test
        std::fprintf(stderr, "winx-speechd: mock-audio mode (no PipeWire/whisper/piper)\n");
    } else {
        // Degradación elegante (rc8): NINGÚN motor es fatal. Sin PipeWire (live
        // root sin sesión de audio) la captura/STT quedan off y el daemon sigue
        // sirviendo IPC + TTS; sin modelos, los métodos afectados devuelven
        // error por-request. Antes cualquier fallo era exit(1) y el unit
        // entraba en bucle de restart (visto en rc8).
        cap_ok = capture.init();
        if (!cap_ok)
            std::fprintf(stderr, "winx-speechd: captura PipeWire no disponible (STT/wakeword off)\n");
        stt_ok = whisper.init();
        if (!stt_ok)
            std::fprintf(stderr, "winx-speechd: whisper no disponible (modelo STT ausente)\n");
        piper_ok = piper.init();
        if (!piper_ok)
            std::fprintf(stderr, "winx-speechd: piper no disponible (modelo TTS ausente)\n");
        // Motor nativo winx-tts: no fatal — si no carga, se usa Piper.
        winxtts_ok = winxtts.init() && winxtts.available();
        std::fprintf(stderr, "winx-speechd: winx-tts %s\n",
                     winxtts_ok ? "ready (preferred TTS)" : "unavailable (using Piper)");
        // espeak-ng: fallback de TTS que NO requiere modelo descargado. Garantiza
        // que speech.tts nunca quede mudo out-of-box (voz robótica pero funcional)
        // hasta que se instalen los modelos neuronales (winx-tts/piper).
        espeak_ok = espeak.init();
        std::fprintf(stderr, "winx-speechd: espeak-ng %s\n",
                     espeak_ok ? "ready (TTS fallback)" : "unavailable");
    }

    if (!ipc.init()) {
        std::fprintf(stderr, "winx-speechd: IPC init failed\n");
        return 1;
    }

    std::fprintf(stderr, "winx-speechd: ready on %s\n", socket_path);

    // ---------------------------------------------------------------------------
    // Register the JSON-RPC dispatch handler
    // ---------------------------------------------------------------------------
    // speech.wakeword { "keyword": "JarWinX" }
    //   Loop 2-second capture/STT cycles until the keyword appears in the
    //   transcript (case-insensitive), then return {}.
    //
    // speech.stt { "duration_ms": 5000 }
    //   Capture audio for duration_ms and return { "text": "...", "confidence": 0.9 }.
    //
    // speech.tts { "text": "..." }
    //   Synthesise text via piper and play back via PipeWire.  Returns {}.
    // ---------------------------------------------------------------------------

    auto to_lower = [](std::string s) {
        for (char &c : s) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
        return s;
    };

    ipc.set_handler([&](std::string_view method,
                        std::string_view params_json) -> std::string {
        const std::string params(params_json);

        if (method == "speech.wakeword") {
            if (mock_audio) return "{}";
            // Sin captura o sin modelo STT el bucle sería un spin infinito.
            if (!cap_ok || !stt_ok)
                return "{\"error\":\"captura/STT no disponibles (PipeWire o modelo ausente)\"}";
            // Extract optional keyword (default "jarwinx")
            std::string kw = winx::json_str(params, "keyword");
            kw = kw.empty() ? std::string("jarwinx") : to_lower(kw);

            // Poll 2-second chunks until keyword found
            while (g_running) {
                auto pcm = capture.capture(2000);
                const auto text = to_lower(whisper.transcribe(pcm));
                if (text.find(kw) != std::string::npos) break;
            }
            return "{}";
        }

        if (method == "speech.stt") {
            if (mock_audio) return "{\"text\":\"\",\"confidence\":0.0}";
            if (!cap_ok || !stt_ok)
                return "{\"error\":\"captura/STT no disponibles (PipeWire o modelo ausente)\"}";
            const int64_t dm = winx::json_int(params, "duration_ms");
            const int duration_ms = (dm > 0) ? static_cast<int>(dm) : 5000;
            auto pcm = capture.capture(duration_ms);
            const std::string text = whisper.transcribe(pcm);
            return "{\"text\":\"" + winx::json_esc(text) + "\",\"confidence\":0.9}";
        }

        if (method == "speech.tts") {
            // Params: text (req), voice (opt), rate (length_scale), pitch.
            const std::string text  = winx::json_str(params, "text");
            const float       rate  = static_cast<float>(winx::json_f64(params, "rate", 1.0));
            const float       pitch = static_cast<float>(winx::json_f64(params, "pitch", 1.0));
            // voice: reservado para seleccion de modelo multi-voz (W4); el modelo
            // activo lo fija SPEECH_TTS_MODEL_DIR. speaker_id multi-speaker: -1.
            if (!mock_audio) {
                // Preferir el motor nativo winx-tts; si no esta disponible o
                // falla, recurrir a Piper SOLO si inicializó. Sin PipeWire
                // piper.init() devuelve false y su stream queda NULL: llamar
                // speak() entonces se bloquearía en pw_main_loop_run para
                // siempre y colgaría el daemon (bucle IPC single-thread).
                bool spoke = winxtts_ok &&
                             winxtts.speak(text, rate, pitch, /*speaker_id=*/-1);
                if (!spoke && piper_ok) spoke = piper.speak(text);
                // Último recurso: espeak-ng (no requiere modelo). Garantiza voz
                // out-of-box aunque no haya modelos neuronales instalados.
                if (!spoke && espeak_ok) spoke = espeak.speak(text);
                if (!spoke)
                    return "{\"error\":\"TTS no disponible (ni winx-tts/piper/espeak ni PipeWire)\"}";
            }
            return "{}";
        }

        throw std::runtime_error("unknown method: " + std::string(method));
    });

    // Event loop — poll IPC socket for incoming connections and requests
    while (g_running) {
        ipc.poll_once(/* timeout_ms = */ 100);
    }

    ipc.shutdown();
    std::fprintf(stderr, "winx-speechd: shutdown\n");
    return 0;
}
