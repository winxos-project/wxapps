// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { ToolListApp } from "@winxos/applet-kit";
import { type Share, svc } from "./sidecar.ts";
import { summarize } from "./shares.ts";

export function App(): JSX.Element {
  return (
    <ToolListApp<Share>
      title="WinX Shares" icon="folder-tree" available={svc.available()}
      rowKey={(r) => r.id}
      load={() => svc.call("list")}
      columns={[
        { key: "name", label: "Recurso" },
        { key: "path", label: "Ruta" },
        { key: "proto", label: "Protocolo", render: (r) => r.proto.toUpperCase() },
      ]}
      actions={[
        { label: "Eliminar", run: (r) => svc.call("remove", { name: r.name }) },
      ]}
      status={(rows) => summarize(rows)}
      emptyTitle="Sin recursos compartidos" />
  );
}
