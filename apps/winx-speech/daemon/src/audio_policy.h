// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * audio_policy.h — hook de política de audio del PC (ADR-0088).
 *
 * La reproducción TTS del PC (PiperEngine / WinxTtsEngine) debe respetar la
 * política de `winx-audio` (volumen/mute del endpoint Render por defecto), que
 * expone **Audiosrv** por IPC JSON-RPC sobre `/run/winx/audio.sock`.
 *
 * Audiosrv aún es un *stub* ("PipeWire bridge not yet wired"): mientras no
 * responda, `query_render_policy()` degrada a `{volume:1.0, muted:false}` —
 * reproducción a ganancia unidad, idéntica al comportamiento actual (Piper
 * siempre hizo PipeWire directo). Cuando Audiosrv implemente el método, la
 * salida de PC pasa a respetar el volumen/mute maestro **sin tocar este código**.
 *
 * Contrato (provisional, alineado con winx-audio::Mixer / effective_volume):
 *   → {"jsonrpc":"2.0","id":1,"method":"audio.get_render_volume","params":{}}
 *   ← {"jsonrpc":"2.0","id":1,"result":{"volume":<0..1>,"muted":<bool>}}
 */
#pragma once

#include <cstdint>
#include <string_view>
#include <vector>

namespace winx {

/// Política efectiva del endpoint Render por defecto.
struct RenderPolicy {
    float volume = 1.0f;      // [0,1]
    bool  muted = false;
    bool  from_audiosrv = false; // true si vino de Audiosrv; false = degradado
};

/// Consulta a Audiosrv (`/run/winx/audio.sock`, env `WINX_AUDIO_SOCK`).
/// Nunca falla: ante cualquier error devuelve `{1.0, false, false}`.
[[nodiscard]] RenderPolicy query_render_policy();

/// Parsea el `result` de `audio.get_render_volume` (separado para testear sin
/// socket). Devuelve la política; `from_audiosrv=true` si el JSON era válido.
[[nodiscard]] RenderPolicy parse_render_policy(std::string_view result_json);

/// Ganancia efectiva [0,1] de la política (0 si muteado).
[[nodiscard]] inline float effective_gain(const RenderPolicy &p) {
    if (p.muted) return 0.0f;
    return p.volume < 0.0f ? 0.0f : (p.volume > 1.0f ? 1.0f : p.volume);
}

/// Aplica la ganancia in-place al buffer mono f32. `gain==1.0` es no-op.
inline void apply_render_gain(std::vector<float> &samples, const RenderPolicy &p) {
    const float g = effective_gain(p);
    if (g == 1.0f) return;
    for (float &s : samples) s *= g;
}

} // namespace winx
