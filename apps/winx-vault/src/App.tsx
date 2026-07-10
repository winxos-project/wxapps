// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { Box, IconButton, Stack, TextField, Tooltip, Typography } from "@mui/material";
import { EmptyState, GlassButton, GlassCard, NavigationItem, NavigationView, StatusBar, TitleBar } from "@winxos/ui";
import { useState } from "react";
import { generatePassword, passwordStrength } from "./generate.ts";
import { useVault } from "./useVault.ts";
import type { VaultSecret } from "./sidecar.ts";

export function App(): JSX.Element {
  const v = useVault();
  const [pass, setPass] = useState("");
  const [sel, setSel] = useState<string | undefined>();
  const [secret, setSecret] = useState<VaultSecret | null>(null);
  const [reveal, setReveal] = useState(false);
  const [genMsg, setGenMsg] = useState<string | null>(null);

  const open = async (id: string) => { setSel(id); setSecret(await v.reveal(id)); setReveal(false); };
  const copy = (t: string) => { if (typeof navigator !== "undefined") void navigator.clipboard?.writeText(t); };
  const generate = () => {
    const pw = generatePassword();
    copy(pw);
    setGenMsg(`Contraseña ${passwordStrength(pw).label} generada y copiada`);
    setTimeout(() => setGenMsg(null), 2500);
  };

  if (!v.unlocked) {
    return (
      <Box sx={{ height: "100vh", display: "flex", flexDirection: "column" }}>
        <TitleBar title="WinX Vault" icon="key" />
        <Stack flex={1} alignItems="center" justifyContent="center" spacing={2} sx={{ p: 4 }}>
          <Typography variant="h6" sx={{ fontWeight: 300 }}>Bóveda bloqueada</Typography>
          <TextField type="password" label="Passphrase" value={pass} size="small"
            onChange={(e) => setPass(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") void v.unlock(pass); }} />
          <GlassButton glass variant="contained" disabled={v.busy} onClick={() => void v.unlock(pass)}>
            Desbloquear
          </GlassButton>
          {v.error && <Typography color="error" variant="body2">{v.error}</Typography>}
        </Stack>
      </Box>
    );
  }

  return (
    <Box sx={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <TitleBar title="WinX Vault" icon="key"
        actions={<Stack direction="row" spacing={1}>
          <GlassButton onClick={generate}>Generar</GlassButton>
          <GlassButton onClick={() => void v.lock()}>Bloquear</GlassButton>
        </Stack>} />
      <Box sx={{ flex: 1, minHeight: 0 }}>
        {v.entries.length === 0 ? (
          <EmptyState icon="key" title="Bóveda vacía" description="Aún no hay credenciales." />
        ) : (
          <NavigationView paneWidth={240}
            pane={v.entries.map((e) => (
              <NavigationItem key={e.id} icon="key" label={e.title} selected={e.id === sel}
                onClick={() => void open(e.id)} />
            ))}>
            <Box sx={{ p: 2 }}>
              {secret && (
                <GlassCard elevation="medium">
                  <Stack spacing={1.5} sx={{ p: 1 }}>
                    <Typography variant="h6" sx={{ fontWeight: 300 }}>{secret.title}</Typography>
                    <Field label="Usuario" value={secret.username} onCopy={() => copy(secret.username)} />
                    <Stack direction="row" alignItems="center" justifyContent="space-between">
                      <Typography variant="body2" sx={{ color: "text.secondary" }}>Contraseña</Typography>
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Typography variant="body2" sx={{ fontFamily: "monospace" }}>{reveal ? secret.password : "•".repeat(10)}</Typography>
                        <Tooltip title={reveal ? "Ocultar" : "Mostrar"}><IconButton size="small" onClick={() => setReveal((r) => !r)}>{reveal ? "🙈" : "👁"}</IconButton></Tooltip>
                        <Tooltip title="Copiar"><IconButton size="small" onClick={() => copy(secret.password)}>⧉</IconButton></Tooltip>
                      </Stack>
                    </Stack>
                    {secret.url && <Field label="URL" value={secret.url} onCopy={() => copy(secret.url ?? "")} />}
                  </Stack>
                </GlassCard>
              )}
            </Box>
          </NavigationView>
        )}
      </Box>
      <StatusBar message={genMsg ?? (v.available ? "Sidecar winx-vaultd conectado" : "Modo demo (passphrase: demo)")} />
    </Box>
  );
}

function Field({ label, value, onCopy }: { label: string; value: string; onCopy: () => void }): JSX.Element {
  return (
    <Stack direction="row" alignItems="center" justifyContent="space-between">
      <Typography variant="body2" sx={{ color: "text.secondary" }}>{label}</Typography>
      <Stack direction="row" spacing={1} alignItems="center">
        <Typography variant="body2" sx={{ fontFamily: "monospace" }}>{value}</Typography>
        <Tooltip title="Copiar"><IconButton size="small" onClick={onCopy}>⧉</IconButton></Tooltip>
      </Stack>
    </Stack>
  );
}
