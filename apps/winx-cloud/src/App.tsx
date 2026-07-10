// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { Box, Chip, LinearProgress, Stack, Typography } from "@mui/material";
import { GlassCard, StatusBar, TitleBar } from "@winxos/ui";
import { useState } from "react";
import { type Provider, summarize, usedPct } from "./storage.ts";

const DEMO: Provider[] = [
  { id: "winxdrive", name: "WinX Drive", usedGb: 12, totalGb: 50, connected: true },
  { id: "nextcloud", name: "Nextcloud", usedGb: 180, totalGb: 200, connected: true },
  { id: "drive", name: "Google Drive", usedGb: 0, totalGb: 15, connected: false },
];

export function App(): JSX.Element {
  const [providers] = useState<Provider[]>(DEMO);
  return (
    <Box sx={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <TitleBar title="WinX Cloud" icon="cloud" />
      <Box sx={{ flex: 1, minHeight: 0, overflow: "auto", p: 2 }}>
        <Stack spacing={2}>
          {providers.map((p) => {
            const pct = usedPct(p);
            return (
              <GlassCard key={p.id} elevation="low">
                <Stack spacing={1} sx={{ p: 1 }}>
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography variant="subtitle1">{p.name}</Typography>
                      <Chip size="small" color={p.connected ? "success" : "default"}
                        label={p.connected ? "conectado" : "desconectado"} />
                    </Stack>
                    {p.connected && <Typography variant="caption" sx={{ color: "text.secondary" }}>{p.usedGb}/{p.totalGb} GB</Typography>}
                  </Stack>
                  {p.connected && (
                    <LinearProgress variant="determinate" value={pct} color={pct >= 90 ? "error" : pct >= 75 ? "warning" : "primary"} />
                  )}
                </Stack>
              </GlassCard>
            );
          })}
        </Stack>
      </Box>
      <StatusBar message={summarize(providers)} />
    </Box>
  );
}
