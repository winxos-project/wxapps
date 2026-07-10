# jarwinx-meet

**Tier 3 — JarWinX Meet daemon** (P2P video conferencing for WinX)

## What it does

- Manages virtual meeting rooms for WinX nodes on the LAN.
- Uses the **LiveKit WebRTC** stack (forked as `repos/livekit`) for media.
- Exposes a **JSON-RPC 2.0** Unix socket at `/run/winx/meet.sock`.
- Peers discover each other's rooms via `jarwinx-mesh` tool catalog.

## API (JSON-RPC 2.0)

| Method             | Params                          | Returns                         |
|--------------------|---------------------------------|---------------------------------|
| `meet.create_room` | `{ name }`                      | `{ room_id, token }`            |
| `meet.join_room`   | `{ room_id, display_name }`     | `{ token, url }`                |
| `meet.leave_room`  | `{ room_id, display_name? }`    | `{}`                            |
| `meet.list_rooms`  | —                               | `[{ room_id, name, participants }]` |

## Build

```bash
# Requires: Bun ≥ 1.1 (winx-jr in production)
bun install
bun run build
# Output: build/main.js
```

## Run

```bash
bun run src/main.ts
# IPC: /run/winx/meet.sock
```

## Dependencies

- **Runtime**: WinX-JR (Bun fork) for production.
- **Media**: LiveKit SFU (`repos/livekit`) — embedded in ISO at Tier 3 level.
- **Peer discovery**: `jarwinx-mesh` advertises room catalog under AKI tool `jarwinx.meet.rooms`.

## UAT-03 check

```bash
echo '{"jsonrpc":"2.0","id":1,"method":"meet.create_room","params":{"name":"test"}}' | \
  socat - UNIX-CONNECT:/run/winx/meet.sock
```

## ADR

See `docs/decisions/ADR-0010-jarwinx-mesh-p2p.md` (shared with jarwinx-mesh).
