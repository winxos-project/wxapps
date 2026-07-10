// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import {
  Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle,
} from "@mui/material";
import { GlassButton, GlassTextField } from "@winxos/ui";
import { useState } from "react";

export interface ImportDialogProps {
  open: boolean;
  onClose: () => void;
  onImport: (path: string) => void;
}
export function ImportDialog({ open, onClose, onImport }: ImportDialogProps): JSX.Element {
  const [path, setPath] = useState("");
  const submit = () => { if (path.trim()) { onImport(path.trim()); setPath(""); onClose(); } };
  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Importar túnel WireGuard</DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ mb: 2, color: "text.secondary" }}>
          Ruta del archivo <code>.conf</code> de WireGuard a importar. El sidecar lo
          copia a <code>/etc/wireguard/</code> con permisos 0600.
        </DialogContentText>
        <GlassTextField autoFocus fullWidth label="Ruta del .conf"
          placeholder="/home/usuario/home.conf"
          value={path} onChange={(e) => setPath(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") submit(); }} />
      </DialogContent>
      <DialogActions>
        <GlassButton onClick={onClose}>Cancelar</GlassButton>
        <GlassButton glass variant="contained" disabled={!path.trim()} onClick={submit}>
          Importar
        </GlassButton>
      </DialogActions>
    </Dialog>
  );
}
