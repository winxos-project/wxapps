// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * audio_policy.cpp — cliente JSON-RPC defensivo a Audiosrv (ADR-0088).
 * Ver audio_policy.h para el contrato y la estrategia de degradación.
 */

#include "audio_policy.h"
#include "json_mini.h"

#include <cstdlib>
#include <cstring>
#include <string>

#include <sys/socket.h>
#include <sys/un.h>
#include <unistd.h>

namespace winx {

RenderPolicy parse_render_policy(std::string_view result_json) {
    RenderPolicy p; // defaults: 1.0, not muted, not from audiosrv
    if (result_json.empty()) return p;
    // volume: usa el default 1.0 si ausente.
    const double v = json_f64(result_json, "volume", 1.0);
    p.volume = static_cast<float>(v);
    // muted: presente como `"muted":true`.
    p.muted = result_json.find("\"muted\":true") != std::string_view::npos
              || result_json.find("\"muted\": true") != std::string_view::npos;
    p.from_audiosrv = true;
    return p;
}

RenderPolicy query_render_policy() {
    RenderPolicy fallback; // degradado: unity gain, no muteado

    const char *sock = std::getenv("WINX_AUDIO_SOCK");
    if (!sock) sock = "/run/winx/audio.sock";

    int fd = ::socket(AF_UNIX, SOCK_STREAM, 0);
    if (fd < 0) return fallback;

    sockaddr_un addr{};
    addr.sun_family = AF_UNIX;
    std::strncpy(addr.sun_path, sock, sizeof(addr.sun_path) - 1);

    if (::connect(fd, reinterpret_cast<sockaddr *>(&addr), sizeof(addr)) != 0) {
        ::close(fd); // Audiosrv ausente/stub -> degradar (comportamiento actual)
        return fallback;
    }

    static const char kReq[] =
        "{\"jsonrpc\":\"2.0\",\"id\":1,"
        "\"method\":\"audio.get_render_volume\",\"params\":{}}\n";
    if (::write(fd, kReq, sizeof(kReq) - 1) < 0) {
        ::close(fd);
        return fallback;
    }

    std::string buf;
    char tmp[512];
    for (;;) {
        ssize_t n = ::read(fd, tmp, sizeof(tmp));
        if (n <= 0) break;
        buf.append(tmp, static_cast<size_t>(n));
        if (buf.find('\n') != std::string::npos || buf.size() > 8192) break;
    }
    ::close(fd);

    const std::string result = json_obj(buf, "result");
    if (result == "{}" && buf.find("\"result\"") == std::string::npos) {
        return fallback; // sin result válido
    }
    return parse_render_policy(result);
}

} // namespace winx
