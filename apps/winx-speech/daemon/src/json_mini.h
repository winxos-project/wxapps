// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * json_mini.h — minimal, dependency-free JSON-RPC field accessors.
 *
 * The speech IPC protocol is controlled and line-oriented, so we deliberately
 * avoid a full JSON parser. These helpers pull the few fields the dispatcher
 * needs out of a request line, and escape strings for the response. They are
 * header-inline so they can be unit-tested in isolation (test_json_mini.cpp)
 * as well as used by ipc_socket.cpp.
 *
 * Note: these are *good enough for the trusted local protocol*, not a general
 * JSON parser (e.g. nested-key lookups match the first textual occurrence).
 */
#pragma once

#include <cstdint>
#include <string>
#include <string_view>

namespace winx {

/** Extract the integer "id" field, or -1 if absent/non-numeric. */
inline int64_t json_id(std::string_view s) {
    auto p = s.find("\"id\":");
    if (p == std::string_view::npos) return -1;
    p += 5;
    while (p < s.size() && s[p] == ' ') ++p;
    if (p >= s.size() || s[p] < '0' || s[p] > '9') return -1;
    int64_t v = 0;
    while (p < s.size() && s[p] >= '0' && s[p] <= '9') v = v * 10 + (s[p++] - '0');
    return v;
}

/** Extract a string value for `key`, unescaping \" \\ \n \r \t. Tolera espacios
 *  tras el `:` (JSON válido; p.ej. `"method": "x"`), no solo la forma compacta. */
inline std::string json_str(std::string_view s, std::string_view key) {
    std::string needle = "\"" + std::string(key) + "\"";
    auto p = s.find(needle);
    if (p == std::string_view::npos) return {};
    p += needle.size();
    while (p < s.size() && (s[p] == ' ' || s[p] == '\t')) ++p; // ws antes de ':'
    if (p >= s.size() || s[p] != ':') return {};
    ++p;
    while (p < s.size() && (s[p] == ' ' || s[p] == '\t')) ++p; // ws tras ':'
    if (p >= s.size() || s[p] != '"') return {};
    ++p; // abre comilla del valor
    std::string r;
    while (p < s.size() && s[p] != '"') {
        if (s[p] == '\\' && p + 1 < s.size()) {
            ++p;
            switch (s[p]) {
                case '"': r += '"'; break;  case '\\': r += '\\'; break;
                case 'n': r += '\n'; break; case 'r': r += '\r'; break;
                case 't': r += '\t'; break; default: r += s[p]; break;
            }
        } else { r += s[p]; }
        ++p;
    }
    return r;
}

/** Extract an integer value for `key`, or -1 if absent/non-numeric. */
inline int64_t json_int(std::string_view s, std::string_view key) {
    std::string needle = "\"" + std::string(key) + "\":";
    auto p = s.find(needle);
    if (p == std::string_view::npos) return -1;
    p += needle.size();
    while (p < s.size() && s[p] == ' ') ++p;
    if (p >= s.size() || (s[p] < '0' || s[p] > '9')) return -1;
    int64_t v = 0;
    while (p < s.size() && s[p] >= '0' && s[p] <= '9') v = v * 10 + (s[p++] - '0');
    return v;
}

/** Extract a floating value for `key`, or `dflt` if absent/non-numeric. */
inline double json_f64(std::string_view s, std::string_view key, double dflt) {
    std::string needle = "\"" + std::string(key) + "\":";
    auto p = s.find(needle);
    if (p == std::string_view::npos) return dflt;
    p += needle.size();
    while (p < s.size() && s[p] == ' ') ++p;
    auto start = p;
    if (p < s.size() && (s[p] == '-' || s[p] == '+')) ++p;
    bool any = false;
    while (p < s.size() && ((s[p] >= '0' && s[p] <= '9') || s[p] == '.' ||
                            s[p] == 'e' || s[p] == 'E' || s[p] == '-' || s[p] == '+')) {
        if (s[p] >= '0' && s[p] <= '9') any = true;
        ++p;
    }
    if (!any) return dflt;
    try { return std::stod(std::string(s.substr(start, p - start))); }
    catch (...) { return dflt; }
}

/** Extract a nested object value for `key` (balanced braces), or "{}". */
inline std::string json_obj(std::string_view s, std::string_view key) {
    std::string needle = "\"" + std::string(key) + "\":";
    auto p = s.find(needle);
    if (p == std::string_view::npos) return "{}";
    p += needle.size();
    while (p < s.size() && s[p] == ' ') ++p;
    if (p >= s.size() || s[p] != '{') return "{}";
    int depth = 0; auto start = p;
    while (p < s.size()) {
        if (s[p] == '{') ++depth;
        else if (s[p] == '}') { if (--depth == 0) { ++p; break; } }
        else if (s[p] == '"') { ++p; while (p < s.size() && s[p] != '"') { if (s[p] == '\\') ++p; ++p; } }
        ++p;
    }
    return std::string(s.substr(start, p - start));
}

/** Escape a string for embedding in a JSON response value. */
inline std::string json_esc(std::string_view s) {
    std::string r; r.reserve(s.size() + 4);
    for (char c : s) {
        if (c == '"') r += "\\\""; else if (c == '\\') r += "\\\\";
        else if (c == '\n') r += "\\n"; else if (c == '\r') r += "\\r";
        else if (c == '\t') r += "\\t"; else r += c;
    }
    return r;
}

} // namespace winx
