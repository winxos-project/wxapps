// SPDX-License-Identifier: MIT
// pkg.* — host package manager bridge (wraps the `winxos-pkg` CLI).
//
// El Store GUI (.wxapp) llama pkg.listInstalled/info/install/remove. La
// instalación/borrado reales y la verificación de firma las hace el host
// (winxos-pkg). Si el binario no está, degradamos con elegancia (lista vacía)
// en lugar de romper la app.

const PKG_BIN = "/usr/bin/winxos-pkg";

interface PkgInfo {
  id: string;
  name: string;
  version: string;
  tier: 1 | 2 | 3 | 4;
  installed: boolean;
  description?: string;
  icon?: string;
  exec?: string;
}

async function runPkg(args: string[]): Promise<{ code: number; out: string; err: string }> {
  const proc = Bun.spawn([PKG_BIN, ...args], {
    env: process.env as Record<string, string>,
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, err] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  const code = await proc.exited;
  return { code, out, err };
}

function pkgAvailable(): boolean {
  try {
    return Bun.file(PKG_BIN).size > 0;
  } catch {
    return false;
  }
}

async function listInstalled(): Promise<PkgInfo[]> {
  if (!pkgAvailable()) return [];
  const { code, out, err } = await runPkg(["list", "--json"]);
  if (code !== 0) {
    throw new Error(`winxos-pkg list falló (code=${code}): ${err.trim() || out.trim()}`);
  }
  try {
    const arr = JSON.parse(out.trim() || "[]");
    return Array.isArray(arr) ? (arr as PkgInfo[]) : [];
  } catch {
    return [];
  }
}

async function info(id: string): Promise<PkgInfo> {
  const all = await listInstalled();
  const hit = all.find((p) => p.id === id || p.name === id);
  if (hit) return hit;
  // No instalado / desconocido: devolvemos una ficha mínima coherente.
  return { id, name: id, version: "", tier: 2, installed: false };
}

async function install(id: string): Promise<void> {
  if (!pkgAvailable()) throw new Error("winxos-pkg no está disponible en este sistema");
  const { code, out, err } = await runPkg(["install", id]);
  if (code !== 0) {
    throw new Error(`Instalación de '${id}' falló: ${err.trim() || out.trim()}`);
  }
}

async function remove(id: string): Promise<void> {
  if (!pkgAvailable()) throw new Error("winxos-pkg no está disponible en este sistema");
  const { code, out, err } = await runPkg(["remove", id]);
  if (code !== 0) {
    throw new Error(`Desinstalación de '${id}' falló: ${err.trim() || out.trim()}`);
  }
}

export async function handle(fn: string, params: Record<string, unknown>): Promise<unknown> {
  switch (fn) {
    case "listInstalled":
      return listInstalled();
    case "info":
      return info(String(params.id ?? ""));
    case "install":
      return install(String(params.id ?? ""));
    case "remove":
      return remove(String(params.id ?? ""));
    default:
      throw new Error(`Unknown pkg method: pkg.${fn}`);
  }
}
