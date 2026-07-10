// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { Box, Chip, Divider, Stack, Typography } from "@mui/material";
import { GlassButton, GlassCard } from "@winxos/ui";
import type { VpnTunnel } from "../sidecar.ts";
import { formatTraffic } from "../format.ts";

export interface TunnelDetailProps {
  tunnel: VpnTunnel;
  busy: boolean;
  onToggle: (up: boolean) => void;
}
export function TunnelDetail({ tunnel, busy, onToggle }: TunnelDetailProps): JSX.Element {
  return (
    <GlassCard elevation="medium">
      <Stack spacing={2} sx={{ p: 1 }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between">
          <Stack direction="row" spacing={1.5} alignItems="center">
            <Typography variant="h6" sx={{ fontWeight: 300 }}>{tunnel.name}</Typography>
            <Chip size="small" color={tunnel.up ? "success" : "default"}
              label={tunnel.up ? "conectado" : "desconectado"} />
          </Stack>
          <GlassButton glass variant="contained" disabled={busy}
            color={tunnel.up ? "error" : "primary"}
            onClick={() => onToggle(!tunnel.up)}>
            {tunnel.up ? "Desconectar" : "Conectar"}
          </GlassButton>
        </Stack>

        {tunnel.address && <Field label="Dirección" value={tunnel.address} />}
        {tunnel.endpoint && <Field label="Endpoint" value={tunnel.endpoint} />}
        {tunnel.up && <Field label="Último handshake" value={tunnel.lastHandshake ?? "—"} />}
        {tunnel.up && <Field label="Tráfico" value={formatTraffic(tunnel.rxBytes, tunnel.txBytes)} />}

        {tunnel.peers.length > 0 && (
          <>
            <Divider flexItem sx={{ opacity: 0.3 }} />
            <Typography variant="overline" sx={{ color: "text.secondary" }}>Peers</Typography>
            {tunnel.peers.map((p) => (
              <Box key={p.publicKey} sx={{ pl: 1, opacity: 0.85 }}>
                <Typography variant="body2" sx={{ fontFamily: "monospace" }}>{p.publicKey}</Typography>
                <Typography variant="caption" sx={{ color: "text.secondary" }}>
                  {p.allowedIps}{p.endpoint ? ` · ${p.endpoint}` : ""}
                </Typography>
              </Box>
            ))}
          </>
        )}
      </Stack>
    </GlassCard>
  );
}

function Field({ label, value }: { label: string; value: string }): JSX.Element {
  return (
    <Stack direction="row" justifyContent="space-between" sx={{ opacity: 0.9 }}>
      <Typography variant="body2" sx={{ color: "text.secondary" }}>{label}</Typography>
      <Typography variant="body2">{value}</Typography>
    </Stack>
  );
}
