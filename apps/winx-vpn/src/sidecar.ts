// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Tipado de la superficie del sidecar `winx-vpnd` (las tools que winx-vpn PUBLICA,
// declaradas en wxapp.toml [[app.tools]]). El cliente usa el bridge AKI; en
// dev/CI sin sidecar degrada a DEV_MOCKS (mismo patron que useFirewall).
import { createSidecarClient, type SidecarToolMap } from "@winxos/sidecar";

export interface VpnPeer {
  publicKey: string;
  endpoint?: string;
  allowedIps: string;
  lastHandshake?: string;
  rxBytes: number;
  txBytes: number;
}
export interface VpnTunnel {
  name: string;
  up: boolean;
  address?: string;
  endpoint?: string;
  lastHandshake?: string;
  rxBytes: number;
  txBytes: number;
  peers: VpnPeer[];
}
export interface VpnStatus { tunnels: VpnTunnel[] }

export interface VpnTools extends SidecarToolMap {
  status: { result: VpnStatus };
  up: { params: { tunnel: string }; result: { ok: boolean; tunnel: string } };
  down: { params: { tunnel: string }; result: { ok: boolean; tunnel: string } };
  import: { params: { path: string }; result: { ok: boolean; name: string } };
}

// Estado de demo para dev/CI (sin sidecar): permite togglear up/down en la UI.
const DEV: VpnTunnel[] = [
  {
    name: "home", up: true, address: "10.7.0.2/32",
    endpoint: "vpn.example.net:51820", lastHandshake: "hace 38 s",
    rxBytes: 4_512_000, txBytes: 1_280_000,
    peers: [{ publicKey: "kP3x…aQ=", endpoint: "vpn.example.net:51820",
      allowedIps: "0.0.0.0/0", lastHandshake: "hace 38 s", rxBytes: 4_512_000, txBytes: 1_280_000 }],
  },
  {
    name: "office", up: false, address: "10.9.0.5/32",
    rxBytes: 0, txBytes: 0, peers: [],
  },
];

export const vpn = createSidecarClient<VpnTools>("vpn", {
  status: () => ({ tunnels: DEV.map((t) => ({ ...t })) }),
  up: ({ tunnel } = { tunnel: "" }) => {
    const t = DEV.find((x) => x.name === tunnel);
    if (t) { t.up = true; t.lastHandshake = "hace 1 s"; }
    return { ok: !!t, tunnel };
  },
  down: ({ tunnel } = { tunnel: "" }) => {
    const t = DEV.find((x) => x.name === tunnel);
    if (t) { t.up = false; t.lastHandshake = undefined; t.rxBytes = 0; t.txBytes = 0; }
    return { ok: !!t, tunnel };
  },
  import: ({ path } = { path: "" }) => {
    const name = (path.split("/").pop() ?? "tunnel").replace(/\.conf$/, "") || "tunnel";
    if (!DEV.some((x) => x.name === name)) {
      DEV.push({ name, up: false, rxBytes: 0, txBytes: 0, peers: [] });
    }
    return { ok: true, name };
  },
});
