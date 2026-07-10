// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { AkiBridge, AkiResult } from "@winx/aki";
import { JarWinXShellClient } from "../agent/providers/JarWinXShellClient";
import { createLlmClient } from "../agent/providers/LlmClientFactory";
import { LlmClientError } from "../agent/providers/LlmClient";

// ---------------------------------------------------------------------------
// Mock AkiBridge — only `invoke` is exercised by JarWinXShellClient.
// ---------------------------------------------------------------------------

type Handler = (tool: string, args: Record<string, unknown>) => AkiResult | Promise<AkiResult>;

function makeAki(handler: Handler): {
  aki: AkiBridge;
  calls: Array<{ tool: string; args: Record<string, unknown> }>;
} {
  const calls: Array<{ tool: string; args: Record<string, unknown> }> = [];
  const aki = {
    invoke: async (tool: string, args: Record<string, unknown>): Promise<AkiResult> => {
      calls.push({ tool, args });
      return handler(tool, args);
    },
    stream: async function* () {
      /* unused by this client */
    },
    listTools: async () => [],
    disconnect: () => undefined,
  } as unknown as AkiBridge;
  return { aki, calls };
}

const MESSAGES = [{ role: "user" as const, content: "hola" }];

// ---------------------------------------------------------------------------
// JarWinXShellClient
// ---------------------------------------------------------------------------

describe("JarWinXShellClient", () => {
  test("complete() routes llm.stream through ipc.connect and returns content", async () => {
    const { aki, calls } = makeAki(() => ({ content: "buenas" }));
    const client = new JarWinXShellClient(aki);

    const out = await client.complete({ messages: MESSAGES });

    expect(out).toBe("buenas");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.tool).toBe("ipc.connect");
    expect(calls[0]!.args.socket).toBe("jarwinx");
    expect(calls[0]!.args.method).toBe("llm.stream");
    expect((calls[0]!.args.params as { messages: unknown }).messages).toEqual(MESSAGES);
  });

  test("complete() throws when the tool returns an {error} (ENOSYS / not allowed)", async () => {
    const { aki } = makeAki(() => ({ error: "not_implemented" }));
    const client = new JarWinXShellClient(aki);
    await expect(client.complete({ messages: MESSAGES })).rejects.toBeInstanceOf(LlmClientError);
  });

  test("complete() throws when the AKI invoke rejects", async () => {
    const { aki } = makeAki(() => {
      throw new Error("permiso denegado");
    });
    const client = new JarWinXShellClient(aki);
    await expect(client.complete({ messages: MESSAGES })).rejects.toBeInstanceOf(LlmClientError);
  });

  test("complete() throws on empty content", async () => {
    const { aki } = makeAki(() => ({ content: "" }));
    const client = new JarWinXShellClient(aki);
    await expect(client.complete({ messages: MESSAGES })).rejects.toBeInstanceOf(LlmClientError);
  });

  test("stream() yields the final content as a single chunk", async () => {
    const { aki } = makeAki(() => ({ content: "respuesta" }));
    const client = new JarWinXShellClient(aki);
    const chunks: string[] = [];
    for await (const c of client.stream({ messages: MESSAGES })) chunks.push(c);
    expect(chunks).toEqual(["respuesta"]);
  });

  test("listModes() returns the shell work modes (modes.list, ADR-0075)", async () => {
    const { aki, calls } = makeAki((_tool, args) =>
      (args as { method?: string }).method === "modes.list"
        ? { modes: [{ id: "coder", label: "Programador", description: "Impl." }] }
        : {},
    );
    const client = new JarWinXShellClient(aki);
    const modes = await client.listModes();
    expect(modes.map((m) => m.id)).toContain("coder");
    expect(calls[0]!.args.method).toBe("modes.list");
  });

  test("listModes() degrades to [] when the shell errors", async () => {
    const { aki } = makeAki(() => {
      throw new Error("no shell");
    });
    const client = new JarWinXShellClient(aki);
    expect(await client.listModes()).toEqual([]);
  });

  test("healthCheck() creates and closes an ephemeral session when reachable", async () => {
    const { aki, calls } = makeAki((_tool, args) => {
      if (args.method === "session.create") return { sessionId: "s1" };
      if (args.method === "session.close") return { closed: true };
      return {};
    });
    const client = new JarWinXShellClient(aki);

    const health = await client.healthCheck();
    expect(health.ok).toBe(true);
    const methods = calls.map((c) => c.args.method as string);
    expect(methods).toEqual(["session.create", "session.close"]);
    const closeCall = calls.find((c) => c.args.method === "session.close")!;
    expect((closeCall.args.params as { sessionId: string }).sessionId).toBe("s1");
  });

  test("healthCheck() reports not-ok (no throw) when the shell is unavailable", async () => {
    const { aki } = makeAki(() => ({ error: "not_implemented" }));
    const client = new JarWinXShellClient(aki);
    const health = await client.healthCheck();
    expect(health.ok).toBe(false);
    expect(health.reason).toContain("not_implemented");
  });
});

// ---------------------------------------------------------------------------
// Factory wiring (ADR-0057)
// ---------------------------------------------------------------------------

describe("createLlmClient with AKI bridge", () => {
  const saved: Record<string, string | undefined> = {};
  const keys = ["WINX_DEV_MOCK", "JARWINX_SHELL", "JARWINX_MODELS_URL"];

  beforeEach(() => {
    for (const k of keys) {
      saved[k] = process.env[k];
      delete process.env[k];
    }
  });
  afterEach(() => {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  test("prefers JarWinXShellClient when an AKI bridge is provided", () => {
    const { aki } = makeAki(() => ({}));
    expect(createLlmClient(aki)).toBeInstanceOf(JarWinXShellClient);
  });

  test("JARWINX_SHELL=0 opts out of the shell path", () => {
    const { aki } = makeAki(() => ({}));
    process.env.JARWINX_SHELL = "0";
    expect(createLlmClient(aki)).not.toBeInstanceOf(JarWinXShellClient);
  });

  test("without an AKI bridge, the shell client is never selected", () => {
    expect(createLlmClient()).not.toBeInstanceOf(JarWinXShellClient);
  });

  test("WINX_DEV_MOCK=1 wins over the shell path", () => {
    const { aki } = makeAki(() => ({}));
    process.env.WINX_DEV_MOCK = "1";
    expect(createLlmClient(aki)).not.toBeInstanceOf(JarWinXShellClient);
  });
});
