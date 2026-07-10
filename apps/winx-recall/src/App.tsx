// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { Box, List, ListItem, ListItemText, TextField, Typography } from "@mui/material";
import { EmptyState, StatusBar, TitleBar } from "@winxos/ui";
import { useMemo, useState } from "react";
import { filterSnapshots, groupByHour, type Snapshot } from "./timeline.ts";

const now = Date.now();
const DEMO: Snapshot[] = [
  { id: "1", ts: now - 5 * 60_000, app: "WinX Code", title: "App.tsx — winx-recall" },
  { id: "2", ts: now - 25 * 60_000, app: "Firefox", title: "Open-Meteo API docs" },
  { id: "3", ts: now - 70 * 60_000, app: "WinX Terminal", title: "bun run build" },
  { id: "4", ts: now - 95 * 60_000, app: "WinX Mail", title: "Build rc12 OK" },
];

export function App(): JSX.Element {
  const [query, setQuery] = useState("");
  const groups = useMemo(() => groupByHour(filterSnapshots(DEMO, query)), [query]);
  const count = useMemo(() => filterSnapshots(DEMO, query).length, [query]);

  return (
    <Box sx={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <TitleBar title="WinX Recall" icon="clock-rotate-left" />
      <Box sx={{ flex: 1, minHeight: 0, overflow: "auto", p: 2 }}>
        <TextField fullWidth size="small" placeholder="Buscar en tu actividad…" value={query}
          onChange={(e) => setQuery(e.target.value)} sx={{ mb: 2 }} />
        {count === 0 ? (
          <EmptyState icon="clock-rotate-left" title="Sin coincidencias"
            description="La línea temporal es local y opcional · nada sale del equipo." />
        ) : (
          groups.map(([hour, items]) => (
            <Box key={hour} sx={{ mb: 2 }}>
              <Typography variant="overline" sx={{ color: "text.secondary" }}>{hour}</Typography>
              <List dense disablePadding>
                {items.map((s) => (
                  <ListItem key={s.id} disableGutters>
                    <ListItemText primary={s.title} secondary={s.app} />
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>
                      {new Date(s.ts).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}
                    </Typography>
                  </ListItem>
                ))}
              </List>
            </Box>
          ))
        )}
      </Box>
      <StatusBar message={`${count} instantánea(s) · almacenamiento local cifrado · cero telemetría`} />
    </Box>
  );
}
