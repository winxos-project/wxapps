// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { ToolListApp } from "@winxos/applet-kit";
import { type UsbDevice, svc } from "./sidecar.ts";
import { summarize } from "./usb.ts";

export function App(): JSX.Element {
  const writeIso = async (dev: UsbDevice) => {
    const iso = typeof window !== "undefined"
      ? window.prompt(`Ruta del ISO a escribir en ${dev.name} (${dev.model})`, "/ruta/imagen.iso")
      : "";
    if (!iso) return;
    await svc.call("write", { device: dev.id, iso });
  };
  return (
    <ToolListApp<UsbDevice>
      title="WinX USB Writer" icon="usb" available={svc.available()}
      rowKey={(r) => r.id}
      load={() => svc.call("devices")}
      columns={[
        { key: "name", label: "Dispositivo" },
        { key: "size", label: "Tamaño" },
        { key: "model", label: "Modelo" },
      ]}
      actions={[
        { label: "Escribir ISO…", run: (r) => writeIso(r) },
      ]}
      status={(rows) => summarize(rows)}
      emptyTitle="Sin unidades USB" />
  );
}
