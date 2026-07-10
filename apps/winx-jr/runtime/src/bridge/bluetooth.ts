// SPDX-License-Identifier: MIT
// bluetooth.* — BlueZ vía bluetoothctl. adapter/setPowered/scan/devices + pair/
// connect/disconnect/remove. Best-effort; degrada si no hay adaptador.

import { run } from "./_exec.ts";

interface BluetoothAdapter {
  powered: boolean;
  discovering: boolean;
  name?: string;
}

interface BluetoothDevice {
  address: string;
  name: string;
  paired: boolean;
  connected: boolean;
  trusted: boolean;
  icon?: string;
}

async function adapter(): Promise<BluetoothAdapter> {
  const r = await run(["bluetoothctl", "show"]);
  if (!r.ok) return { powered: false, discovering: false };
  return {
    powered: /Powered:\s*yes/i.test(r.out),
    discovering: /Discovering:\s*yes/i.test(r.out),
    name: r.out.match(/Name:\s*(.+)/)?.[1]?.trim(),
  };
}

async function setPowered(on: boolean): Promise<Record<string, never>> {
  await run(["bluetoothctl", "power", on ? "on" : "off"]);
  return {};
}

async function scan(on: boolean): Promise<Record<string, never>> {
  // Escaneo acotado para no bloquear (bluetoothctl scan on es interactivo).
  if (on) await run(["bluetoothctl", "--timeout", "6", "scan", "on"]);
  return {};
}

async function devices(): Promise<BluetoothDevice[]> {
  const all = await run(["bluetoothctl", "devices"]);
  if (!all.ok) return [];
  const paired = new Set(parseAddrs((await run(["bluetoothctl", "devices", "Paired"])).out));
  const connected = new Set(parseAddrs((await run(["bluetoothctl", "devices", "Connected"])).out));
  const out: BluetoothDevice[] = [];
  for (const line of all.out.split(/\r?\n/)) {
    const m = line.match(/^Device\s+(\S+)\s+(.+)$/);
    if (!m) continue;
    const address = m[1]!;
    out.push({
      address,
      name: m[2]!.trim(),
      paired: paired.has(address),
      connected: connected.has(address),
      trusted: false,
    });
  }
  return out;
}

function parseAddrs(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((l) => l.match(/^Device\s+(\S+)/)?.[1])
    .filter((a): a is string => !!a);
}

async function deviceCmd(cmd: string, address: string): Promise<Record<string, never>> {
  if (address) await run(["bluetoothctl", cmd, address]);
  return {};
}

export async function handle(fn: string, params: Record<string, unknown>): Promise<unknown> {
  const addr = String(params.address ?? "");
  switch (fn) {
    case "adapter":
      return adapter();
    case "setPowered":
      return setPowered(params.on === true);
    case "scan":
      return scan(params.on !== false);
    case "devices":
      return devices();
    case "pair":
      return deviceCmd("pair", addr);
    case "connect":
      return deviceCmd("connect", addr);
    case "disconnect":
      return deviceCmd("disconnect", addr);
    case "remove":
      return deviceCmd("remove", addr);
    default:
      throw new Error(`bluetooth.${fn} not implemented`);
  }
}
