// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * PiperEngine — TTS using libpiper (rhasspy/piper1-gpl).
 *
 * libpiper is GPL 3.0.  Per WinX policy (PROJECT-GUIDELINES §6.4) it is
 * loaded at runtime via dlopen() as a shared library so the MIT-licensed
 * winx-speechd binary is not GPL-contaminated.
 *
 * API used (from repos/piper1-gpl/libpiper/include/piper.h — C API):
 *   piper_synthesizer *piper_create(model, config, espeak_data)
 *   piper_synthesize_options piper_default_synthesize_options(synth)
 *   int piper_synthesize_start(synth, text, opts)
 *   int piper_synthesize_next(synth, &chunk)   → PIPER_OK=0 | PIPER_DONE=1
 *   void piper_free(synth)
 *
 * The audio chunks contain float32 samples at chunk.sample_rate Hz.
 * They are fed into a PipeWire PLAYBACK stream (SPA_AUDIO_FORMAT_F32).
 *
 * Build: engines/piper/build/libpiper.so  (built by 'make deps')
 * espeak-ng data: engines/piper/build/espeak_ng-install/share/espeak-ng-data/
 */

#include "winx_speech.h"
#include "audio_policy.h"

// piper.h is a C header; included only for struct/constant definitions.
// The actual symbols are resolved at runtime via dlopen.
#include <piper.h>

#include <pipewire/pipewire.h>
#include <spa/param/audio/format-utils.h>

#include <cerrno>
#include <cstdio>
#include <cstring>
#include <dlfcn.h>
#include <string>
#include <vector>

namespace winx {

// ---------------------------------------------------------------------------
// dlopen function pointer types (C linkage — no name mangling)
// ---------------------------------------------------------------------------
using FnCreate    = piper_synthesizer *(*)(const char *, const char *,
                                           const char *);
using FnFree      = void (*)(piper_synthesizer *);
using FnDefOpts   = piper_synthesize_options (*)(piper_synthesizer *);
using FnStart     = int (*)(piper_synthesizer *, const char *,
                             const piper_synthesize_options *);
using FnNext      = int (*)(piper_synthesizer *, piper_audio_chunk *);

struct PiperEngine::Impl {
    // dlopen handle
    void *dl_handle = nullptr;

    // Resolved symbols
    FnCreate  fn_create = nullptr;
    FnFree    fn_free   = nullptr;
    FnDefOpts fn_opts   = nullptr;
    FnStart   fn_start  = nullptr;
    FnNext    fn_next   = nullptr;

    // Active synthesizer (created per init)
    piper_synthesizer *synth = nullptr;

    // PipeWire playback
    pw_main_loop *loop   = nullptr;
    pw_context   *ctx    = nullptr;
    pw_core      *core   = nullptr;
    pw_stream    *stream = nullptr;
    spa_hook      listener;

    // Shared playback state between callback and speak()
    const float *play_ptr = nullptr;
    size_t       play_rem = 0;
    int          play_rate = 22050;
};

void PiperEngine::s_on_playback_process(void *userdata) {
    auto *d = reinterpret_cast<PiperEngine::Impl *>(userdata);
    pw_buffer *buf = pw_stream_dequeue_buffer(d->stream);
    if (!buf) return;

    spa_buffer *sb   = buf->buffer;
    auto *dst        = static_cast<float *>(sb->datas[0].data);
    const size_t max = sb->datas[0].maxsize / sizeof(float);
    const size_t n   = d->play_rem < max ? d->play_rem : max;

    std::memcpy(dst, d->play_ptr, n * sizeof(float));
    sb->datas[0].chunk->size   = static_cast<uint32_t>(n * sizeof(float));
    sb->datas[0].chunk->offset = 0;
    sb->datas[0].chunk->stride = static_cast<int32_t>(sizeof(float));

    d->play_ptr += n;
    d->play_rem -= n;
    if (d->play_rem == 0) pw_main_loop_quit(d->loop);

    pw_stream_queue_buffer(d->stream, buf);
}

static const pw_stream_events kPlaybackEvents = {
    .version = PW_VERSION_STREAM_EVENTS,
    .process = &PiperEngine::s_on_playback_process,
};

PiperEngine::PiperEngine(const SpeechConfig &cfg) : cfg_(cfg) {}

PiperEngine::~PiperEngine() {
    if (d_) {
        if (d_->synth && d_->fn_free) d_->fn_free(d_->synth);
        if (d_->stream) pw_stream_destroy(d_->stream);
        if (d_->core)   pw_core_disconnect(d_->core);
        if (d_->ctx)    pw_context_destroy(d_->ctx);
        if (d_->loop)   pw_main_loop_destroy(d_->loop);
        if (d_->dl_handle) ::dlclose(d_->dl_handle);
        delete d_;
    }
}

bool PiperEngine::init() {
    d_ = new Impl{};

    // --- Locate libpiper.so ---
    // Primary: next to this binary; fallback: engines/piper/build/
    const char *piper_so_paths[] = {
        "engines/piper/build/libpiper.so",
        "/winx/lib/libpiper.so",
        "libpiper.so",
        nullptr,
    };

    for (const char **p = piper_so_paths; *p; ++p) {
        d_->dl_handle = ::dlopen(*p, RTLD_LAZY | RTLD_LOCAL);
        if (d_->dl_handle) {
            std::fprintf(stderr, "PiperEngine: loaded %s\n", *p);
            break;
        }
    }

    if (!d_->dl_handle) {
        std::fprintf(stderr,
                     "PiperEngine: dlopen(libpiper.so) failed — espeak-ng fallback active\n");
        return true; // non-fatal: speak() will fall back to espeak-ng binary
    }

    // Resolve C symbols (no mangling)
    d_->fn_create = reinterpret_cast<FnCreate>(::dlsym(d_->dl_handle, "piper_create"));
    d_->fn_free   = reinterpret_cast<FnFree>(  ::dlsym(d_->dl_handle, "piper_free"));
    d_->fn_opts   = reinterpret_cast<FnDefOpts>(::dlsym(d_->dl_handle, "piper_default_synthesize_options"));
    d_->fn_start  = reinterpret_cast<FnStart>( ::dlsym(d_->dl_handle, "piper_synthesize_start"));
    d_->fn_next   = reinterpret_cast<FnNext>(  ::dlsym(d_->dl_handle, "piper_synthesize_next"));

    if (!d_->fn_create || !d_->fn_free || !d_->fn_opts ||
        !d_->fn_start  || !d_->fn_next) {
        std::fprintf(stderr, "PiperEngine: missing symbols in libpiper.so\n");
        ::dlclose(d_->dl_handle); d_->dl_handle = nullptr;
        return true; // non-fatal fallback
    }

    // espeak-ng data shipped alongside libpiper.so build
    const char *espeak_data = std::getenv("PIPER_ESPEAK_DATA");
    if (!espeak_data)
        espeak_data = "engines/piper/build/espeak_ng-install/share/espeak-ng-data";

    const std::string model_path  = cfg_.tts_voice;
    const std::string config_path = cfg_.tts_voice + ".json";

    d_->synth = d_->fn_create(model_path.c_str(),
                               config_path.c_str(),
                               espeak_data);
    if (!d_->synth) {
        std::fprintf(stderr, "PiperEngine: piper_create(%s) failed\n",
                     model_path.c_str());
        return true; // non-fatal fallback
    }

    // --- PipeWire playback stream ---
    int argc = 0;
    pw_init(&argc, nullptr); // idempotent

    d_->loop = pw_main_loop_new(nullptr);
    d_->ctx  = pw_context_new(pw_main_loop_get_loop(d_->loop), nullptr, 0);
    d_->core = pw_context_connect(d_->ctx, nullptr, 0);
    if (!d_->core) {
        std::fprintf(stderr, "PiperEngine: pw_context_connect failed: %s\n",
                     std::strerror(errno));
        return false;
    }

    auto *props = pw_properties_new(
        PW_KEY_MEDIA_TYPE,     "Audio",
        PW_KEY_MEDIA_CATEGORY, "Playback",
        PW_KEY_MEDIA_ROLE,     "Speech",
        nullptr);
    d_->stream = pw_stream_new(d_->core, "winx-speechd-tts", props);
    pw_stream_add_listener(d_->stream, &d_->listener,
                           &kPlaybackEvents, d_);

    // Rate negotiated per-chunk in speak(); connect with generic F32 params
    uint8_t buf[1024];
    spa_pod_builder b = SPA_POD_BUILDER_INIT(buf, sizeof(buf));
    spa_audio_info_raw info = SPA_AUDIO_INFO_RAW_INIT(
        .format   = SPA_AUDIO_FORMAT_F32,
        .rate     = static_cast<uint32_t>(d_->play_rate),
        .channels = 1);
    const spa_pod *params[1] = {
        spa_format_audio_raw_build(&b, SPA_PARAM_EnumFormat, &info) };
    pw_stream_connect(d_->stream, PW_DIRECTION_OUTPUT, PW_ID_ANY,
                      static_cast<pw_stream_flags>(
                          PW_STREAM_FLAG_AUTOCONNECT | PW_STREAM_FLAG_MAP_BUFFERS),
                      params, 1);

    std::fprintf(stderr, "PiperEngine: ready (voice=%s)\n",
                 cfg_.tts_voice.c_str());
    return true;
}

bool PiperEngine::speak(std::string_view text) {
    if (!d_) return false;

    // Fallback path: no libpiper — use espeak-ng binary
    if (!d_->synth || !d_->fn_start || !d_->fn_next) {
        std::string cmd = "espeak-ng -- \"" + std::string(text) + "\"";
        ::system(cmd.c_str()); // NOLINT (fallback only, offline)
        return true;
    }

    // Start synthesis
    piper_synthesize_options opts = d_->fn_opts(d_->synth);
    int rc = d_->fn_start(d_->synth, std::string(text).c_str(), &opts);
    if (rc != PIPER_OK) {
        std::fprintf(stderr, "PiperEngine: piper_synthesize_start failed: %d\n", rc);
        return false;
    }

    // Collect all chunks and play back
    std::vector<float> audio;
    piper_audio_chunk chunk{};
    while ((rc = d_->fn_next(d_->synth, &chunk)) == PIPER_OK || chunk.is_last) {
        if (chunk.samples && chunk.num_samples > 0) {
            audio.insert(audio.end(), chunk.samples,
                         chunk.samples + chunk.num_samples);
            d_->play_rate = chunk.sample_rate;
        }
        if (chunk.is_last) break;
        if (rc != PIPER_OK) break;
    }

    if (audio.empty()) return false;

    // Audio policy (ADR-0088): honour default-render volume/mute via Audiosrv;
    // degrades to unity gain when Audiosrv is unavailable (current behaviour).
    const RenderPolicy pol = query_render_policy();
    if (pol.muted) return true; // muted: nothing to play (success)

    if (!d_->loop) return true; // no PipeWire in test mode

    apply_render_gain(audio, pol);
    d_->play_ptr  = audio.data();
    d_->play_rem  = audio.size();
    pw_main_loop_run(d_->loop); // blocks until all frames delivered
    return true;
}

} // namespace winx

