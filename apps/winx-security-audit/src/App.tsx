// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { StateChip, ToolListApp } from "@winxos/applet-kit";
import { Typography } from "@mui/material";
import { recommendationFor, summarize } from "./audit.ts";
import { type Finding, svc } from "./sidecar.ts";

export function App(): JSX.Element {
  return (
    <ToolListApp<Finding>
      title="WinX Auditoría" icon="shield-check"
      available={svc.available()}
      rowKey={(r) => r.id}
      load={() => svc.call("list")}
      columns={[
        { key: "severity", label: "Severidad", render: (r) => <StateChip on={r.severity === "alta"} onLabel={r.severity} offLabel={r.severity} /> },
        { key: "title", label: "Hallazgo" },
        { key: "advice", label: "ALIA", render: (r) => <Typography variant="body2" color="text.secondary">{recommendationFor(r)}</Typography> },
      ]}
      actions={[
        { label: "Re-auditar", run: () => svc.call("run", {}) },
      ]}
      status={(rows) => summarize(rows)}
      emptyTitle="Sin hallazgos" />
  );
}
