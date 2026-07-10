// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Tests del orquestador de build autónomo (src/orchestrator.ts, ADR-0092 §8.3).

import { describe, expect, test } from "bun:test";
import {
  BuildOrchestrator, HashChainAudit, NoopCheckpointer,
  type BuildRunner, type Checkpointer, type AuditFs, type BuildTarget,
} from "../src/orchestrator.ts";
import { ComponentRegistry, type ComponentFs } from "../src/components.ts";

function aFs(): AuditFs { const m = new Map<string, string>(); return { readText: (p) => m.get(p) ?? null, appendLine: (p, l) => m.set(p, (m.get(p) ?? "") + l + "\n"), ensureDir: () => {} }; }
function cFs(): ComponentFs { const m = new Map<string, string>(); return { readText: (p) => m.get(p) ?? null, writeText: (p, t) => m.set(p, t), ensureDir: () => {} }; }
const okRunner: BuildRunner = { run: async () => ({ code: 0, stdout: "OK", stderr: "" }) };
const failRunner: BuildRunner = { run: async () => ({ code: 1, stdout: "", stderr: "FAIL" }) };
const t3: BuildTarget = { id: "a", name: "jarwinx-shell", tier: "tier3-tool", cwd: "/x", command: ["bun", "build"], paths: ["apps/jarwinx-shell/src/main.ts"] };

describe("BuildOrchestrator", () => {
  test("BLOQUEA áreas congeladas (§8.3) por path y por tier", async () => {
    const o = new BuildOrchestrator({ runner: okRunner }, { allowAutonomous: true });
    expect((await o.build({ ...t3, id: "k", paths: ["kernel/winx-nt/syscalls.def"] })).status).toBe("blocked-frozen");
    expect((await o.build({ ...t3, id: "f", tier: "frozen" })).status).toBe("blocked-frozen");
    expect(o.queue().length).toBe(2);
  });

  test("dry-run cuando la autonomía está desactivada", async () => {
    const o = new BuildOrchestrator({ runner: okRunner }, { allowAutonomous: false });
    expect((await o.build(t3)).status).toBe("skipped");
  });

  test("Tier 3 permitido → built; fallo → rollback", async () => {
    let snaps = 0, rolls = 0;
    const cp: Checkpointer = { snapshot: async (l) => { snaps++; return "s:" + l; }, rollback: async () => { rolls++; } };
    const okO = new BuildOrchestrator({ runner: okRunner, checkpointer: cp }, { allowAutonomous: true });
    expect((await okO.build(t3)).status).toBe("built");
    expect(snaps).toBe(1);
    const failO = new BuildOrchestrator({ runner: failRunner, checkpointer: cp }, { allowAutonomous: true });
    const r = await failO.build({ ...t3, id: "b" });
    expect(r.status).toBe("rolled-back");
    expect(rolls).toBe(1);
  });

  test("auditoría hash-chain válida", async () => {
    const audit = new HashChainAudit({ fs: aFs(), path: "/a.jsonl" });
    const o = new BuildOrchestrator({ runner: okRunner, checkpointer: new NoopCheckpointer(), audit }, { allowAutonomous: true });
    await o.build(t3);
    await o.build({ ...t3, id: "k", paths: ["kernel/aki/x"] });
    expect(audit.verify()).toBe(true);
    expect(audit.list().length).toBe(2);
  });
});

describe("ComponentRegistry", () => {
  test("registra, persiste y produce BuildTarget", () => {
    const fs = cFs();
    const reg = new ComponentRegistry({ fs, path: "/c.jsonl" });
    reg.register({ name: "winx-notes", tier: "wxapp", cwd: "/apps/winx-notes", command: ["bun", "run", "build"] });
    expect(reg.toTarget("winx-notes")!.command[0]).toBe("bun");
    const reg2 = new ComponentRegistry({ fs, path: "/c.jsonl" });
    expect(reg2.size).toBe(1);
  });
});
