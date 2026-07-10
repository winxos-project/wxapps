# jarwinx-mesh

**Tier 3 — JarWinX Mesh daemon** (WinX node discovery over LAN)

## What it does

- Advertises this WinX node on the local network using **mDNS / DNS-SD** (`_jarwinx-mesh._tcp.local.`).
- Discovers peer WinX nodes and maintains an in-memory peer table.
- Exposes a **JSON-RPC 2.0** Unix socket at `/run/winx/mesh.sock`.
- Publishes the AKI tool catalog so peer nodes can invoke local tools remotely (Phase 9+).

## API (JSON-RPC 2.0, newline-delimited)

| Method           | Params              | Returns                                         |
|------------------|---------------------|-------------------------------------------------|
| `mesh.list_peers`| —                   | `[{ id, hostname, ip, port, aki_tools }]`       |
| `mesh.local_info`| —                   | `{ id, hostname, ip, port, aki_tools }`         |
| `mesh.ping`      | `{ "id": "<id>" }`  | `{ "ok": bool, "latency_ms": u64 }`             |

## Build

```bash
# Requires: Rust 1.79+, libavahi-compat-libdnssd-dev (or mdns-sd uses socket directly)
cargo build --release
# Output: target/release/jarwinx-mesh
```

## Run

```bash
RUST_LOG=info ./target/release/jarwinx-mesh
# IPC: /run/winx/mesh.sock
```

## Test

```bash
echo '{"jsonrpc":"2.0","id":1,"method":"mesh.local_info"}' | \
  socat - UNIX-CONNECT:/run/winx/mesh.sock
```

## systemd unit (installed by winxos-pkg)

```
/usr/lib/systemd/system/jarwinx-mesh.service
```

## ADR

See `docs/decisions/ADR-0010-jarwinx-mesh-p2p.md` (pending).
