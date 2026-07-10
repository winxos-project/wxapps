// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { Badge, Box, Chip, List, ListItemButton, ListItemText, Stack, Typography } from "@mui/material";
import { EmptyState, GlassButton, NavigationItem, NavigationView, StatusBar, TitleBar } from "@winxos/ui";
import { useMemo, useState } from "react";
import { formatAddress, type Message, unreadCount } from "./model.ts";
import { sanitizeEmailHtml } from "./sanitizeHtml.ts";

const FOLDERS = ["Inbox", "Sent"] as const;

const now = Date.now();
const addr = (name: string, email: string) => ({ name, email });
const DEMO: Message[] = [
  { id: "1", from: addr("Equipo WinX", "team@winxos"), to: [addr("Javier", "javier@winxos")], subject: "Bienvenido a WinX Mail", date: now - 3_600_000, messageId: "<1@winxos>", read: false, folder: "Inbox" },
  { id: "2", from: addr("CI", "ci@winxos"), to: [addr("Javier", "javier@winxos")], subject: "Build rc12 OK", date: now - 7_200_000, messageId: "<2@winxos>", read: true, folder: "Inbox" },
  { id: "3", from: addr("Javier", "javier@winxos"), to: [addr("Equipo", "team@winxos")], subject: "Re: rc12", date: now - 1_800_000, messageId: "<3@winxos>", inReplyTo: "<2@winxos>", read: true, folder: "Sent" },
];
const BODIES: Record<string, string> = {
  "1": `<h2>¡Hola!</h2><p>Tu cliente de correo <b>WinX Mail</b> está listo.</p><img src="https://tracker.example/pixel.gif"> <p>Saludos.</p>`,
  "2": `<p>El build <code>winx-1.0.0-rc12</code> terminó <b>OK</b>. <a href="https://ci.winxos/build/12">Ver detalles</a>.</p>`,
  "3": `<p>Confirmado, gracias.</p>`,
};

export function App(): JSX.Element {
  const [folder, setFolder] = useState<string>("Inbox");
  const [sel, setSel] = useState<Message | null>(null);
  const [allowRemote, setAllowRemote] = useState(false);

  const msgs = useMemo(() => DEMO.filter((m) => m.folder === folder).sort((a, b) => b.date - a.date), [folder]);
  const sanitized = useMemo(
    () => sel ? sanitizeEmailHtml(BODIES[sel.id] ?? "", { allowRemote }) : null,
    [sel, allowRemote],
  );

  return (
    <Box sx={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <TitleBar title="WinX Mail" icon="envelope" />
      <Box sx={{ flex: 1, minHeight: 0 }}>
        <NavigationView paneWidth={300}
          pane={
            <Box>
              {FOLDERS.map((f) => (
                <NavigationItem key={f} icon={f === "Inbox" ? "inbox" : "paper-plane"}
                  label={f} selected={f === folder}
                  onClick={() => { setFolder(f); setSel(null); }}
                  trailing={<Badge color="primary" badgeContent={unreadCount(DEMO, f)} />} />
              ))}
              <List dense sx={{ mt: 1 }}>
                {msgs.map((m) => (
                  <ListItemButton key={m.id} selected={sel?.id === m.id}
                    onClick={() => { setSel(m); setAllowRemote(false); }}>
                    <ListItemText
                      primary={<Typography sx={{ fontWeight: m.read ? 400 : 700 }}>{m.subject}</Typography>}
                      secondary={`${formatAddress(m.from)} · ${new Date(m.date).toLocaleString("es-ES")}`} />
                  </ListItemButton>
                ))}
              </List>
            </Box>}>
          <Box sx={{ p: 2 }}>
            {!sel ? (
              <EmptyState icon="envelope-open" title="Selecciona un mensaje" />
            ) : (
              <Stack spacing={1.5}>
                <Typography variant="h6" sx={{ fontWeight: 300 }}>{sel.subject}</Typography>
                <Typography variant="body2" sx={{ color: "text.secondary" }}>
                  De {formatAddress(sel.from)} · Para {sel.to.map(formatAddress).join(", ")}
                </Typography>
                {sanitized && sanitized.blocked > 0 && !allowRemote && (
                  <Chip color="warning" size="small" label={`${sanitized.blocked} recurso(s) remoto(s) bloqueado(s) — mostrar`}
                    onClick={() => setAllowRemote(true)} />
                )}
                <Box sx={{ p: 1, border: "1px solid rgba(255,255,255,0.08)", borderRadius: 1 }}
                  // sanitizeEmailHtml strips scripts/handlers and (by default) remote refs.
                  dangerouslySetInnerHTML={{ __html: sanitized?.html ?? "" }} />
              </Stack>
            )}
          </Box>
        </NavigationView>
      </Box>
      <StatusBar message={`${folder} · ${unreadCount(DEMO, folder)} sin leer · cliente IMAP (.wxapp)`} />
    </Box>
  );
}
