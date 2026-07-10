// SPDX-License-Identifier: MIT
// perf.* bridge — system performance snapshot from /proc.

// Two consecutive reads of /proc/stat are needed for real CPU%; we cache the
// previous reading so callers see a live delta on every snapshot() call.
let prevCpuTotal = 0;
let prevCpuIdle  = 0;

export async function handle(
  fn: string,
  _params: Record<string, unknown>,
): Promise<unknown> {
  switch (fn) {
    case "snapshot": return snapshot();
    default: throw new Error(`perf.${fn} not implemented`);
  }
}

async function snapshot() {
  const [cpu, mem, disk, net, uptime] = await Promise.all([
    getCpuPercent(),
    getMemory(),
    getDiskIO(),
    getNetIO(),
    getUptime(),
  ]);

  return {
    cpu,
    memory: {
      used:    mem.used,
      total:   mem.total,
      percent: mem.total > 0 ? Math.round((mem.used / mem.total) * 1000) / 10 : 0,
    },
    disk:    { readKBs: disk.readKBs,  writeKBs: disk.writeKBs  },
    network: { rxKBs:   net.rxKBs,     txKBs:    net.txKBs      },
    uptime:  Math.round(uptime),
    // Identidad del sistema (Settings → Sistema): datos REALES, no placeholders.
    kernel:   await readTrim("/proc/sys/kernel/osrelease"),
    hostname: await readTrim("/proc/sys/kernel/hostname"),
    arch:     archLabel(),
  };
}

/** Arquitectura de la máquina en estilo uname -m (x86_64 / aarch64). */
function archLabel(): string {
  switch (process.arch) {
    case "x64":   return "x86_64";
    case "arm64": return "aarch64";
    default:      return process.arch;
  }
}

/** Lee un fichero de /proc y devuelve su contenido recortado ("" si falla). */
async function readTrim(path: string): Promise<string> {
  try { return (await Bun.file(path).text()).trim(); } catch { return ""; }
}

// ─── /proc/stat → CPU% ──────────────────────────────────────────────────────

async function getCpuPercent(): Promise<number> {
  try {
    const raw  = await Bun.file("/proc/stat").text();
    const line = raw.split("\n")[0]; // "cpu  user nice sys idle iowait …"
    const vals = line.split(/\s+/).slice(1).map(Number);
    const total = vals.reduce((a, b) => a + b, 0);
    const idle  = vals[3] ?? 0;

    let pct = 0;
    if (prevCpuTotal > 0) {
      const dTotal = total - prevCpuTotal;
      const dIdle  = idle  - prevCpuIdle;
      pct = dTotal > 0 ? Math.round((1 - dIdle / dTotal) * 1000) / 10 : 0;
    }
    prevCpuTotal = total;
    prevCpuIdle  = idle;
    return Math.max(0, Math.min(100, pct));
  } catch {
    return 0;
  }
}

// ─── /proc/meminfo ──────────────────────────────────────────────────────────

async function getMemory(): Promise<{ used: number; total: number }> {
  try {
    const raw = await Bun.file("/proc/meminfo").text();
    const mem: Record<string, number> = {};
    for (const line of raw.split("\n")) {
      const [key, val] = line.split(":");
      if (key && val) mem[key.trim()] = parseInt(val.trim(), 10) * 1024; // kB→bytes
    }
    const total = mem.MemTotal     ?? 0;
    const free  = mem.MemAvailable ?? mem.MemFree ?? 0;
    return { total, used: total - free };
  } catch {
    return { total: 0, used: 0 };
  }
}

// ─── /proc/diskstats → cumulative I/O (KB) ──────────────────────────────────

async function getDiskIO(): Promise<{ readKBs: number; writeKBs: number }> {
  try {
    const raw = await Bun.file("/proc/diskstats").text();
    let reads = 0, writes = 0;
    for (const line of raw.split("\n")) {
      const p = line.trim().split(/\s+/);
      // Only physical disks (sd*, vd*, nvme*), not partitions
      if (p.length >= 14 && /^(sd[a-z]|vd[a-z]|nvme\d+n\d+)$/.test(p[2])) {
        reads  += parseInt(p[5],  10); // sectors read
        writes += parseInt(p[9],  10); // sectors written
      }
    }
    // sectors are 512 bytes → KB
    return { readKBs: Math.round(reads / 2), writeKBs: Math.round(writes / 2) };
  } catch {
    return { readKBs: 0, writeKBs: 0 };
  }
}

// ─── /proc/net/dev → cumulative traffic (KB) ────────────────────────────────

async function getNetIO(): Promise<{ rxKBs: number; txKBs: number }> {
  try {
    const raw   = await Bun.file("/proc/net/dev").text();
    const lines = raw.split("\n").slice(2); // skip header rows
    let rx = 0, tx = 0;
    for (const line of lines) {
      const p = line.trim().split(/\s+/);
      if (!p[0] || p[0] === "lo:") continue; // skip loopback
      rx += parseInt(p[1],  10);
      tx += parseInt(p[9],  10);
    }
    return { rxKBs: Math.round(rx / 1024), txKBs: Math.round(tx / 1024) };
  } catch {
    return { rxKBs: 0, txKBs: 0 };
  }
}

// ─── /proc/uptime ───────────────────────────────────────────────────────────

async function getUptime(): Promise<number> {
  try {
    const raw = await Bun.file("/proc/uptime").text();
    return parseFloat(raw.split(" ")[0]);
  } catch {
    return 0;
  }
}
