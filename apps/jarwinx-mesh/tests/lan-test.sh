#!/usr/bin/env bash
# SPDX-License-Identifier: MIT
# Copyright (c) 2026 WinX OS Project Contributors
#
# lan-test.sh — Test LAN de jarwinx-mesh (ROADMAP §6.5, ADR-0041):
# 2 instancias → mDNS discovery + handshake X25519+ML-KEM-768 end-to-end.
#
# Modos:
#   --local      2 instancias en ESTE host (puertos/sockets distintos vía
#                MESH_PORT/MESH_IPC_SOCK). Valida discovery+handshake reales
#                sobre la pila de red local. Default.
#   --remote IP  Esta máquina actúa de nodo A contra un nodo B ya corriendo
#                en IP (LAN real, 2 máquinas WinX/WSL).
#
# Requisitos: cargo (build previo OK), jq, avahi/mdns operativo en la red.
# Exit: 0 PASS · 1 FAIL · 124 TIMEOUT
#
# Uso:
#   bash tests/lan-test.sh --local
#   bash tests/lan-test.sh --remote 192.168.1.42

set -euo pipefail

MODE="local"
REMOTE_IP=""
TIMEOUT="${MESH_TEST_TIMEOUT:-60}"

case "${1:-}" in
    --local)  MODE="local" ;;
    --remote) MODE="remote"; REMOTE_IP="${2:?uso: --remote <ip>}" ;;
    "") ;;
    *) echo "uso: $0 [--local | --remote <ip>]" >&2; exit 2 ;;
esac

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN="$HERE/target/debug/jarwinx-mesh"
CLI="$HERE/target/debug/jarwinx-mesh-cli"
RUN="$(mktemp -d /tmp/mesh-lan-XXXX)"
PIDS=()

cleanup() {
    for pid in "${PIDS[@]:-}"; do kill "$pid" 2>/dev/null || true; done
    rm -rf "$RUN"
}
trap cleanup EXIT

[[ -x "$BIN" ]] || { echo "build primero: cargo build (en apps/jarwinx-mesh)"; exit 2; }

ipc_call() {
    # $1 socket, $2 method
    printf '{"jsonrpc":"2.0","id":1,"method":"%s"}\n' "$2" | \
        timeout 5 socat - "UNIX-CONNECT:$1" 2>/dev/null | head -1
}

wait_peers() {
    # $1 socket; espera hasta TIMEOUT a que peers.list devuelva >=1 peer
    local deadline=$(( $(date +%s) + TIMEOUT ))
    while (( $(date +%s) < deadline )); do
        local out
        out="$(ipc_call "$1" "mesh.list_peers" || true)"
        if [[ -n "$out" ]] && echo "$out" | grep -q '"id"'; then
            local n
            n=$(echo "$out" | grep -o '"id"' | wc -l)
            if (( n >= 1 )); then echo "$out"; return 0; fi
        fi
        sleep 2
    done
    return 124
}

echo "==> jarwinx-mesh LAN test ($MODE)"

if [[ "$MODE" == "local" ]]; then
    echo "--- nodo A: puerto 7430, sock $RUN/a.sock"
    MESH_PORT=7430 MESH_IPC_SOCK="$RUN/a.sock" RUST_LOG=info \
        "$BIN" > "$RUN/a.log" 2>&1 & PIDS+=($!)
    echo "--- nodo B: puerto 7431, sock $RUN/b.sock"
    MESH_PORT=7431 MESH_IPC_SOCK="$RUN/b.sock" RUST_LOG=info \
        "$BIN" > "$RUN/b.log" 2>&1 & PIDS+=($!)

    echo "--- esperando mDNS discovery mutuo (timeout ${TIMEOUT}s)..."
    A_PEERS="$(wait_peers "$RUN/a.sock")" || { echo "TIMEOUT: A no descubrió a B"; tail -5 "$RUN/a.log"; exit 124; }
    B_PEERS="$(wait_peers "$RUN/b.sock")" || { echo "TIMEOUT: B no descubrió a A"; tail -5 "$RUN/b.log"; exit 124; }
    echo "    A ve: $A_PEERS"
    echo "    B ve: $B_PEERS"

    echo "--- handshake A→B (peer.connect)..."
    PEER_ID="$(echo "$A_PEERS" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)"
    [[ -n "$PEER_ID" ]] || { echo "FAIL: sin peer id"; exit 1; }
    OUT="$(printf '{"jsonrpc":"2.0","id":2,"method":"mesh.connect","params":{"id":"%s"}}\n' "$PEER_ID" | \
        timeout 15 socat - "UNIX-CONNECT:$RUN/a.sock" | head -1)"
    echo "    connect → $OUT"
    if echo "$OUT" | grep -q '"error"'; then
        echo "RESULT: FAIL — handshake rechazado"; grep -i hand "$RUN"/{a,b}.log | tail -4; exit 1
    fi
    if ! grep -qi "handshake" "$RUN/b.log"; then
        echo "RESULT: FAIL — el nodo B no registró el handshake entrante"; exit 1
    fi
    echo "RESULT: PASS — discovery mDNS + handshake PQC end-to-end (host local, 2 instancias)"
    echo "NOTA: para el criterio §6.5 completo, repetir con --remote en 2 máquinas físicas."
else
    echo "--- nodo local contra $REMOTE_IP:7430 (B debe estar corriendo allí)"
    MESH_PORT=7430 MESH_IPC_SOCK="$RUN/a.sock" RUST_LOG=info \
        "$BIN" > "$RUN/a.log" 2>&1 & PIDS+=($!)
    A_PEERS="$(wait_peers "$RUN/a.sock")" || { echo "TIMEOUT: sin discovery de $REMOTE_IP"; exit 124; }
    echo "    peers: $A_PEERS"
    PEER_ID="$(echo "$A_PEERS" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)"
    OUT="$(printf '{"jsonrpc":"2.0","id":2,"method":"mesh.connect","params":{"id":"%s"}}\n' "$PEER_ID" | \
        timeout 15 socat - "UNIX-CONNECT:$RUN/a.sock" | head -1)"
    echo "    connect → $OUT"
    echo "$OUT" | grep -q '"error"' && { echo "RESULT: FAIL"; exit 1; }
    echo "RESULT: PASS — LAN real contra $REMOTE_IP"
fi
