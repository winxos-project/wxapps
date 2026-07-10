// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { Box, Chip, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { GlassButton, StatusBar, TitleBar } from "@winxos/ui";
import { useState } from "react";
import { mergeProfiles } from "./merge.ts";
import { emptyProfile, type ExperienceProfile, KNOWN_FIELDS, setField } from "./profile.ts";

const now = Date.now();
function demoLocal(): ExperienceProfile {
  let p = emptyProfile();
  p = setField(p, "theme", "glass-dark", now - 60_000);
  p = setField(p, "dock", "bottom", now - 120_000);
  p = setField(p, "locale", "es_ES", now - 300_000);
  return p;
}
// A remote peer that changed some fields more recently (wallpaper newer, theme
// at the same ts but a different value → conflict).
function demoRemote(): ExperienceProfile {
  let p = emptyProfile();
  p = setField(p, "wallpaper", "nebula.jpg", now - 30_000);
  p = setField(p, "theme", "glass-light", now - 60_000);
  p = setField(p, "audio", "pipewire", now - 10_000);
  return p;
}

export function App(): JSX.Element {
  const [profile, setProfile] = useState<ExperienceProfile>(demoLocal());
  const [msg, setMsg] = useState("Perfil local · ADR-0070 (LWW por campo)");

  const sync = () => {
    const { profile: merged, conflicts } = mergeProfiles(profile, demoRemote());
    setProfile(merged);
    setMsg(conflicts.length
      ? `Sincronizado · ${conflicts.length} conflicto(s) resuelto(s) hacia local: ${conflicts.join(", ")}`
      : "Sincronizado · sin conflictos");
  };

  const fmt = (ts: number) => `${Math.round((Date.now() - ts) / 1000)} s atrás`;

  return (
    <Box sx={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <TitleBar title="WinX Sync" icon="arrows-rotate"
        actions={<GlassButton onClick={sync}>Sincronizar</GlassButton>} />
      <Box sx={{ flex: 1, minHeight: 0, overflow: "auto", p: 2 }}>
        <Table size="small">
          <TableHead>
            <TableRow><TableCell>Campo</TableCell><TableCell>Valor</TableCell><TableCell>Última escritura</TableCell></TableRow>
          </TableHead>
          <TableBody>
            {KNOWN_FIELDS.map((k) => {
              const fv = profile.fields[k];
              return (
                <TableRow key={k}>
                  <TableCell>{k}</TableCell>
                  <TableCell sx={{ fontFamily: "monospace" }}>
                    {fv ? String(fv.value) : <Chip size="small" label="sin valor" variant="outlined" />}
                  </TableCell>
                  <TableCell sx={{ color: "text.secondary" }}>{fv ? fmt(fv.ts) : "—"}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <Typography variant="caption" sx={{ color: "text.secondary", mt: 2, display: "block" }}>
          Transporte cifrado (X25519+ML-KEM-768) y cifrado en reposo los gestiona el daemon; aquí se ve el esquema y el merge.
        </Typography>
      </Box>
      <StatusBar message={msg} />
    </Box>
  );
}
