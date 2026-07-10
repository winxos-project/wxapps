// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { StateChip, ToolListApp } from "@winxos/applet-kit";
import { summarize } from "./containers.ts";
import { type Container, svc } from "./sidecar.ts";

export function App(): JSX.Element {
  return (
    <ToolListApp<Container>
      title="WinX Containers" icon="cubes" available={svc.available()}
      rowKey={(r) => r.id}
      load={() => svc.call("list")}
      columns={[
        { key: "name", label: "Nombre" },
        { key: "image", label: "Imagen" },
        { key: "state", label: "Estado", render: (r) => <StateChip on={r.state === "running"} onLabel="running" offLabel={r.state} /> },
      ]}
      actions={[
        { label: "Start", show: (r) => r.state !== "running", run: (r) => svc.call("start", { id: r.id }) },
        { label: "Stop", show: (r) => r.state === "running", run: (r) => svc.call("stop", { id: r.id }) },
      ]}
      status={(rows) => summarize(rows)}
      emptyTitle="Sin contenedores" />
  );
}
