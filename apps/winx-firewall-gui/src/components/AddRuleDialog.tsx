// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
} from "@mui/material";
import type { firewall } from "@winxos/desktop";
import { useI18n } from "@winxos/ui";
import { useState } from "react";

const EMPTY: firewall.AddRuleInput = { daddr: "", dport: "", proto: "tcp", comment: "" };

/**
 * Diálogo para autorizar una salida (alta de regla ACCEPT en el chain OUTPUT).
 * Todos los campos son opcionales salvo el protocolo; vacío significa
 * «cualquiera».
 */
export function AddRuleDialog({
  open,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  onCancel: () => void;
  onConfirm: (input: firewall.AddRuleInput) => void;
}): JSX.Element {
  const { t } = useI18n();
  const [form, setForm] = useState<firewall.AddRuleInput>(EMPTY);

  const set = (k: keyof firewall.AddRuleInput, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const submit = () => {
    onConfirm({
      daddr: form.daddr?.trim() || undefined,
      dport: form.dport?.trim() || undefined,
      proto: form.proto,
      comment: form.comment?.trim() || undefined,
    });
    setForm(EMPTY);
  };

  return (
    <Dialog open={open} onClose={onCancel} fullWidth maxWidth="xs">
      <DialogTitle>{t("fw.add.title")}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <TextField
            label={t("fw.add.daddr")}
            value={form.daddr}
            onChange={(e) => set("daddr", e.target.value)}
            size="small"
            fullWidth
            autoFocus
          />
          <TextField
            label={t("fw.add.dport")}
            value={form.dport}
            onChange={(e) => set("dport", e.target.value)}
            size="small"
            fullWidth
          />
          <TextField
            label={t("fw.add.proto")}
            value={form.proto}
            onChange={(e) => set("proto", e.target.value)}
            select
            size="small"
            fullWidth
          >
            <MenuItem value="tcp">tcp</MenuItem>
            <MenuItem value="udp">udp</MenuItem>
          </TextField>
          <TextField
            label={t("fw.add.comment")}
            value={form.comment}
            onChange={(e) => set("comment", e.target.value)}
            size="small"
            fullWidth
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>{t("action.cancel")}</Button>
        <Button onClick={submit} variant="contained">
          {t("fw.add.submit")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
