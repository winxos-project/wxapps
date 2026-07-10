// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { ToolListApp } from "@winxos/applet-kit";
import { summarize } from "./backup.ts";
import { type Snapshot, svc } from "./sidecar.ts";

export function App(): JSX.Element {
  return (
    <ToolListApp<Snapshot>
      title="WinX Backup" icon="clock-rotate-left" available={svc.available()}
      rowKey={(r) => r.id}
      load={() => svc.call("list")}
      columns={[
        { key: "name", label: "Snapshot" },
        { key: "date", label: "Fecha" },
      ]}
      actions={[
        { label: "Restaurar", run: (r) => svc.call("restore", { id: r.id }) },
      ]}
      status={(rows) => summarize(rows)}
      emptyTitle="Sin snapshots" />
  );
}
