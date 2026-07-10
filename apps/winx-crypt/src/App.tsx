// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { StateChip, ToolListApp } from "@winxos/applet-kit";
import { summarize } from "./crypt.ts";
import { type CryptVol, svc } from "./sidecar.ts";

export function App(): JSX.Element {
  const unlock = async (v: CryptVol) => {
    const passphrase = typeof window !== "undefined"
      ? window.prompt(`Frase de paso para ${v.name} (${v.device})`, "")
      : "";
    if (passphrase === null) return;
    await svc.call("open", { device: v.device, name: v.name, passphrase });
  };
  return (
    <ToolListApp<CryptVol>
      title="WinX Crypt" icon="lock" available={svc.available()}
      rowKey={(r) => r.id}
      load={() => svc.call("list")}
      columns={[
        { key: "name", label: "Volumen" },
        { key: "device", label: "Dispositivo" },
        { key: "state", label: "Estado", render: (r) => <StateChip on={r.open} onLabel="abierto" offLabel="cerrado" /> },
      ]}
      actions={[
        { label: "Abrir", show: (r) => !r.open, run: (r) => unlock(r) },
        { label: "Cerrar", show: (r) => r.open, run: (r) => svc.call("close", { name: r.name }) },
      ]}
      status={(rows) => summarize(rows)}
      emptyTitle="Sin volúmenes cifrados" />
  );
}
