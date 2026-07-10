// SPDX-License-Identifier: MIT
// net.* — Wi-Fi vía NetworkManager (nmcli). scan lista redes (dedup por SSID,
// mayor señal), connect/disconnect gestionan la conexión activa.

import { run } from "./_exec.ts";

interface Network {
  ssid: string;
  signal: number; // 0..100
  secure: boolean;
  active: boolean;
  bssid?: string;
}

async function scan(): Promise<Network[]> {
  // -t terse, -e no, campos: ACTIVE,SSID,SIGNAL,SECURITY,BSSID. nmcli escapa ':'
  // dentro del BSSID con '\:'; se procesa con un split que respeta el escape.
  const r = await run(["nmcli", "-t", "-e", "no", "-f", "ACTIVE,SSID,SIGNAL,SECURITY,BSSID", "dev", "wifi", "list"]);
  if (!r.ok) return [];
  const bySsid = new Map<string, Network>();
  for (const line of r.out.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const f = splitNmcli(line);
    const ssid = (f[1] ?? "").trim();
    if (!ssid) continue;
    const net: Network = {
      active: f[0] === "yes",
      ssid,
      signal: Number(f[2]) || 0,
      secure: !!(f[3] ?? "").trim() && (f[3] ?? "").trim() !== "--",
      bssid: (f[4] ?? "").replace(/\\:/g, ":") || undefined,
    };
    const prev = bySsid.get(ssid);
    if (!prev || net.signal > prev.signal || net.active) bySsid.set(ssid, net);
  }
  return [...bySsid.values()].sort((a, b) => Number(b.active) - Number(a.active) || b.signal - a.signal);
}

/** Split por ':' respetando el escape '\:' que usa nmcli en BSSID/SSID. */
function splitNmcli(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === "\\" && line[i + 1] === ":") { cur += "\\:"; i++; }
    else if (c === ":") { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out;
}

async function connect(ssid: string, password?: string): Promise<Record<string, never>> {
  if (!ssid) return {};
  const args = ["nmcli", "dev", "wifi", "connect", ssid];
  if (password) args.push("password", password);
  await run(args);
  return {};
}

async function disconnect(ssid: string): Promise<Record<string, never>> {
  if (ssid) await run(["nmcli", "con", "down", "id", ssid]);
  return {};
}

export async function handle(fn: string, params: Record<string, unknown>): Promise<unknown> {
  switch (fn) {
    case "scan":
      return scan();
    case "connect":
      return connect(String(params.ssid ?? ""), params.password ? String(params.password) : undefined);
    case "disconnect":
      return disconnect(String(params.ssid ?? ""));
    default:
      throw new Error(`net.${fn} not implemented`);
  }
}
