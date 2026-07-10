// SPDX-License-Identifier: MIT
// Ejecutor de procesos compartido por los bridges que envuelven CLIs del sistema
// (audio/red/bluetooth/servicios/…). Best-effort: si el binario no existe o falla,
// devuelve { ok:false, out:"" } sin lanzar — la UI degrada con guardas.

export interface ExecResult {
  ok: boolean;
  out: string;
}

export async function run(cmd: string[], stdin?: string): Promise<ExecResult> {
  try {
    const proc = Bun.spawn(cmd, {
      stdin: stdin ? "pipe" : "ignore",
      stdout: "pipe",
      stderr: "ignore",
    });
    if (stdin && proc.stdin) {
      proc.stdin.write(stdin);
      await proc.stdin.end();
    }
    const out = await new Response(proc.stdout).text();
    const code = await proc.exited;
    return { ok: code === 0, out };
  } catch {
    return { ok: false, out: "" };
  }
}

/** Primer binario disponible de una lista (para fallbacks: wpctl→pactl, etc.). */
export async function which(...bins: string[]): Promise<string | null> {
  for (const b of bins) {
    const r = await run(["sh", "-c", `command -v ${b}`]);
    if (r.ok && r.out.trim()) return b;
  }
  return null;
}
