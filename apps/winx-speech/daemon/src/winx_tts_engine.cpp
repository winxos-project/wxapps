// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * WinxTtsEngine — TTS nativo de WinX usando el motor propio winx-tts.
 *
 * El motor (VITS sobre candle, Rust) reusa Coqui (MPL-2.0) y se distribuye como
 * libwinx_tts.so. Igual que Piper (GPL), se carga en runtime via dlopen() para
 * mantener la frontera de licencia con el binario MIT winx-speechd
 * (PROJECT-GUIDELINES §6.4, ADR-0004, ROADMAP W6) y para que el motor sea
 * opcional (si falta la .so o el modelo, el daemon recurre a Piper — W1).
 *
 * ABI C consumida (subsystems/.../tts/crates/tts-capi/include/winx_tts.h):
 *   uint32_t     winx_tts_abi_version(void)
 *   WinxTts*     winx_tts_open(const char *model_dir)
 *   int          winx_tts_synthesize(h, text, length_scale, noise_scale, pitch,
 *                                     speaker_id, seed, &samples, &len, &rate)
 *   void         winx_tts_free_buffer(float *samples, size_t len)
 *   void         winx_tts_close(WinxTts *h)
 *   const char*  winx_tts_last_error(void)
 *
 * El audio es f32 mono [-1,1] a `rate` Hz; se reproduce por un stream PLAYBACK
 * de PipeWire (SPA_AUDIO_FORMAT_F32), igual que PiperEngine.
 *
 * libwinx_tts.so se construye con:  cargo build -p tts-capi --release
 * (queda en target/release/libwinx_tts.so).
 */

#include "winx_speech.h"
#include "audio_policy.h"

#include <pipewire/pipewire.h>
#include <spa/param/audio/format-utils.h>

#include <cerrno>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <dlfcn.h>
#include <string>
#include <vector>

// Tipo opaco de la ABI C (declaracion adelantada; no necesitamos su layout).
extern "C" {
struct WinxTts;
}

namespace winx {

// ---------------------------------------------------------------------------
// Punteros a funcion de la ABI C (sin mangling)
// ---------------------------------------------------------------------------
using FnVersion = uint32_t (*)();
using FnOpen    = WinxTts *(*)(const char *);
using FnSynth   = int (*)(WinxTts *, const char *, float, float, float,
                          int32_t, uint64_t, float **, size_t *, uint32_t *);
using FnFree    = void (*)(float *, size_t);
using FnClose   = void (*)(WinxTts *);
using FnLastErr = const char *(*)();

struct WinxTtsEngine::Impl {
    // dlopen
    void *dl_handle = nullptr;

    // Simbolos resueltos
    FnVersion fn_version = nullptr;
    FnOpen    fn_open    = nullptr;
    FnSynth   fn_synth   = nullptr;
    FnFree    fn_free    = nullptr;
    FnClose   fn_close   = nullptr;
    FnLastErr fn_lasterr = nullptr;

    // Modelo cargado
    WinxTts *model = nullptr;
    bool     ready = false;

    // PipeWire playback
    pw_main_loop *loop   = nullptr;
    pw_context   *ctx    = nullptr;
    pw_core      *core   = nullptr;
    pw_stream    *stream = nullptr;
    spa_hook      listener;

    // Estado de reproduccion compartido entre callback y speak()
    const float *play_ptr  = nullptr;
    size_t       play_rem  = 0;
    int          play_rate = 22050;
};

void WinxTtsEngine::s_on_playback_process(void *userdata) {
    auto *d = reinterpret_cast<WinxTtsEngine::Impl *>(userdata);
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

static const pw_stream_events kWinxPlaybackEvents = {
    .version = PW_VERSION_STREAM_EVENTS,
    .process = &WinxTtsEngine::s_on_playback_process,
};

WinxTtsEngine::WinxTtsEngine(const SpeechConfig &cfg) : cfg_(cfg) {}

WinxTtsEngine::~WinxTtsEngine() {
    if (d_) {
        if (d_->model && d_->fn_close) d_->fn_close(d_->model);
        if (d_->stream) pw_stream_destroy(d_->stream);
        if (d_->core)   pw_core_disconnect(d_->core);
        if (d_->ctx)    pw_context_destroy(d_->ctx);
        if (d_->loop)   pw_main_loop_destroy(d_->loop);
        if (d_->dl_handle) ::dlclose(d_->dl_handle);
        delete d_;
    }
}

bool WinxTtsEngine::available() const noexcept {
    return d_ && d_->ready;
}

bool WinxTtsEngine::init() {
    d_ = new Impl{};

    // --- Localizar libwinx_tts.so ---
    const char *env_so = std::getenv("WINX_TTS_LIB");
    const char *so_paths[] = {
        env_so,
        "libwinx_tts.so",
        "/winx/lib/libwinx_tts.so",
        "engines/winx-tts/libwinx_tts.so",
        nullptr,
    };
    for (const char **p = so_paths; *p; ++p) {
        if (!**p) continue;
        d_->dl_handle = ::dlopen(*p, RTLD_LAZY | RTLD_LOCAL);
        if (d_->dl_handle) {
            std::fprintf(stderr, "WinxTtsEngine: loaded %s\n", *p);
            break;
        }
    }
    if (!d_->dl_handle) {
        std::fprintf(stderr,
                     "WinxTtsEngine: dlopen(libwinx_tts.so) failed — Piper fallback active\n");
        return true; // no fatal: available()==false
    }

    d_->fn_version = reinterpret_cast<FnVersion>(::dlsym(d_->dl_handle, "winx_tts_abi_version"));
    d_->fn_open    = reinterpret_cast<FnOpen>(   ::dlsym(d_->dl_handle, "winx_tts_open"));
    d_->fn_synth   = reinterpret_cast<FnSynth>(  ::dlsym(d_->dl_handle, "winx_tts_synthesize"));
    d_->fn_free    = reinterpret_cast<FnFree>(   ::dlsym(d_->dl_handle, "winx_tts_free_buffer"));
    d_->fn_close   = reinterpret_cast<FnClose>(  ::dlsym(d_->dl_handle, "winx_tts_close"));
    d_->fn_lasterr = reinterpret_cast<FnLastErr>(::dlsym(d_->dl_handle, "winx_tts_last_error"));

    if (!d_->fn_version || !d_->fn_open || !d_->fn_synth || !d_->fn_free ||
        !d_->fn_close || !d_->fn_lasterr) {
        std::fprintf(stderr, "WinxTtsEngine: missing symbols in libwinx_tts.so\n");
        ::dlclose(d_->dl_handle); d_->dl_handle = nullptr;
        return true;
    }

    const uint32_t abi = d_->fn_version();
    if (abi != 1u) {
        std::fprintf(stderr, "WinxTtsEngine: ABI version mismatch (got %u, want 1)\n", abi);
        ::dlclose(d_->dl_handle); d_->dl_handle = nullptr;
        return true;
    }

    // --- Cargar el modelo ---
    const std::string model_dir =
        !cfg_.tts_model_dir.empty() ? cfg_.tts_model_dir : std::string();
    if (model_dir.empty()) {
        std::fprintf(stderr, "WinxTtsEngine: sin tts_model_dir — Piper fallback active\n");
        return true;
    }
    d_->model = d_->fn_open(model_dir.c_str());
    if (!d_->model) {
        std::fprintf(stderr, "WinxTtsEngine: winx_tts_open(%s) failed: %s\n",
                     model_dir.c_str(), d_->fn_lasterr());
        return true;
    }

    // --- PipeWire playback ---
    int argc = 0;
    pw_init(&argc, nullptr); // idempotente

    d_->loop = pw_main_loop_new(nullptr);
    d_->ctx  = pw_context_new(pw_main_loop_get_loop(d_->loop), nullptr, 0);
    d_->core = pw_context_connect(d_->ctx, nullptr, 0);
    if (!d_->core) {
        std::fprintf(stderr, "WinxTtsEngine: pw_context_connect failed: %s\n",
                     std::strerror(errno));
        // El modelo sigue cargado; sin PipeWire no podemos reproducir → no listo.
        return true;
    }

    auto *props = pw_properties_new(
        PW_KEY_MEDIA_TYPE,     "Audio",
        PW_KEY_MEDIA_CATEGORY, "Playback",
        PW_KEY_MEDIA_ROLE,     "Speech",
        nullptr);
    d_->stream = pw_stream_new(d_->core, "winx-speechd-tts", props);
    pw_stream_add_listener(d_->stream, &d_->listener, &kWinxPlaybackEvents, d_);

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

    d_->ready = true;
    std::fprintf(stderr, "WinxTtsEngine: ready (model=%s)\n", model_dir.c_str());
    return true;
}

bool WinxTtsEngine::speak(std::string_view text, float rate, float pitch,
                          int speaker_id) {
    if (!available()) return false;

    float   *samples = nullptr;
    size_t   n       = 0;
    uint32_t srate   = 22050;
    const std::string t(text);

    const int rc = d_->fn_synth(d_->model, t.c_str(),
                                rate, /*noise_scale=*/0.667f, pitch,
                                static_cast<int32_t>(speaker_id), /*seed=*/0,
                                &samples, &n, &srate);
    if (rc != 0 || !samples || n == 0) {
        if (rc != 0)
            std::fprintf(stderr, "WinxTtsEngine: synth failed: %s\n", d_->fn_lasterr());
        if (samples) d_->fn_free(samples, n);
        return false;
    }

    d_->play_rate = static_cast<int>(srate);

    // Política de audio del PC (ADR-0088): respeta volumen/mute del Render por
    // defecto vía Audiosrv. Degrada a ganancia unidad si Audiosrv no responde.
    const RenderPolicy pol = query_render_policy();
    if (pol.muted) {
        d_->fn_free(samples, n);
        return true; // muteado: nada que reproducir (éxito)
    }

    bool ok = true;
    if (d_->loop) {
        // Copia local: el buffer de la lib se libera al salir; PipeWire lee de play_ptr.
        std::vector<float> audio(samples, samples + n);
        apply_render_gain(audio, pol);
        d_->play_ptr = audio.data();
        d_->play_rem = audio.size();
        pw_main_loop_run(d_->loop); // bloquea hasta entregar todas las muestras
    }

    d_->fn_free(samples, n);
    return ok;
}

} // namespace winx
