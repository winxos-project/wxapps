// SPDX-License-Identifier: MIT
// autostart.* — entradas de inicio XDG (~/.config/autostart/*.desktop). list
// enumera; setEnabled alterna `Hidden=true` (estándar XDG para desactivar sin
// borrar). El id es el nombre de fichero.

import { readdir, readFile, writeFile } from "fs/promises";
import { join } from "path";
import { homedir } from "os";

const DIR = join(homedir(), ".config", "autostart");

interface AutostartEntry {
  id: string;
  name: string;
  exec: string;
  enabled: boolean;
  source: "xdg" | "ntreg";
}

function field(content: string, key: string): string {
  return content.match(new RegExp(`^${key}=(.*)$`, "m"))?.[1]?.trim() ?? "";
}

async function list(): Promise<AutostartEntry[]> {
  let files: string[];
  try {
    files = (await readdir(DIR)).filter((f) => f.endsWith(".desktop"));
  } catch {
    return [];
  }
  const out: AutostartEntry[] = [];
  for (const f of files) {
    try {
      const content = await readFile(join(DIR, f), "utf8");
      const hidden = field(content, "Hidden").toLowerCase() === "true";
      const gnomeEnabled = field(content, "X-GNOME-Autostart-enabled").toLowerCase();
      out.push({
        id: f,
        name: field(content, "Name") || f.replace(/\.desktop$/, ""),
        exec: field(content, "Exec"),
        enabled: !hidden && gnomeEnabled !== "false",
        source: "xdg",
      });
    } catch {
      /* entrada ilegible: omitir */
    }
  }
  return out;
}

async function setEnabled(id: string, enabled: boolean): Promise<Record<string, never>> {
  if (!id || !id.endsWith(".desktop")) return {};
  const path = join(DIR, id);
  let content: string;
  try {
    content = await readFile(path, "utf8");
  } catch {
    return {};
  }
  // Hidden=true → desactivado. Se fija/actualiza la clave bajo [Desktop Entry].
  const hiddenLine = `Hidden=${enabled ? "false" : "true"}`;
  if (/^Hidden=.*$/m.test(content)) {
    content = content.replace(/^Hidden=.*$/m, hiddenLine);
  } else {
    content = content.replace(/^\[Desktop Entry\]\s*$/m, `[Desktop Entry]\n${hiddenLine}`);
  }
  try {
    await writeFile(path, content, "utf8");
  } catch {
    /* sin permiso: no-op */
  }
  return {};
}

export async function handle(fn: string, params: Record<string, unknown>): Promise<unknown> {
  switch (fn) {
    case "list":
      return list();
    case "setEnabled":
      return setEnabled(String(params.id ?? ""), params.enabled === true);
    default:
      throw new Error(`autostart.${fn} not implemented`);
  }
}
