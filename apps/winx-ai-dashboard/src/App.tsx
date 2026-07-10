// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { StateChip, ToolListApp } from "@winxos/applet-kit";
import { summarize } from "./ai.ts";
import { type Model, svc } from "./sidecar.ts";

export function App(): JSX.Element {
  return (
    <ToolListApp<Model>
      title="WinX IA" icon="microchip"
      available={svc.available()}
      rowKey={(r) => r.id}
      load={() => svc.call("list")}
      columns={[
        { key: "name", label: "Modelo" },
        { key: "params", label: "Params", render: (r) => r.params ?? "—" },
        { key: "size", label: "Tamaño" },
        { key: "license", label: "Licencia", render: (r) => r.license ?? "—" },
        { key: "state", label: "Estado", render: (r) => <StateChip on={r.loaded} onLabel="en disco" offLabel="descargable" /> },
      ]}
      actions={[
        { label: "Descargar", show: (r) => !!r.downloadable, run: (r) => svc.call("pull", { id: r.id }) },
      ]}
      status={(rows, available) => summarize(rows, available)}
      emptyTitle="Sin modelos" />
  );
}
