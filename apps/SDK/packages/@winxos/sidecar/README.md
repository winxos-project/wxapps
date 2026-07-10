# @winx/sidecar

Cliente tipado **GUI ↔ sidecar** sobre el bridge AKI. Es la pieza TS del patron
**P1** de la nativizacion (ADR-0078): una app `.wxapp` invoca las tools que su
sidecar Rust publica en `wxapp.toml [[app.tools]]`.

```ts
import { createSidecarClient } from "@winx/sidecar";

interface VpnTools {
  status: { result: { tunnels: { name: string; up: boolean }[] } };
  up:     { params: { tunnel: string }; result: { ok: boolean } };
}
const vpn = createSidecarClient<VpnTools>("vpn", {
  // mocks opcionales para dev/CI sin sidecar:
  status: () => ({ tunnels: [] }),
});

const s = await vpn.call("status");      // -> invoke("vpn.status")
await vpn.call("up", { tunnel: "home" }); // -> invoke("vpn.up", {tunnel})
```

El sidecar Rust se genera desde `templates/winx-sidecar-template/`.
