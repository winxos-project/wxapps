// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Integration test: JSON-RPC IPC socket smoke test with WINX_MOCK_AUDIO=1.
//
// Starts winx-speechd in a child process with mock audio enabled, connects
// to the IPC socket, exercises all three JSON-RPC methods, then checks the
// response format. No PipeWire / whisper / piper required.
//
// Build: clang++ -std=c++20 tests/test_ipc_socket.cpp -o build/test_ipc_socket
// Run:   WINX_SPEECH_DAEMON=./build/winx-speechd ./build/test_ipc_socket

#include <cassert>
#include <cerrno>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <chrono>
#include <thread>

#include <unistd.h>
#include <signal.h>
#include <sys/socket.h>
#include <sys/un.h>
#include <sys/wait.h>

#define CHECK(cond)                                                         \
    do {                                                                    \
        if (!(cond)) {                                                      \
            std::fprintf(stderr, "FAIL line %d: %s\n", __LINE__, #cond);   \
            std::exit(1);                                                   \
        }                                                                   \
    } while (0)

static constexpr const char *kTestSock = "/tmp/winx-speechd-test.sock";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

static bool send_all(int fd, const char *buf, std::size_t len) {
    while (len > 0) {
        ssize_t n = ::write(fd, buf, len);
        if (n <= 0) return false;
        buf += n; len -= static_cast<std::size_t>(n);
    }
    return true;
}

static std::string recv_line(int fd) {
    std::string result;
    char c = 0;
    while (::read(fd, &c, 1) == 1 && c != '\n') result += c;
    return result;
}

static pid_t start_daemon(const char *daemon_path) {
    ::unlink(kTestSock);
    pid_t pid = ::fork();
    CHECK(pid >= 0);
    if (pid == 0) {
        // Child: start daemon with mock audio
        ::setenv("WINX_MOCK_AUDIO", "1", 1);
        ::setenv("SPEECH_SOCKET", kTestSock, 1);
        ::execl(daemon_path, daemon_path, nullptr);
        ::perror("execl");
        ::_exit(1);
    }
    return pid;
}

static int connect_with_retry(const char *sock_path, int retries = 20) {
    int fd = ::socket(AF_UNIX, SOCK_STREAM, 0);
    CHECK(fd >= 0);
    struct sockaddr_un addr{};
    addr.sun_family = AF_UNIX;
    std::strncpy(addr.sun_path, sock_path, sizeof(addr.sun_path) - 1);
    for (int i = 0; i < retries; ++i) {
        if (::connect(fd, reinterpret_cast<struct sockaddr *>(&addr), sizeof(addr)) == 0)
            return fd;
        std::this_thread::sleep_for(std::chrono::milliseconds(100));
    }
    std::fprintf(stderr, "connect_with_retry: failed after %d retries\n", retries);
    return -1;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

int main() {
    const char *daemon_path = std::getenv("WINX_SPEECH_DAEMON");
    if (!daemon_path) daemon_path = "build/winx-speechd";

    if (::access(daemon_path, X_OK) != 0) {
        std::fprintf(stderr,
            "SKIP: winx-speechd binary not found or not executable: %s\n"
            "      Build with: make -C apps/winx-speech && export WINX_SPEECH_DAEMON=...\n",
            daemon_path);
        return 77; // SKIP
    }

    std::fprintf(stderr, "==> test_ipc_socket (WINX_MOCK_AUDIO=1)\n");
    std::fprintf(stderr, "    daemon: %s\n", daemon_path);

    pid_t daemon_pid = start_daemon(daemon_path);

    int cfd = connect_with_retry(kTestSock);
    if (cfd < 0) {
        ::kill(daemon_pid, SIGTERM);
        ::waitpid(daemon_pid, nullptr, 0);
        std::fprintf(stderr, "FAIL: could not connect to %s\n", kTestSock);
        return 1;
    }

    auto send_rpc = [&](int id, const char *method, const char *params) {
        std::string req = "{\"jsonrpc\":\"2.0\",\"id\":";
        req += std::to_string(id);
        req += ",\"method\":\"" + std::string(method) + "\",\"params\":";
        req += params;
        req += "}\n";
        CHECK(send_all(cfd, req.data(), req.size()));
    };

    // T1: speech.stt (mock returns empty text)
    send_rpc(1, "speech.stt", "{\"duration_ms\":500}");
    std::string r1 = recv_line(cfd);
    CHECK(r1.find("\"result\"") != std::string::npos);
    CHECK(r1.find("\"text\"")   != std::string::npos);
    CHECK(r1.find("\"id\":1")   != std::string::npos);
    std::fprintf(stderr, "  PASS: T1 — speech.stt mock → %s\n", r1.c_str());

    // T2: speech.tts (mock returns empty object)
    send_rpc(2, "speech.tts", "{\"text\":\"hello\"}");
    std::string r2 = recv_line(cfd);
    CHECK(r2.find("\"result\":{}") != std::string::npos);
    CHECK(r2.find("\"id\":2")      != std::string::npos);
    std::fprintf(stderr, "  PASS: T2 — speech.tts mock → %s\n", r2.c_str());

    // T3: unknown method → JSON-RPC error
    send_rpc(3, "speech.unknown", "{}");
    std::string r3 = recv_line(cfd);
    CHECK(r3.find("\"error\"") != std::string::npos);
    CHECK(r3.find("\"id\":3")  != std::string::npos);
    std::fprintf(stderr, "  PASS: T3 — unknown method → JSON-RPC error\n");

    ::close(cfd);
    ::kill(daemon_pid, SIGTERM);
    int wstatus = 0;
    ::waitpid(daemon_pid, &wstatus, 0);
    ::unlink(kTestSock);

    std::fprintf(stderr, "\nAll IPC socket tests PASSED.\n");
    return 0;
}
