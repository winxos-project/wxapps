// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * WhisperEngine — speech-to-text via whisper.cpp C API.
 *
 * Model path from SpeechConfig::stt_model (default /opt/winx/models/ggml-base.bin).
 * GPU offload is disabled (use_gpu=false) for deterministic inference and to avoid
 * runtime driver requirements at boot time.
 *
 * Build dependency: repos/whisper.cpp
 *   headers: repos/whisper.cpp/include/whisper.h
 *   link:    -lwhisper  (see apps/winx-speech/Makefile)
 */

#include "winx_speech.h"

// whisper.cpp C API
#include <whisper.h>

#include <cstdio>
#include <string>
#include <vector>

namespace winx {

struct WhisperEngine::Impl {
    whisper_context *ctx = nullptr;
};

WhisperEngine::WhisperEngine(const SpeechConfig &cfg) : cfg_(cfg) {}

WhisperEngine::~WhisperEngine() {
    if (d_) {
        if (d_->ctx) whisper_free(d_->ctx);
        delete d_;
    }
}

bool WhisperEngine::init() {
    d_ = new Impl{};

    whisper_context_params cparams = whisper_context_default_params();
    cparams.use_gpu = false; // deterministic; no CUDA/Metal required

    d_->ctx = whisper_init_from_file_with_params(cfg_.stt_model.c_str(), cparams);
    if (!d_->ctx) {
        std::fprintf(stderr, "WhisperEngine: failed to load model: %s\n",
                     cfg_.stt_model.c_str());
        return false;
    }

    std::fprintf(stderr, "WhisperEngine: loaded model %s\n", cfg_.stt_model.c_str());
    return true;
}

std::string WhisperEngine::transcribe(std::span<const float> pcm) {
    if (!d_ || !d_->ctx || pcm.empty()) return {};

    // whisper.cpp expects 16 kHz mono float32 PCM
    whisper_full_params params = whisper_full_default_params(WHISPER_SAMPLING_GREEDY);
    params.print_progress   = false;
    params.print_realtime   = false;
    params.print_timestamps = false;
    params.language         = "en";
    params.single_segment   = false;
    params.no_context       = true; // each utterance is independent

    if (whisper_full(d_->ctx, params,
                     pcm.data(), static_cast<int>(pcm.size())) != 0) {
        std::fprintf(stderr, "WhisperEngine: whisper_full() failed\n");
        return {};
    }

    const int n_seg = whisper_full_n_segments(d_->ctx);
    std::string result;
    result.reserve(256);
    for (int i = 0; i < n_seg; ++i) {
        const char *seg = whisper_full_get_segment_text(d_->ctx, i);
        if (seg) result += seg;
    }

    // Trim leading/trailing whitespace
    auto first = result.find_first_not_of(" \t\r\n");
    if (first == std::string::npos) return {};
    auto last = result.find_last_not_of(" \t\r\n");
    return result.substr(first, last - first + 1);
}

} // namespace winx

