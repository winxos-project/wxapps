// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { Box, LinearProgress, Stack, Typography } from "@mui/material";
import { GlassCard, StatusBar, TitleBar } from "@winxos/ui";
import { useCallback, useEffect, useState } from "react";
import { barColor } from "./metrics.ts";
import { type Snapshot, svc } from "./sidecar.ts";

export function App(): JSX.Element {
  const [s, setS] = useState<Snapshot | null>(null);
  const [err, setErr] = useState(false);
  const load = useCallback(async () => {
    try { setS(await svc.call("snapshot")); setErr(false); } catch { setErr(true); }
  }, []);
  useEffect(() => { void load(); const id = setInterval(() => void load(), 3000); return () => clearInterval(id); }, [load]);
  return (
    <Box sx={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <TitleBar title="WinX Metrics" icon="gauge" />
      <Stack flex={1} spacing={2} sx={{ p: 3 }}>
        <Metric label="Carga" value={s ? s.load.toFixed(2) : "—"} />
        <Bar label="Memoria" pct={s?.memUsedPct ?? 0} />
        <Bar label="Disco" pct={s?.diskUsedPct ?? 0} />
        <Metric label="Procesos" value={s ? String(s.procs) : "—"} />
      </Stack>
      <StatusBar message={err ? "Sin agente · reintentando…" : svc.available() ? "Agente winx-metricsd conectado · refresco 3 s" : "Modo demo (/proc) · refresco 3 s"} />
    </Box>
  );
}
function Metric({ label, value }: { label: string; value: string }): JSX.Element {
  return <GlassCard elevation="low"><Stack direction="row" justifyContent="space-between" sx={{ p: 1 }}>
    <Typography sx={{ color: "text.secondary" }}>{label}</Typography><Typography sx={{ fontFamily: "monospace" }}>{value}</Typography></Stack></GlassCard>;
}
function Bar({ label, pct }: { label: string; pct: number }): JSX.Element {
  return <GlassCard elevation="low"><Stack spacing={0.5} sx={{ p: 1 }}>
    <Stack direction="row" justifyContent="space-between"><Typography sx={{ color: "text.secondary" }}>{label}</Typography><Typography>{pct}%</Typography></Stack>
    <LinearProgress variant="determinate" value={pct} color={barColor(pct)} /></Stack></GlassCard>;
}
