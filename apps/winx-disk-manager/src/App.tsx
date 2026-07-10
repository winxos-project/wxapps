// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import {
  Box, Chip, LinearProgress, Paper, Stack, Table, TableBody, TableCell,
  TableHead, TableRow, Typography,
} from "@mui/material";
import { useEffect, useState } from "react";
import { summarize } from "./disk.ts";
import { type ABSlot, type DiskDevice, type Subvolume, svc } from "./sidecar.ts";

function usageColor(pct: number): "success" | "warning" | "error" {
  if (pct >= 90) return "error";
  if (pct >= 75) return "warning";
  return "success";
}

export function App(): JSX.Element {
  const [devices, setDevices] = useState<DiskDevice[]>([]);
  const [subvols, setSubvols] = useState<Subvolume[]>([]);
  const [slots, setSlots] = useState<ABSlot[]>([]);

  useEffect(() => {
    void svc.call("list").then((r) => setDevices(Array.isArray(r) ? r : [])).catch(() => {});
    void svc.call("subvolumes").then((r) => setSubvols(Array.isArray(r) ? r : [])).catch(() => {});
    void svc.call("slots").then((r) => setSlots(Array.isArray(r) ? r : [])).catch(() => {});
  }, []);

  const subvolTotal = subvols.reduce((s, v) => s + v.usedGb, 0);

  return (
    <Box sx={{ p: 2, height: "100%", overflowY: "auto" }}>
      <Stack spacing={2} sx={{ maxWidth: 820, mx: "auto" }}>
        <Typography variant="h5">WinX Discos</Typography>

        {/* Slots A/B — actualizaciones atómicas (ADR-0014) */}
        <Box>
          <Typography variant="overline" color="text.secondary">
            Actualizaciones atómicas (A/B)
          </Typography>
          <Stack direction="row" spacing={2}>
            {slots.map((s) => (
              <Paper
                key={s.slot}
                sx={{
                  p: 2, flex: 1,
                  border: 2,
                  borderColor: s.active ? "primary.main" : "divider",
                }}
              >
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="h6">Ranura {s.slot}</Typography>
                  <Stack direction="row" spacing={0.5}>
                    {s.active && <Chip size="small" color="primary" label="Activa" />}
                    {s.nextBoot && <Chip size="small" variant="outlined" label="Próximo arranque" />}
                  </Stack>
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  subvol <code>{s.subvol}</code>
                </Typography>
                <Typography variant="body2">Versión: {s.version}</Typography>
              </Paper>
            ))}
            {slots.length === 0 && (
              <Typography variant="body2" color="text.secondary">Sin esquema A/B detectado.</Typography>
            )}
          </Stack>
        </Box>

        {/* Subvolúmenes Btrfs */}
        <Box>
          <Typography variant="overline" color="text.secondary">
            Subvolúmenes Btrfs ({subvolTotal.toFixed(1)} GB en uso)
          </Typography>
          <Paper>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Subvolumen</TableCell>
                  <TableCell align="right">ID</TableCell>
                  <TableCell align="right">Uso</TableCell>
                  <TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {subvols.map((v) => (
                  <TableRow key={v.id}>
                    <TableCell><code>{v.path}</code></TableCell>
                    <TableCell align="right">{v.id}</TableCell>
                    <TableCell align="right">{v.usedGb.toFixed(1)} GB</TableCell>
                    <TableCell>{v.isDefault && <Chip size="small" label="default" />}</TableCell>
                  </TableRow>
                ))}
                {subvols.length === 0 && (
                  <TableRow><TableCell colSpan={4}>Sin subvolúmenes.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </Paper>
        </Box>

        {/* Dispositivos de bloque + uso */}
        <Box>
          <Typography variant="overline" color="text.secondary">Dispositivos</Typography>
          <Paper>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Dispositivo</TableCell>
                  <TableCell>Tamaño</TableCell>
                  <TableCell>Tipo</TableCell>
                  <TableCell>Montaje</TableCell>
                  <TableCell sx={{ width: 160 }}>Uso</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {devices.map((d) => (
                  <TableRow key={d.id}>
                    <TableCell sx={{ fontFamily: "monospace", whiteSpace: "pre" }}>{d.name}</TableCell>
                    <TableCell>{d.size}</TableCell>
                    <TableCell>{d.type}</TableCell>
                    <TableCell>{d.mount || "—"}</TableCell>
                    <TableCell>
                      {typeof d.usedPct === "number" ? (
                        <Stack direction="row" spacing={1} alignItems="center">
                          <LinearProgress
                            variant="determinate"
                            value={d.usedPct}
                            color={usageColor(d.usedPct)}
                            sx={{ flex: 1, height: 6, borderRadius: 3 }}
                          />
                          <Typography variant="caption">{d.usedPct}%</Typography>
                        </Stack>
                      ) : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Paper>
        </Box>

        <Typography variant="caption" color="text.secondary">{summarize(devices)}</Typography>
      </Stack>
    </Box>
  );
}
