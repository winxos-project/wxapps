// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, test } from "bun:test";
import type { AkiClient, McpToolCall, McpToolResult } from "../src/aki_client.ts";
import { ToolExecutor } from "../src/tool_executor.ts";

/**
 * A minimal AkiClient stand-in that records the calls it receives and replies
 * from a scripted table keyed by tool name. Only `callTool` is exercised by
 * ToolExecutor, so the rest of the surface is intentionally absent.
 */
class FakeAki {
  public readonly calls: McpToolCall[] = [];
  constructor(private readonly replies: Record<string, McpToolResult>) {}

  async callTool(call: McpToolCall): Promise<McpToolResult> {
    this.calls.push(call);
    const reply = this.replies[call.tool];
    if (reply) return reply;
    return { tool: call.tool, success: false, output: null, error: "no such tool" };
  }
}

function makeExecutor(replies: Record<string, McpToolResult>): {
  executor: ToolExecutor;
  aki: FakeAki;
} {
  const aki = new FakeAki(replies);
  // FakeAki implements the only method ToolExecutor uses.
  const executor = new ToolExecutor(aki as unknown as AkiClient);
  return { executor, aki };
}

const fence = (json: string) => "```tool\n" + json + "\n```";

describe("ToolExecutor.processResponse", () => {
  test("passes through text with no tool blocks", async () => {
    const { executor, aki } = makeExecutor({});
    const out = await executor.processResponse("just a normal answer");
    expect(out.finalContent).toBe("just a normal answer");
    expect(out.toolsInvoked).toEqual([]);
    expect(aki.calls).toEqual([]);
  });

  test("executes a single tool block and substitutes the result", async () => {
    const { executor, aki } = makeExecutor({
      "fs.list_dir": { tool: "fs.list_dir", success: true, output: ["a.txt", "b.txt"] },
    });
    const content = `Here you go:\n${fence('{"tool": "fs.list_dir", "params": {"path": "/"}}')}\nDone.`;
    const out = await executor.processResponse(content);

    expect(aki.calls).toHaveLength(1);
    expect(aki.calls[0]).toEqual({ tool: "fs.list_dir", params: { path: "/" } });
    expect(out.toolsInvoked).toEqual(["fs.list_dir"]);
    expect(out.finalContent).toContain("[tool:fs.list_dir OK:");
    expect(out.finalContent).toContain('["a.txt","b.txt"]');
    expect(out.finalContent).not.toContain("```tool");
  });

  test("defaults params to empty object when omitted", async () => {
    const { executor, aki } = makeExecutor({
      "ai.ping": { tool: "ai.ping", success: true, output: "pong" },
    });
    await executor.processResponse(fence('{"tool": "ai.ping"}'));
    expect(aki.calls[0]).toEqual({ tool: "ai.ping", params: {} });
  });

  test("renders an error result when the tool fails", async () => {
    const { executor } = makeExecutor({
      "process.spawn": {
        tool: "process.spawn",
        success: false,
        output: null,
        error: "ENOENT",
      },
    });
    const out = await executor.processResponse(fence('{"tool": "process.spawn", "params": {}}'));
    expect(out.finalContent).toContain("[tool:process.spawn ERROR: ENOENT]");
  });

  test("leaves malformed JSON blocks untouched and does not call AKI", async () => {
    const { executor, aki } = makeExecutor({});
    const content = fence("{not valid json}");
    const out = await executor.processResponse(content);
    expect(aki.calls).toEqual([]);
    expect(out.toolsInvoked).toEqual([]);
    expect(out.finalContent).toBe(content);
  });

  test("processes multiple tool blocks in order", async () => {
    const { executor, aki } = makeExecutor({
      "fs.read_file": { tool: "fs.read_file", success: true, output: "hi" },
      "notifications.send": { tool: "notifications.send", success: true, output: null },
    });
    const content = [
      fence('{"tool": "fs.read_file", "params": {"path": "/x"}}'),
      "and then",
      fence('{"tool": "notifications.send", "params": {"body": "hi"}}'),
    ].join("\n");
    const out = await executor.processResponse(content);
    expect(out.toolsInvoked).toEqual(["fs.read_file", "notifications.send"]);
    expect(aki.calls.map((c) => c.tool)).toEqual(["fs.read_file", "notifications.send"]);
    expect(out.finalContent).not.toContain("```tool");
  });
});
