// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * PipeWireCapture — audio capture from the default PipeWire source.
 *
 * Opens a PipeWire stream in CAPTURE direction at 16 kHz mono float32.
 * capture() blocks the calling thread until the requested duration of audio
 * has been collected, then returns the PCM buffer for STT processing.
 *
 * Build dependency: libpipewire-0.3-dev, libspa-0.2-dev
 *   pkg-config:  libpipewire-0.3
 */

#include "winx_speech.h"

#include <pipewire/pipewire.h>
#include <spa/param/audio/format-utils.h>

#include <cerrno>
#include <condition_variable>
#include <cstdio>
#include <cstring>
#include <mutex>
#include <vector>

namespace winx {

struct PipeWireCapture::Impl {
    pw_main_loop *loop   = nullptr;
    pw_context   *ctx    = nullptr;
    pw_core      *core   = nullptr;
    pw_stream    *stream = nullptr;
    spa_hook      listener;

    // Shared state between PipeWire callback thread and capture() caller
    std::mutex              mtx;
    std::condition_variable cv;
    std::vector<float>      ring;      // accumulates incoming frames
    size_t                  need = 0;  // samples needed for current capture()
};

void PipeWireCapture::s_on_process(void *userdata) {
    auto *d = reinterpret_cast<PipeWireCapture::Impl *>(userdata);
    pw_buffer *buf = pw_stream_dequeue_buffer(d->stream);
    if (!buf) return;

    spa_buffer *sb = buf->buffer;
    if (!sb->datas[0].data) {
        pw_stream_queue_buffer(d->stream, buf);
        return;
    }

    const auto *src = static_cast<const float *>(sb->datas[0].data);
    const size_t n  = sb->datas[0].chunk->size / sizeof(float);

    {
        std::lock_guard<std::mutex> lk(d->mtx);
        d->ring.insert(d->ring.end(), src, src + n);
        if (d->ring.size() >= d->need) {
            // Signal capture() that enough data has arrived
            pw_main_loop_quit(d->loop);
        }
    }
    d->cv.notify_one();

    pw_stream_queue_buffer(d->stream, buf);
}

static const pw_stream_events kStreamEvents = {
    .version = PW_VERSION_STREAM_EVENTS,
    .process = &PipeWireCapture::s_on_process,
};

PipeWireCapture::PipeWireCapture(const SpeechConfig &cfg) : cfg_(cfg) {}

PipeWireCapture::~PipeWireCapture() {
    if (d_) {
        if (d_->stream) pw_stream_destroy(d_->stream);
        if (d_->core)   pw_core_disconnect(d_->core);
        if (d_->ctx)    pw_context_destroy(d_->ctx);
        if (d_->loop)   pw_main_loop_destroy(d_->loop);
        delete d_;
    }
}

bool PipeWireCapture::init() {
    d_ = new Impl{};

    int argc = 0;
    pw_init(&argc, nullptr);

    d_->loop = pw_main_loop_new(nullptr);
    if (!d_->loop) {
        std::fprintf(stderr, "PipeWireCapture: pw_main_loop_new failed\n");
        return false;
    }

    d_->ctx = pw_context_new(pw_main_loop_get_loop(d_->loop), nullptr, 0);
    if (!d_->ctx) {
        std::fprintf(stderr, "PipeWireCapture: pw_context_new failed\n");
        return false;
    }

    d_->core = pw_context_connect(d_->ctx, nullptr, 0);
    if (!d_->core) {
        std::fprintf(stderr, "PipeWireCapture: pw_context_connect failed: %s\n",
                     std::strerror(errno));
        return false;
    }

    // Build stream properties
    auto *props = pw_properties_new(
        PW_KEY_MEDIA_TYPE,    "Audio",
        PW_KEY_MEDIA_CATEGORY,"Capture",
        PW_KEY_MEDIA_ROLE,    "Communication",
        nullptr);

    d_->stream = pw_stream_new(d_->core, "winx-speechd-capture", props);
    if (!d_->stream) {
        std::fprintf(stderr, "PipeWireCapture: pw_stream_new failed\n");
        return false;
    }

    pw_stream_add_listener(d_->stream, &d_->listener,
                           &kStreamEvents, d_);

    // Negotiate format: mono float32 at cfg_.sample_rate
    uint8_t buffer[1024];
    spa_pod_builder b = SPA_POD_BUILDER_INIT(buffer, sizeof(buffer));
    spa_audio_info_raw info = SPA_AUDIO_INFO_RAW_INIT(
        .format   = SPA_AUDIO_FORMAT_F32,
        .rate     = static_cast<uint32_t>(cfg_.sample_rate),
        .channels = 1);
    const spa_pod *params[1] = {
        spa_format_audio_raw_build(&b, SPA_PARAM_EnumFormat, &info) };

    if (pw_stream_connect(d_->stream, PW_DIRECTION_INPUT, PW_ID_ANY,
                          static_cast<pw_stream_flags>(
                              PW_STREAM_FLAG_AUTOCONNECT | PW_STREAM_FLAG_MAP_BUFFERS),
                          params, 1) < 0) {
        std::fprintf(stderr, "PipeWireCapture: pw_stream_connect failed\n");
        return false;
    }

    std::fprintf(stderr, "PipeWireCapture: stream connected at %d Hz\n",
                 cfg_.sample_rate);
    return true;
}

std::vector<float> PipeWireCapture::capture(int duration_ms) {
    if (!d_ || !d_->loop) return {};

    const size_t n_need = static_cast<size_t>(cfg_.sample_rate) *
                          static_cast<size_t>(duration_ms) / 1000;
    {
        std::lock_guard<std::mutex> lk(d_->mtx);
        d_->ring.clear();
        d_->need = n_need;
    }

    // Run the event loop until enough samples arrive (or stream error)
    pw_main_loop_run(d_->loop);

    std::lock_guard<std::mutex> lk(d_->mtx);
    // Return exactly n_need samples (trim if slightly more arrived)
    if (d_->ring.size() > n_need) d_->ring.resize(n_need);
    return std::move(d_->ring);
}

} // namespace winx

