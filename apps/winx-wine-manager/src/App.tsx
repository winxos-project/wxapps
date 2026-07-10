// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { ToolListApp } from "@winxos/applet-kit";
import { svc } from "./sidecar.ts";

export function App(): JSX.Element {
  return (
    <ToolListApp
      title="WinX Wine" icon="wine-glass"
      available={svc.available()}
      rowKey={(r: any) => String(r.id ?? r.name)}
      load={async () => (await svc.call("list" as any)) as any[]}
      columns={[ { key: "name", label: "Prefijo" }, { key: "arch", label: "Arch" }, { key: "apps", label: "Apps" } ]}
      actions={[ { label: "Abrir", run: (r: any) => svc.call("run" as any, { prefix: r.id, exe: "explorer" }) } ]}
      status={() => ""}
      emptyTitle="Sin elementos" />
  );
}
