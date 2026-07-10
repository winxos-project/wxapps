// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * IpcSocket — Unix domain socket server at /run/winx/speech.sock.
 *
 * Accepts JSON-RPC 2.0 requests (newline-delimited) from clients such as
 * jarwinx-shell (VoiceBridge) and the AKI speech.stt / speech.tts tools.
 *
 * Uses Linux epoll to serve multiple clients concurrently within the single
 * event-loop thread.  Long-running handlers (e.g. speech.wakeword) block the
 * thread; callers should not issue concurrent requests on the same socket.
 *
 * Supported methods (dispatched via SpeechRequestHandler set in main.cpp):
 *   speech.wakeword  { "keyword": "JarWinX" }               → {}
 *   speech.stt       { "duration_ms": 5000 }              → { "text": "...", "confidence": 0.9 }
 *   speech.tts       { "text": "..." }                    → {}
 */

#include "winx_speech.h"

#include <algorithm>
#include <string>
#include <unordered_map>
#include <cstdio>
#include <cstring>
#include <cerrno>
#include <unistd.h>
#include <sys/socket.h>
#include <sys/epoll.h>
#include <sys/un.h>
#include <fcntl.h>

#include "json_mini.h"

namespace winx {

// ---------------------------------------------------------------------------
// IpcSocket implementation
// ---------------------------------------------------------------------------

struct IpcSocket::Impl {
    int epoll_fd  = -1;
    int server_fd = -1;
    struct Client { int fd; std::string rbuf; };
    std::unordered_map<int, Client> clients;
    SpeechRequestHandler handler;
};

IpcSocket::IpcSocket(const SpeechConfig &cfg) : cfg_(cfg) {}

IpcSocket::~IpcSocket() {
    if (d_) {
        for (auto &[fd, _] : d_->clients) ::close(fd);
        if (d_->epoll_fd  >= 0) ::close(d_->epoll_fd);
        if (d_->server_fd >= 0) ::close(d_->server_fd);
        delete d_;
    }
}

bool IpcSocket::init() {
    d_ = new Impl{};

    d_->server_fd = ::socket(AF_UNIX, SOCK_STREAM | SOCK_CLOEXEC | SOCK_NONBLOCK, 0);
    if (d_->server_fd < 0) {
        std::fprintf(stderr, "IpcSocket: socket(): %s\n", std::strerror(errno));
        return false;
    }

    ::unlink(cfg_.socket_path.c_str());

    struct sockaddr_un addr{};
    addr.sun_family = AF_UNIX;
    std::strncpy(addr.sun_path, cfg_.socket_path.c_str(), sizeof(addr.sun_path) - 1);

    if (::bind(d_->server_fd, reinterpret_cast<const struct sockaddr *>(&addr), sizeof(addr)) < 0 ||
        ::listen(d_->server_fd, 8) < 0) {
        std::fprintf(stderr, "IpcSocket: bind/listen(%s): %s\n",
                     cfg_.socket_path.c_str(), std::strerror(errno));
        return false;
    }

    d_->epoll_fd = ::epoll_create1(EPOLL_CLOEXEC);
    if (d_->epoll_fd < 0) {
        std::fprintf(stderr, "IpcSocket: epoll_create1(): %s\n", std::strerror(errno));
        return false;
    }

    struct epoll_event ev{ EPOLLIN, { .fd = d_->server_fd } };
    ::epoll_ctl(d_->epoll_fd, EPOLL_CTL_ADD, d_->server_fd, &ev);

    std::fprintf(stderr, "IpcSocket: listening on %s\n", cfg_.socket_path.c_str());
    return true;
}

void IpcSocket::set_handler(SpeechRequestHandler h) {
    if (d_) d_->handler = std::move(h);
}

void IpcSocket::poll_once(int timeout_ms) {
    if (!d_ || d_->epoll_fd < 0) return;

    constexpr int MAX_EV = 16;
    struct epoll_event events[MAX_EV];
    int n = ::epoll_wait(d_->epoll_fd, events, MAX_EV, timeout_ms);

    for (int i = 0; i < n; ++i) {
        const int fd = events[i].data.fd;

        if (fd == d_->server_fd) {
            // Accept new client
            int cfd = ::accept4(d_->server_fd, nullptr, nullptr,
                                SOCK_NONBLOCK | SOCK_CLOEXEC);
            if (cfd < 0) continue;
            d_->clients.emplace(cfd, Impl::Client{ cfd, {} });
            struct epoll_event cev{ EPOLLIN, { .fd = cfd } };
            ::epoll_ctl(d_->epoll_fd, EPOLL_CTL_ADD, cfd, &cev);
            continue;
        }

        auto it = d_->clients.find(fd);
        if (it == d_->clients.end()) continue;
        auto &cli = it->second;

        char tmp[4096];
        ssize_t nr = ::read(fd, tmp, sizeof(tmp));
        if (nr <= 0) {
            ::epoll_ctl(d_->epoll_fd, EPOLL_CTL_DEL, fd, nullptr);
            ::close(fd);
            d_->clients.erase(it);
            continue;
        }
        cli.rbuf.append(tmp, static_cast<size_t>(nr));

        // Process complete newline-delimited JSON-RPC messages
        size_t nl;
        while ((nl = cli.rbuf.find('\n')) != std::string::npos) {
            const std::string line = cli.rbuf.substr(0, nl);
            cli.rbuf.erase(0, nl + 1);
            if (line.empty()) continue;

            const int64_t id     = json_id(line);
            const std::string method = json_str(line, "method");
            const std::string params = json_obj(line, "params");

            std::string resp_body;
            bool is_error = false;

            if (d_->handler && !method.empty()) {
                try {
                    const std::string result = d_->handler(method, params);
                    resp_body = "{\"jsonrpc\":\"2.0\",\"id\":" + std::to_string(id)
                              + ",\"result\":" + result + "}\n";
                } catch (const std::exception &e) {
                    is_error = true;
                    resp_body = "{\"jsonrpc\":\"2.0\",\"id\":" + std::to_string(id)
                              + ",\"error\":{\"code\":-32000,\"message\":\""
                              + json_esc(e.what()) + "\"}}\n";
                }
            } else {
                is_error = true;
                resp_body = "{\"jsonrpc\":\"2.0\",\"id\":" + std::to_string(id)
                          + ",\"error\":{\"code\":-32601,\"message\":\"method not found\"}}\n";
            }
            (void)is_error;
            ::write(fd, resp_body.data(), resp_body.size());
        }
    }
}

void IpcSocket::shutdown() {
    if (!d_) return;
    for (auto &[fd, _] : d_->clients) ::close(fd);
    d_->clients.clear();
    if (d_->epoll_fd  >= 0) { ::close(d_->epoll_fd);  d_->epoll_fd  = -1; }
    if (d_->server_fd >= 0) {
        ::close(d_->server_fd); d_->server_fd = -1;
        ::unlink(cfg_.socket_path.c_str());
    }
}

} // namespace winx

