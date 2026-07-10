// SPDX-License-Identifier: MIT
// services.* — unidades systemd (system y user). list enumera con estado +
// enabled; start/stop/restart/setEnabled actúan (system requiere elevación via
// pkexec; user va directo con --user).

import { run } from "./_exec.ts";

type ServiceState = "running" | "stopped" | "failed" | "unknown";
type ServiceScope = "system" | "user";

interface ServiceUnit {
  name: string;
  description: string;
  state: ServiceState;
  enabled: boolean;
  scope: ServiceScope;
  nt?: boolean;
}

function scopeArgs(scope: ServiceScope): string[] {
  return scope === "user" ? ["--user"] : [];
}

function activeToState(active: string, sub: string): ServiceState {
  if (active === "failed" || sub === "failed") return "failed";
  if (active === "active" && sub === "running") return "running";
  if (active === "inactive" || sub === "dead") return "stopped";
  return "unknown";
}

async function list(scope: ServiceScope): Promise<ServiceUnit[]> {
  const sa = scopeArgs(scope);
  // Estados enabled/disabled por unidad.
  const files = await run(["systemctl", ...sa, "list-unit-files", "--type=service", "--no-legend", "--no-pager", "--plain"]);
  const enabled = new Map<string, boolean>();
  for (const line of files.out.split(/\r?\n/)) {
    const f = line.trim().split(/\s+/);
    if (f.length >= 2 && f[0]!.endsWith(".service")) enabled.set(f[0]!, f[1] === "enabled");
  }
  const units = await run(["systemctl", ...sa, "list-units", "--type=service", "--all", "--no-legend", "--no-pager", "--plain"]);
  const out: ServiceUnit[] = [];
  for (const line of units.out.split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    const m = t.match(/^(\S+\.service)\s+(\S+)\s+(\S+)\s+(\S+)\s+(.*)$/);
    if (!m) continue;
    const name = m[1]!;
    out.push({
      name,
      description: (m[5] ?? "").trim(),
      state: activeToState(m[3]!, m[4]!),
      enabled: enabled.get(name) ?? false,
      scope,
    });
  }
  return out;
}

async function action(verb: string, name: string, scope: ServiceScope): Promise<Record<string, never>> {
  if (!name) return {};
  const sa = scopeArgs(scope);
  // system requiere privilegio → pkexec; user va directo.
  const base = scope === "system" ? ["pkexec", "systemctl"] : ["systemctl", ...sa];
  await run([...base, verb, name]);
  return {};
}

export async function handle(fn: string, params: Record<string, unknown>): Promise<unknown> {
  const scope: ServiceScope = params.scope === "user" ? "user" : "system";
  const name = String(params.name ?? "");
  switch (fn) {
    case "list":
      return list(scope);
    case "start":
      return action("start", name, scope);
    case "stop":
      return action("stop", name, scope);
    case "restart":
      return action("restart", name, scope);
    case "setEnabled":
      return action(params.enabled === true ? "enable" : "disable", name, scope);
    default:
      throw new Error(`services.${fn} not implemented`);
  }
}
