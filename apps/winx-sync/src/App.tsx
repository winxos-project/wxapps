// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { Box, Chip, LinearProgress, Stack, Typography } from "@mui/material";
import { EmptyState, GlassButton, GlassCard, StatusBar, TitleBar } from "@winxos/ui";
import { useCallback, useEffect, useState } from "react";
import { sync, type SyncDevice, type SyncFolder } from "./sidecar.ts";
import { summarize } from "./sync.ts";

export function App(): JSX.Element {
  const [folders, setFolders] = useState<SyncFolder[]>([]);
  const [devices, setDevices] = useState<SyncDevice[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try { const s = await sync.call("status"); setFolders(s.folders); setDevices(s.devices); setError(null); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const toggle = async (f: SyncFolder) => {
    await sync.call(f.paused ? "resume" : "pause", { folder: f.id });
    await load();
  };

  return (
    <Box sx={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <TitleBar title="WinX Sync" icon="sync"
        actions={<GlassButton onClick={() => void load()} disabled={busy}>Actualizar</GlassButton>} />
      <Box sx={{ flex: 1, minHeight: 0, overflow: "auto", p: 2 }}>
        <Typography variant="overline" sx={{ color: "text.secondary" }}>Carpetas</Typography>
        {folders.length === 0 ? <EmptyState icon="sync" title="Sin carpetas" /> : (
          <Stack spacing={1.5} sx={{ mb: 3 }}>
            {folders.map((f) => (
              <GlassCard key={f.id} elevation="low">
                <Stack spacing={1} sx={{ p: 1 }}>
                  <Stack direction="row" alignItems="center" justifyContent="space-between">
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography variant="subtitle2">{f.label}</Typography>
                      <Chip size="small" label={f.state}
                        color={f.paused ? "default" : f.state === "syncing" ? "warning" : "success"} />
                    </Stack>
                    <GlassButton onClick={() => void toggle(f)} disabled={busy}>
                      {f.paused ? "Reanudar" : "Pausar"}
                    </GlassButton>
                  </Stack>
                  {!f.paused && f.completion < 100 && <LinearProgress variant="determinate" value={f.completion} />}
                </Stack>
              </GlassCard>
            ))}
          </Stack>
        )}
        <Typography variant="overline" sx={{ color: "text.secondary" }}>Dispositivos</Typography>
        <Stack spacing={1}>
          {devices.map((d) => (
            <Stack key={d.id} direction="row" spacing={1} alignItems="center">
              <Chip size="small" color={d.connected ? "success" : "default"}
                label={d.connected ? "conectado" : "desconectado"} />
              <Typography variant="body2">{d.name}</Typography>
            </Stack>
          ))}
        </Stack>
      </Box>
      <StatusBar message={error ? `⚠ ${error}` : `${summarize(folders, devices)} · ${sync.available() ? "Syncthing vía AKI" : "modo demo"}`} />
    </Box>
  );
}
