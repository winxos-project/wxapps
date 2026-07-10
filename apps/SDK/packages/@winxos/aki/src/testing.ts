// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Testing helpers for @winxos/aki. Import from "@winxos/aki/testing".

import type { MCPTools, ToolName, ToolArgs, ToolResult } from "./index";

type MockHandler<T extends ToolName> = (args: ToolArgs<T>) => Promise<ToolResult<T>>;
type MockMap = { [K in ToolName]?: MockHandler<K> };

interface CallRecord {
  tool: string;
  args: unknown;
  at: number;
}

class AKIMockImpl {
  private mocks: MockMap = {};
  private calls: CallRecord[] = [];

  setup(mocks: MockMap): void {
    this.mocks = { ...this.mocks, ...mocks };
  }

  reset(): void {
    this.mocks = {};
    this.calls = [];
  }

  wasCalled(tool: ToolName): boolean {
    return this.calls.some((c) => c.tool === tool);
  }

  callsTo(tool: ToolName): CallRecord[] {
    return this.calls.filter((c) => c.tool === tool);
  }

  /** Internal: invoked by the stubbed useAKI() during tests. */
  _invoke<T extends ToolName>(name: T, args: ToolArgs<T>): Promise<ToolResult<T>> {
    this.calls.push({ tool: name, args, at: Date.now() });
    const handler = this.mocks[name] as MockHandler<T> | undefined;
    if (!handler) {
      throw new Error(`AKIMock: no handler registered for "${name}"`);
    }
    return handler(args);
  }
}

export const AKIMock = new AKIMockImpl();
export type { MCPTools };
