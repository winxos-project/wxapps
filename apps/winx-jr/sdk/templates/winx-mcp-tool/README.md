# winx-mcp-tool template

Template for a WinX MCP (Model Context Protocol) tool published to the AKI.

MCP tools extend the capabilities available to JarWinX Shell and other AI
agents running on WinX OS.

## Scaffolding

```bash
bun create winx-mcp-tool my-tool
```

## Structure

```
my-tool/
├── src/
│   └── tool.ts          — tool handler implementation
├── manifest.toml        — declares tool name, params, permissions
└── package.json
```

## manifest.toml

```toml
[tool]
name        = "myapp.do_something"
description = "Short description shown to the LLM"
tier        = 3              # must be Tier 3 (no Tier 0/1 tools via MCP)

[[tool.params]]
name     = "input"
type     = "string"
required = true
description = "The input text"

[permissions]
aki      = []              # AKI tools this tool is allowed to call
```

## Security

- Tools run in a sandboxed process with capability-based ACLs.
- The kernel (AKI) validates all parameter types before dispatch.
- Tools cannot call AKI tools not listed in `permissions.aki`.
