// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { Box, Stack } from "@mui/material";
import {
  EmptyState, GlassButton, NavigationView, StatusBar, TitleBar,
} from "@winxos/ui";
import { useMemo, useState } from "react";
import { ImportDialog } from "./components/ImportDialog.tsx";
import { TunnelDetail } from "./components/TunnelDetail.tsx";
import { TunnelList } from "./components/TunnelList.tsx";
import { useVpn } from "./useVpn.ts";

export function App(): JSX.Element {
  const vpn = useVpn();
  const [sel, setSel] = useState<string | undefined>(undefined);
  const [importing, setImporting] = useState(false);

  const tunnels = vpn.status?.tunnels ?? [];
  const current = useMemo(
    () => tunnels.find((t) => t.name === sel) ?? tunnels[0],
    [tunnels, sel],
  );

  const actions = (
    <Stack direction="row" spacing={1}>
      <GlassButton onClick={() => setImporting(true)}>Importar</GlassButton>
      <GlassButton onClick={() => void vpn.reload()} disabled={vpn.busy}>Actualizar</GlassButton>
    </Stack>
  );

  return (
    <Box sx={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <TitleBar title="WinX VPN" icon="shield-halved" actions={actions} />
      <Box sx={{ flex: 1, minHeight: 0 }}>
        {tunnels.length === 0 ? (
          <EmptyState icon="shield" title="Sin túneles configurados"
            description="Importa un archivo .conf de WireGuard para empezar."
            action={<GlassButton glass variant="contained" onClick={() => setImporting(true)}>Importar túnel</GlassButton>} />
        ) : (
          <NavigationView paneWidth={220}
            pane={<TunnelList tunnels={tunnels} selected={current?.name} onSelect={setSel} />}>
            <Box sx={{ p: 2 }}>
              {current && (
                <TunnelDetail tunnel={current} busy={vpn.busy}
                  onToggle={(up) => void (up ? vpn.up(current.name) : vpn.down(current.name))} />
              )}
            </Box>
          </NavigationView>
        )}
      </Box>
      <StatusBar message={vpn.error ? `⚠ ${vpn.error}` : vpn.available ? "Sidecar winx-vpnd conectado" : "Modo demo (sin sidecar)"} />
      <ImportDialog open={importing} onClose={() => setImporting(false)}
        onImport={(p) => void vpn.importConf(p)} />
    </Box>
  );
}
