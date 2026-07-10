// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { ToolListApp } from "@winxos/applet-kit";
import { summarize } from "./cloud.ts";
import { type Remote, svc } from "./sidecar.ts";

export function App(): JSX.Element {
  return (
    <ToolListApp<Remote>
      title="WinX Cloud Sync" icon="cloud-arrow-up" available={svc.available()}
      rowKey={(r) => r.id}
      load={() => svc.call("remotes")}
      columns={[
        { key: "name", label: "Remoto" },
        { key: "type", label: "Tipo" },
      ]}
      actions={[
        { label: "Sincronizar", run: (r) => svc.call("sync", { remote: r.name, path: "~/Sync" }) },
      ]}
      status={(rows) => summarize(rows)}
      emptyTitle="Sin remotos configurados" />
  );
}
