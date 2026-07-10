// SPDX-License-Identifier: MIT
// ntreg.* bridge — fake Windows registry backed by ~/.config/winx/registry.json.
// Provides persistent key/value storage that winxos-settings uses for themes,
// font size, accent colour, etc.

import { mkdir, readFile, writeFile } from "fs/promises";
import { dirname, join } from "path";
import { homedir }       from "os";

const REG_PATH = join(homedir(), ".config", "winx", "registry.json");

export async function handle(
  fn:     string,
  params: Record<string, unknown>,
): Promise<unknown> {
  switch (fn) {
    case "getValue":
      return getValue(str(params.hive), str(params.key), str(params.name));
    case "setValue":
      return setValue(
        str(params.hive),
        str(params.key),
        str(params.name),
        params.value as { type: string; value: unknown },
      );
    case "deleteValue":
      return deleteValue(str(params.hive), str(params.key), str(params.name));
    case "enumKeys":
      return enumKeys(str(params.hive), str(params.key));
    case "enumValues":
      return enumValues(str(params.hive), str(params.key));
    default:
      throw new Error(`ntreg.${fn} not implemented`);
  }
}

// ─── storage ─────────────────────────────────────────────────────────────────

type RegStore = Record<string, Record<string, Record<string, unknown>>>;

async function load(): Promise<RegStore> {
  try {
    return JSON.parse(await readFile(REG_PATH, "utf8")) as RegStore;
  } catch {
    return {};
  }
}

async function save(reg: RegStore): Promise<void> {
  await mkdir(dirname(REG_PATH), { recursive: true });
  await writeFile(REG_PATH, JSON.stringify(reg, null, 2), "utf8");
}

// ─── operations ──────────────────────────────────────────────────────────────

async function getValue(
  hive: string,
  key:  string,
  name: string,
): Promise<unknown> {
  const reg = await load();
  return reg[hive]?.[key]?.[name] ?? null;
}

async function setValue(
  hive:  string,
  key:   string,
  name:  string,
  value: { type: string; value: unknown },
): Promise<{}> {
  const reg = await load();
  ((reg[hive] ??= {})[key] ??= {})[name] = value;
  await save(reg);
  return {};
}

async function deleteValue(
  hive: string,
  key:  string,
  name: string,
): Promise<{}> {
  const reg = await load();
  delete reg[hive]?.[key]?.[name];
  await save(reg);
  return {};
}

async function enumKeys(hive: string, key: string): Promise<string[]> {
  const reg = await load();
  const sub = reg[hive]?.[key];
  if (!sub) return [];
  return Object.keys(sub);
}

async function enumValues(
  hive: string,
  key:  string,
): Promise<Array<{ name: string; type: string; value: unknown }>> {
  const reg = await load();
  const sub = reg[hive]?.[key];
  if (!sub) return [];
  return Object.entries(sub).map(([n, v]) => {
    const entry = v as { type: string; value: unknown };
    return { name: n, type: entry?.type ?? "REG_SZ", value: entry?.value ?? entry };
  });
}

function str(v: unknown): string {
  if (v === undefined || v === null) throw new Error("ntreg: required param missing");
  return String(v);
}
