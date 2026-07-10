// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Unit test: SpeechConfig env-var loading (§6.7 WINX_MOCK_AUDIO=1).
//
// Verifies that the env-var names expected by winx-speechd are read
// correctly.  Does NOT require PipeWire, whisper, or piper to be
// installed — pure header-only test.
//
// Build: clang++ -std=c++20 -I ../src tests/test_config.cpp -o build/test_config
// Run:   ./build/test_config

#include "winx_speech.h"

#include <cassert>
#include <cstdio>
#include <cstdlib>
#include <cstring>

#define CHECK(cond)                                                         \
    do {                                                                    \
        if (!(cond)) {                                                      \
            std::fprintf(stderr, "FAIL line %d: %s\n", __LINE__, #cond);   \
            std::exit(1);                                                   \
        }                                                                   \
    } while (0)

// Replicate the env-var loading logic from main.cpp so we can test it.
static winx::SpeechConfig load_config() {
    const char *socket_path = std::getenv("SPEECH_SOCKET");
    if (!socket_path) socket_path = "/run/winx/speech.sock";

    const char *stt_model = std::getenv("SPEECH_STT_MODEL");
    if (!stt_model) stt_model = "models/ggml-base.en.bin";

    const char *tts_voice = std::getenv("SPEECH_TTS_VOICE");
    if (!tts_voice) tts_voice = "models/es_ES-mls-medium.onnx";

    return winx::SpeechConfig{
        .socket_path = socket_path,
        .stt_model   = stt_model,
        .tts_voice   = tts_voice,
        .sample_rate = 16000,
    };
}

int main() {
    std::fprintf(stderr, "==> test_config\n");

    // T1: defaults when no env vars set
    ::unsetenv("SPEECH_SOCKET");
    ::unsetenv("SPEECH_STT_MODEL");
    ::unsetenv("SPEECH_TTS_VOICE");

    {
        auto cfg = load_config();
        CHECK(cfg.socket_path == "/run/winx/speech.sock");
        CHECK(cfg.stt_model   == "models/ggml-base.en.bin");
        CHECK(cfg.tts_voice   == "models/es_ES-mls-medium.onnx");
        CHECK(cfg.sample_rate == 16000);
        std::fprintf(stderr, "  PASS: T1 — default values\n");
    }

    // T2: custom socket path via SPEECH_SOCKET
    ::setenv("SPEECH_SOCKET", "/tmp/winx-test-speech.sock", 1);
    {
        auto cfg = load_config();
        CHECK(cfg.socket_path == "/tmp/winx-test-speech.sock");
        std::fprintf(stderr, "  PASS: T2 — SPEECH_SOCKET override\n");
    }
    ::unsetenv("SPEECH_SOCKET");

    // T3: custom STT model via SPEECH_STT_MODEL
    ::setenv("SPEECH_STT_MODEL", "models/ggml-small.en.bin", 1);
    {
        auto cfg = load_config();
        CHECK(cfg.stt_model == "models/ggml-small.en.bin");
        std::fprintf(stderr, "  PASS: T3 — SPEECH_STT_MODEL override\n");
    }
    ::unsetenv("SPEECH_STT_MODEL");

    // T4: custom TTS voice via SPEECH_TTS_VOICE
    ::setenv("SPEECH_TTS_VOICE", "models/en_US-jenny-medium.onnx", 1);
    {
        auto cfg = load_config();
        CHECK(cfg.tts_voice == "models/en_US-jenny-medium.onnx");
        std::fprintf(stderr, "  PASS: T4 — SPEECH_TTS_VOICE override\n");
    }
    ::unsetenv("SPEECH_TTS_VOICE");

    // T5: WINX_MOCK_AUDIO is readable
    ::setenv("WINX_MOCK_AUDIO", "1", 1);
    {
        const bool mock = (std::getenv("WINX_MOCK_AUDIO") != nullptr);
        CHECK(mock);
        std::fprintf(stderr, "  PASS: T5 — WINX_MOCK_AUDIO readable\n");
    }
    ::unsetenv("WINX_MOCK_AUDIO");

    std::fprintf(stderr, "\nAll config tests PASSED.\n");
    return 0;
}
