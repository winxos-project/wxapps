// SPDX-License-Identifier: MIT
// proc.* bridge — process list / info / signal vía /proc.
// La forma DEBE coincidir con `@winx/desktop` ProcessInfo (pid, ppid, name, user,
// cpuPct, memMb, state, command) — antes devolvía {cpu, ram} y el grid de
// winx-taskmgr quedaba vacío.

import { readdir } from "fs/promises";

export async function handle(
  fn: string,
  params: Record<string, unknown>,
): Promise<unknown> {
  switch (fn) {
    case "list":   return list();
    case "info":   return info(Number(params.pid));
    case "signal": return signal(Number(params.pid), String(params.signal ?? "TERM"));
    default:       throw new Error(`proc.${fn} not implemented`);
  }
}

export interface ProcessInfo {
  pid:    number;
  ppid:   number;
  name:   string;
  user:   string;
  cpuPct: number;
  memMb:  number;
  state:  string;
  command?: string;
}

// CPU% = delta(utime+stime) / delta(uptime) entre dos lecturas. Cacheamos la
// lectura previa para dar un % real (no 0) en llamadas sucesivas (~cada refresh).
let prevTotal = new Map<number, number>();
let prevUptime = 0;
const CLK_TCK = 100; // USER_HZ típico en Linux x86_64

async function readUptime(): Promise<number> {
  try {
    const raw = await Bun.file("/proc/uptime").text();
    return parseFloat(raw.split(" ")[0]) || 0;
  } catch { return 0; }
}

async function list(): Promise<ProcessInfo[]> {
  const uidMap = await buildUidMap();
  let entries: string[];
  try { entries = await readdir("/proc"); } catch { return []; }

  const uptime = await readUptime();
  const dUptime = prevUptime > 0 ? uptime - prevUptime : 0;
  const nextTotal = new Map<number, number>();
  const result: ProcessInfo[] = [];

  await Promise.all(
    entries.filter((e) => /^\d+$/.test(e)).map(async (e) => {
      const pid = parseInt(e, 10);
      try {
        const status = parseStatus(await Bun.file(`/proc/${pid}/status`).text());
        const name  = status.Name ?? "?";
        const ppid  = parseInt((status.PPid ?? "0").split(/\s+/)[0], 10) || 0;
        const uid   = parseInt((status.Uid ?? "0").split(/\s+/)[0], 10);
        const user  = uidMap.get(uid) ?? String(uid);
        const vmRss = parseInt((status.VmRSS ?? "0").split(/\s+/)[0], 10); // kB
        const state = (status.State ?? "?").split(/\s+/)[0];

        // CPU desde /proc/<pid>/stat (campos 14 utime, 15 stime, en ticks).
        let cpuPct = 0;
        try {
          const stat = await Bun.file(`/proc/${pid}/stat`).text();
          const close = stat.lastIndexOf(")");
          const f = stat.slice(close + 2).split(/\s+/); // tras "(comm)"
          const total = (parseInt(f[11], 10) || 0) + (parseInt(f[12], 10) || 0); // utime+stime
          nextTotal.set(pid, total);
          const prev = prevTotal.get(pid);
          if (prev !== undefined && dUptime > 0) {
            cpuPct = Math.max(0, Math.round(((total - prev) / CLK_TCK / dUptime) * 1000) / 10);
          }
        } catch { /* sin stat */ }

        let command: string | undefined;
        try {
          const cmd = await Bun.file(`/proc/${pid}/cmdline`).text();
          command = cmd.replace(/\0/g, " ").trim() || undefined;
        } catch { /* sin cmdline */ }

        result.push({
          pid, ppid, name, user,
          cpuPct,
          memMb: Math.round(vmRss / 1024 * 10) / 10,
          state,
          command,
        });
      } catch { /* el proceso pudo salir entre readdir y la lectura */ }
    }),
  );

  prevTotal = nextTotal;
  prevUptime = uptime;
  return result.sort((a, b) => a.pid - b.pid);
}

async function info(pid: number): Promise<ProcessInfo | null> {
  const all = await list();
  return all.find((p) => p.pid === pid) ?? null;
}

async function signal(pid: number, sig: string): Promise<Record<string, never>> {
  const sigNum =
    sig === "KILL" ? 9 :
    sig === "TERM" ? 15 :
    sig === "HUP"  ? 1 :
    sig === "INT"  ? 2 :
    sig === "USR1" ? 10 :
    sig === "USR2" ? 12 : 15;
  try {
    process.kill(pid, sigNum);
  } catch (e) {
    throw new Error(`proc.signal(${pid}, ${sig}): ${e}`);
  }
  return {};
}

// ─── helpers ────────────────────────────────────────────────────────────────

function parseStatus(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split("\n")) {
    const colon = line.indexOf(":\t");
    if (colon !== -1) out[line.slice(0, colon).trim()] = line.slice(colon + 2).trim();
  }
  return out;
}

async function buildUidMap(): Promise<Map<number, string>> {
  const map = new Map<number, string>();
  try {
    const raw = await Bun.file("/etc/passwd").text();
    for (const line of raw.split("\n")) {
      const parts = line.split(":");
      if (parts.length >= 3) map.set(parseInt(parts[2], 10), parts[0]);
    }
  } catch { /* /etc/passwd no legible */ }
  return map;
}
