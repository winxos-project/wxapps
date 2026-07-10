// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * bench-ipc.ts — benchmark de latencia del IPC JSON-RPC (ADR-0057 §6.2).
 *
 * Criterio ROADMAP: round-trip loopback por UNIX socket < 1 ms.
 * Mide `shell.ping` (sin LLM): N round-trips secuenciales, reporta
 * mean/p50/p95/p99/max.
 *
 * Ejecutar:  bun tools/bench-ipc.ts   (o node --experimental-strip-types)
 * Exit 0 = p95 < 1 ms · Exit 1 = criterio incumplido.
 */

import * as net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { JarWinXIpcServer } from "../src/ipc_server.ts";

const SOCKET = join(tmpdir(), `jarwinx-bench-${process.pid}.sock`);
const WARMUP = 200;
const ITERATIONS = 2000;

/** LLM mock — shell.ping no lo toca, pero el constructor lo exige. */
const mockLlm = {
  async *chatStream(): AsyncGenerator<{ message: { content: string }; done: boolean }> {
    yield { message: { content: "" }, done: true };
  },
};

function percentile(sorted: number[], p: number): number {
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)] ?? 0;
}

async function main(): Promise<void> {
  const server = new JarWinXIpcServer({ socketPath: SOCKET, llm: mockLlm });
  await server.listen();

  const sock: net.Socket = await new Promise((resolve, reject) => {
    const s = net.createConnection(SOCKET, () => resolve(s));
    s.once("error", reject);
  });
  sock.setNoDelay(true);

  let buf = "";
  const pending = new Map<number, () => void>();
  sock.on("data", (chunk) => {
    buf += chunk.toString("utf8");
    let nl: number;
    while ((nl = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, nl);
      buf = buf.slice(nl + 1);
      const msg = JSON.parse(line) as { id?: number };
      if (typeof msg.id === "number") pending.get(msg.id)?.();
    }
  });

  const roundTrip = (id: number): Promise<void> =>
    new Promise((resolve) => {
      pending.set(id, () => {
        pending.delete(id);
        resolve();
      });
      sock.write(`${JSON.stringify({ jsonrpc: "2.0", id, method: "shell.ping" })}\n`);
    });

  for (let i = 0; i < WARMUP; i++) await roundTrip(i);

  const samples: number[] = [];
  for (let i = 0; i < ITERATIONS; i++) {
    const t0 = process.hrtime.bigint();
    await roundTrip(WARMUP + i);
    samples.push(Number(process.hrtime.bigint() - t0) / 1e6);
  }

  sock.destroy();
  await server.close?.();

  samples.sort((a, b) => a - b);
  const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
  const p50 = percentile(samples, 50);
  const p95 = percentile(samples, 95);
  const p99 = percentile(samples, 99);
  const max = samples[samples.length - 1] ?? 0;

  console.log(`bench-ipc (shell.ping, ${ITERATIONS} iter, UNIX socket loopback)`);
  console.log(`  mean ${mean.toFixed(3)} ms · p50 ${p50.toFixed(3)} ms · p95 ${p95.toFixed(3)} ms · p99 ${p99.toFixed(3)} ms · max ${max.toFixed(3)} ms`);
  const pass = p95 < 1.0;
  console.log(pass ? "RESULT: PASS — p95 < 1 ms (criterio ADR-0057)" : "RESULT: FAIL — p95 >= 1 ms");
  process.exit(pass ? 0 : 1);
}

main().catch((err) => {
  console.error("bench-ipc fatal:", err);
  process.exit(2);
});
