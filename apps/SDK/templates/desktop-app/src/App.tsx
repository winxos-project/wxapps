// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { useState } from "react";
import { Container, Paper, Stack, Typography, Button, TextField, Box } from "@mui/material";
import { useAKI } from "@winxos/aki";
import { useWinXTheme } from "@winxos/ui";
import { FaIcon } from "@winxos/icons";
import AppShell from "./components/AppShell";

export default function App() {
  const aki = useAKI();
  const { isDark } = useWinXTheme();
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await aki.call("fs.write_file", {
        path: "~/Documents/desktop-app-template-note.txt",
        content: text,
      });
      await aki.call("notifications.send", {
        title: "Guardado",
        body: "Nota guardada en ~/Documents",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell title="Desktop App Template">
      <Container maxWidth="md" sx={{ py: 3 }}>
        <Stack direction="row" alignItems="center" spacing={1} mb={2}>
          <FaIcon name="note-sticky" size={24} color="primary.main" />
          <Typography variant="h5">Notas rápidas</Typography>
          <Box flexGrow={1} />
          <Typography variant="caption" color="text.secondary">
            Tema: {isDark ? "oscuro" : "claro"}
          </Typography>
        </Stack>
        <Paper sx={{ p: 2 }} elevation={1}>
          <TextField
            fullWidth
            multiline
            rows={10}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Escribe algo y pulsa Guardar..."
            variant="outlined"
          />
          <Box mt={2} display="flex" justifyContent="flex-end">
            <Button
              variant="contained"
              startIcon={<FaIcon name="floppy-disk" />}
              disabled={saving || text.length === 0}
              onClick={handleSave}
            >
              {saving ? "Guardando…" : "Guardar"}
            </Button>
          </Box>
        </Paper>
      </Container>
    </AppShell>
  );
}
