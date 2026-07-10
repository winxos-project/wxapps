// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Unit test for the JSON-RPC field accessors (src/json_mini.h). Pure, no socket
// / daemon / audio — builds standalone:
//   c++ -std=c++20 -I../src -Wall -Wextra -o test_json_mini test_json_mini.cpp

#include "json_mini.h"

#include <cstdio>
#include <string>

using namespace winx;

static int g_fail;
#define CHECK(cond, msg)                                                       \
    do {                                                                       \
        if (cond) std::printf("  ok   %s\n", msg);                             \
        else { std::printf("  FAIL %s\n", msg); ++g_fail; }                    \
    } while (0)

int main() {
    const std::string req =
        R"({"jsonrpc":"2.0","id":42,"method":"speech.tts",)"
        R"("params":{"text":"hola \"mundo\"\n","sample_rate":16000,)"
        R"("nested":{"a":1}}})";

    std::printf("[json_id]\n");
    CHECK(json_id(req) == 42, "id parsed");
    CHECK(json_id(R"({"method":"x"})") == -1, "missing id -> -1");

    std::printf("[json_str]\n");
    CHECK(json_str(req, "method") == "speech.tts", "method string");
    CHECK(json_str(req, "text") == "hola \"mundo\"\n", "value unescaped (quote+newline)");
    CHECK(json_str(req, "absent").empty(), "missing key -> empty");

    std::printf("[json_int]\n");
    CHECK(json_int(req, "sample_rate") == 16000, "int field");
    CHECK(json_int(req, "method") == -1, "non-numeric -> -1");
    CHECK(json_int(req, "absent") == -1, "missing int -> -1");

    std::printf("[json_obj]\n");
    CHECK(json_obj(req, "params").rfind("{\"text\":", 0) == 0, "params object starts correctly");
    CHECK(json_obj(req, "params").find("\"nested\":{\"a\":1}") != std::string::npos,
          "params keeps balanced nested object");
    CHECK(json_obj(req, "absent") == "{}", "missing object -> {}");
    // Balanced-brace scan must not stop at a '}' inside a string value.
    CHECK(json_obj(R"({"p":{"s":"a}b","n":2}})", "p") == R"({"s":"a}b","n":2})",
          "brace inside string value ignored");

    std::printf("[json_esc]\n");
    CHECK(json_esc("a\"b\\c\nd\te") == "a\\\"b\\\\c\\nd\\te", "escapes quote/backslash/newline/tab");
    CHECK(json_esc("plain") == "plain", "plain string unchanged");

    std::printf(g_fail ? "\nFAILED (%d)\n" : "\nPASSED\n", g_fail);
    return g_fail ? 1 : 0;
}
