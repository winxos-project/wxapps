// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * ToolExecutor — parses AKI tool calls from model output and dispatches them.
 *
 * JarWinX embeds tool invocations as JSON blocks inside model responses:
 *
 *   ```tool
 *   {"tool": "winx.exec", "params": {"path": "winx-explorer.exe"}}
 *   ```
 *
 * The executor extracts these blocks, calls the AKI kernel interface, and
 * substitutes the result back into the response text.
 */

import type { AkiClient } from "./aki_client.ts";

const TOOL_BLOCK_RE = /```tool\s*\n([\s\S]*?)\n```/g;

export interface ProcessResult {
  finalContent: string;
  toolsInvoked: string[];
}

/** Match a tool name against a whitelist entry.
 *  `fs.*` matches any tool whose name starts with `fs.`
 *  Exact strings match exactly.
 */
function matchesWhitelist(tool: string, patterns: string[]): boolean {
  return patterns.some((p) => {
    if (p.endsWith(".*")) return tool.startsWith(p.slice(0, -1));
    return tool === p;
  });
}

export class ToolExecutor {
  /**
   * @param aki  AKI kernel interface client
   * @param whitelist  If non-null, only tools matching these glob patterns
   *   (e.g. `["fs.*", "proc.list"]`) are allowed; others return an error
   *   result without touching the kernel. Pass null to allow all tools.
   */
  constructor(
    private readonly aki: AkiClient,
    private readonly whitelist: string[] | null = null,
  ) {}

  async processResponse(content: string): Promise<ProcessResult> {
    const toolsInvoked: string[] = [];
    let finalContent = content;

    let match: RegExpExecArray | null;
    // Collect all tool blocks before mutating the string
    const blocks: Array<{ raw: string; json: string }> = [];
    while ((match = TOOL_BLOCK_RE.exec(content)) !== null) {
      blocks.push({ raw: match[0]!, json: match[1]! });
    }

    for (const block of blocks) {
      let callSpec: { tool: string; params?: Record<string, unknown> };
      try {
        callSpec = JSON.parse(block.json) as typeof callSpec;
      } catch {
        // Not valid JSON — leave block as-is
        continue;
      }

      // Whitelist enforcement — deny tools not matching the allowed patterns.
      if (this.whitelist !== null && !matchesWhitelist(callSpec.tool, this.whitelist)) {
        const resultText = `[tool:${callSpec.tool} DENIED: not in --aki-whitelist (${this.whitelist.join(",")})]`;
        finalContent = finalContent.replace(block.raw, resultText);
        continue;
      }

      const result = await this.aki.callTool({
        tool: callSpec.tool,
        params: callSpec.params ?? {},
      });

      toolsInvoked.push(callSpec.tool);

      const resultText = result.success
        ? `[tool:${callSpec.tool} OK: ${JSON.stringify(result.output)}]`
        : `[tool:${callSpec.tool} ERROR: ${result.error ?? "unknown"}]`;

      finalContent = finalContent.replace(block.raw, resultText);
    }

    return { finalContent, toolsInvoked };
  }
}
