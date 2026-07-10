# winx-vpnd — sidecar de winx-vpn (P1)

Sidecar Rust que **envuelve** `wg`/`wg-quick` (no reimplementa el datapath) y
publica las tools AKI de `winx-vpn`:

| Tool | Nivel | Acción |
| --- | --- | --- |
| `vpn.status` | L1 | `wg show` — túneles, peers, rx/tx, handshake |
| `vpn.up` | L2 | `wg-quick up <tunnel>` |
| `vpn.down` | L2 | `wg-quick down <tunnel>` |
| `vpn.import` | L2 | copia un `.conf` a `/etc/wireguard/` (0600) |

Transporte: JSON-RPC 2.0 por línea (stdin/stdout); el broker AKI lo conecta a la
GUI. Requiere `CAP_NET_ADMIN` acotado (K1). Construir: `cargo build --release`.

```sh
echo '{"jsonrpc":"2.0","id":1,"method":"vpn.status"}' | ./target/release/winx-vpnd
```
