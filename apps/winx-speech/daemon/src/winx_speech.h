// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * winx_speech.h — shared types and forward declarations for winx-speechd.
 */

#pragma once

#include <cstdint>
#include <functional>
#include <string>
#include <string_view>
#include <span>
#include <vector>

namespace winx {

struct SpeechConfig {
    std::string socket_path;
    std::string stt_model;
    std::string tts_voice;      // modelo Piper (.onnx) — fallback
    std::string tts_model_dir;  // dir del motor nativo winx-tts (config.json + model.safetensors)
    int         sample_rate = 16000;
};

// ---------------------------------------------------------------------------
// PipeWireCapture
// ---------------------------------------------------------------------------
class PipeWireCapture {
public:
    explicit PipeWireCapture(const SpeechConfig &cfg);
    ~PipeWireCapture();

    PipeWireCapture(const PipeWireCapture &) = delete;
    PipeWireCapture &operator=(const PipeWireCapture &) = delete;

    [[nodiscard]] bool init();

    /** Capture `duration_ms` milliseconds of audio. Returns PCM f32 frames. */
    [[nodiscard]] std::vector<float> capture(int duration_ms);

    static void s_on_process(void *userdata);

private:
    struct Impl;
    Impl *d_ = nullptr;
    const SpeechConfig &cfg_;
};

// ---------------------------------------------------------------------------
// WhisperEngine  (STT)
// ---------------------------------------------------------------------------
class WhisperEngine {
public:
    explicit WhisperEngine(const SpeechConfig &cfg);
    ~WhisperEngine();

    WhisperEngine(const WhisperEngine &) = delete;
    WhisperEngine &operator=(const WhisperEngine &) = delete;

    [[nodiscard]] bool init();

    /** Transcribe PCM f32 audio frames to text. */
    [[nodiscard]] std::string transcribe(std::span<const float> pcm);

private:
    struct Impl;
    Impl *d_ = nullptr;
    const SpeechConfig &cfg_;
};

// ---------------------------------------------------------------------------
// PiperEngine  (TTS)
// ---------------------------------------------------------------------------
class PiperEngine {
public:
    explicit PiperEngine(const SpeechConfig &cfg);
    ~PiperEngine();

    PiperEngine(const PiperEngine &) = delete;
    PiperEngine &operator=(const PiperEngine &) = delete;

    [[nodiscard]] bool init();

    /** Synthesise text to PCM f32 frames.  Plays back via PipeWire. */
    [[nodiscard]] bool speak(std::string_view text);

    static void s_on_playback_process(void *userdata);

private:
    struct Impl;
    Impl *d_ = nullptr;
    const SpeechConfig &cfg_;
};

// ---------------------------------------------------------------------------
// WinxTtsEngine  (TTS nativo WinX — motor propio winx-tts via libwinx_tts.so)
// ---------------------------------------------------------------------------
//
// Carga libwinx_tts.so (MPL-2.0) con dlopen, como Piper, para mantener la
// frontera de licencia (ADR-0004 / ROADMAP W6) y permitir que el motor sea
// opcional. Si la .so o el modelo no estan, available()==false y el llamante
// recurre a Piper (ADR-0057, estrategia incremental W1).
class WinxTtsEngine {
public:
    explicit WinxTtsEngine(const SpeechConfig &cfg);
    ~WinxTtsEngine();

    WinxTtsEngine(const WinxTtsEngine &) = delete;
    WinxTtsEngine &operator=(const WinxTtsEngine &) = delete;

    /** dlopen + carga del modelo. No fatal: devuelve true siempre, consultar
     *  available() para saber si el motor quedo operativo. */
    [[nodiscard]] bool init();

    /** true si la .so y el modelo se cargaron y speak() puede sintetizar. */
    [[nodiscard]] bool available() const noexcept;

    /** Sintetiza `text` y lo reproduce por PipeWire.
     *  @param rate       length_scale (>1 = mas lento).
     *  @param pitch      multiplicador de tono (1.0 = sin cambio).
     *  @param speaker_id -1 = single-speaker. */
    [[nodiscard]] bool speak(std::string_view text, float rate, float pitch,
                             int speaker_id);

    static void s_on_playback_process(void *userdata);

private:
    struct Impl;
    Impl *d_ = nullptr;
    const SpeechConfig &cfg_;
};

// ---------------------------------------------------------------------------
// EspeakFallback  (TTS fallback when piper unavailable)
// ---------------------------------------------------------------------------
class EspeakFallback {
public:
    explicit EspeakFallback(const SpeechConfig &cfg);
    [[nodiscard]] bool init();
    [[nodiscard]] bool speak(std::string_view text);

private:
    const SpeechConfig &cfg_;
};

// ---------------------------------------------------------------------------
// IpcSocket  (/run/winx/speech.sock)
// ---------------------------------------------------------------------------

/**
 * Handler type for incoming JSON-RPC 2.0 requests.
 *
 * @param method      e.g. "speech.stt", "speech.tts", "speech.wakeword"
 * @param params_json Raw JSON object string extracted from the request.
 * @return            JSON value string that becomes the "result" field.
 *                    Throw std::exception to return a JSON-RPC error response.
 */
using SpeechRequestHandler =
    std::function<std::string(std::string_view method, std::string_view params_json)>;

class IpcSocket {
public:
    explicit IpcSocket(const SpeechConfig &cfg);
    ~IpcSocket();

    IpcSocket(const IpcSocket &) = delete;
    IpcSocket &operator=(const IpcSocket &) = delete;

    [[nodiscard]] bool init();

    /** Register the dispatch callback before calling poll_once(). */
    void set_handler(SpeechRequestHandler handler);

    void poll_once(int timeout_ms);
    void shutdown();

private:
    struct Impl;
    Impl *d_ = nullptr;
    const SpeechConfig &cfg_;
};

} // namespace winx
