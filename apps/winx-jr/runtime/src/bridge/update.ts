// SPDX-License-Identifier: MIT
// update.* bridge — envuelve la CLI `winxos-update` (descarga firmada + minisign).
// Captura stdout real (a diferencia de spawn.run, que es fire-and-forget) para que
// Settings → Actualización pueda reflejar el resultado verdadero de la comprobación.

import { run } from "./_exec.ts";

export interface UpdateCheck {
  /** La comprobación se ejecutó correctamente (binario presente y exit 0/aceptado). */
  ok: boolean;
  /** Hay una actualización disponible. */
  available: boolean;
  /** Versión instalada actualmente, si la CLI la reporta. */
  current?: string;
  /** Versión candidata, si hay una disponible. */
  latest?: string;
  /** Mensaje legible (de la CLI o derivado). */
  message?: string;
}

const CHANNELS = new Set(["stable", "beta", "nightly"]);

export async function handle(fn: string, params: Record<string, unknown>): Promise<unknown> {
  switch (fn) {
    case "check":  return check(params);
    case "apply":  return apply(params);
    default:
      throw new Error(`update.${fn} not implemented`);
  }
}

async function check(params: Record<string, unknown>): Promise<UpdateCheck> {
  const channel = typeof params["channel"] === "string" && CHANNELS.has(params["channel"])
    ? params["channel"]
    : "stable";

  const r = await run(["winxos-update", "check", "--channel", channel, "--json"]);
  if (!r.ok && !r.out.trim()) {
    return { ok: false, available: false, message: "No se pudo ejecutar winxos-update." };
  }

  // Parseo tolerante: distintas versiones de la CLI pueden nombrar los campos de
  // forma diferente (available/updateAvailable/status, latest/latestVersion/version).
  try {
    const j = JSON.parse(r.out) as Record<string, unknown>;
    const available =
      j["available"] === true ||
      j["updateAvailable"] === true ||
      j["status"] === "available" ||
      j["status"] === "update-available";
    const latest = str(j["latest"] ?? j["latestVersion"] ?? j["version"]);
    const current = str(j["current"] ?? j["currentVersion"] ?? j["installed"]);
    return {
      ok: true,
      available,
      ...(current ? { current } : {}),
      ...(latest ? { latest } : {}),
      message: str(j["message"]) ?? (available ? "Hay una actualización disponible." : "Tu sistema está actualizado."),
    };
  } catch {
    // Salida no-JSON pero el comando corrió: trátala como "actualizado" salvo señal contraria.
    const available = /available|disponible|update/i.test(r.out);
    return { ok: true, available, message: r.out.trim().slice(0, 200) || undefined };
  }
}

async function apply(params: Record<string, unknown>): Promise<{ ok: boolean; message?: string }> {
  const channel = typeof params["channel"] === "string" && CHANNELS.has(params["channel"])
    ? params["channel"]
    : "stable";
  // La aplicación real requiere privilegios → la CLI eleva con pkexec internamente.
  const r = await run(["pkexec", "winxos-update", "apply", "--channel", channel]);
  return { ok: r.ok, message: r.out.trim().slice(0, 200) || undefined };
}

function str(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}
