// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { Chip, Stack, Typography } from "@mui/material";
import { StateChip, ToolListApp } from "@winxos/applet-kit";
import { useEffect, useState } from "react";
import { ROUTING_LABEL, rssiQuality } from "./mesh.ts";
import { mesh, type Peer, type Satellite, voice } from "./sidecar.ts";

export function App(): JSX.Element {
  const [routing, setRouting] = useState<string>("");

  useEffect(() => {
    void (async () => {
      try { setRouting((await voice.call("get_routing")).routing); }
      catch { /* sidecar unavailable: leave the chip blank */ }
    })();
  }, []);

  return (
    <Stack spacing={2} sx={{ p: 1 }}>
      <Stack direction="row" spacing={1} alignItems="center">
        <Typography variant="subtitle2">Audio de voz:</Typography>
        <Chip size="small" color="info" label={ROUTING_LABEL[routing] ?? routing ?? "—"} />
      </Stack>

      <ToolListApp<Peer>
        title="Equipos WinX" icon="diagram-project"
        available={mesh.available()}
        rowKey={(r) => r.id}
        load={() => mesh.call("list")}
        columns={[
          { key: "name", label: "Peer" },
          { key: "state", label: "Conexión", render: (r) => <StateChip on={r.connected} onLabel="conectado" offLabel="offline" /> },
          { key: "pqc", label: "PQC" },
        ]}
        status={(rows) => `${rows.filter((p) => p.connected).length}/${rows.length} conectados`}
        emptyTitle="Sin equipos en el mesh" />

      <ToolListApp<Satellite>
        title="Satélites de voz" icon="microphone"
        available={mesh.available()}
        rowKey={(r) => r.device_id}
        load={() => mesh.call("list_satellites")}
        columns={[
          { key: "name", label: "Satélite" },
          { key: "caps", label: "Capac.", render: (r) => r.caps.join(", ") },
          { key: "rssi", label: "Señal", render: (r) => r.rssi != null ? `${r.rssi} dBm (${rssiQuality(r.rssi)})` : "—" },
        ]}
        status={(rows) => `${rows.length} satélite(s)`}
        emptyTitle="Sin satélites" />
    </Stack>
  );
}
