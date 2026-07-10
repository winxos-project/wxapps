// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import AddIcon from "@mui/icons-material/Add";
import RefreshIcon from "@mui/icons-material/Refresh";
import ShieldIcon from "@mui/icons-material/Shield";
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  IconButton,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import { AppShell, useI18n } from "@winxos/ui";
import { useState } from "react";
import { AddRuleDialog } from "./components/AddRuleDialog.tsx";
import { PolicyBanner } from "./components/PolicyBanner.tsx";
import { RuleTable } from "./components/RuleTable.tsx";
import { useFirewall } from "./useFirewall.ts";

export function App(): JSX.Element {
  const { t } = useI18n();
  const fw = useFirewall();
  const [adding, setAdding] = useState(false);
  const [confirmPolicy, setConfirmPolicy] = useState(false);

  const status = fw.status;
  const policy = status?.policy ?? "drop";
  const rules = status?.rules ?? [];

  const copy = (text: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(text);
    }
  };

  const togglePolicy = () => {
    // Pasar a permisivo desactiva la privacidad → confirmar. Volver a deny-all
    // es seguro y se aplica directamente.
    if (policy === "drop") setConfirmPolicy(true);
    else void fw.setPolicy("drop");
  };

  return (
    <AppShell
      titleBar={{ title: t("fw.title") }}
      commandBar={
        <Stack direction="row" spacing={0.5} alignItems="center" sx={{ width: "100%" }}>
          <Button size="small" startIcon={<AddIcon />} onClick={() => setAdding(true)}>
            {t("fw.action.add")}
          </Button>
          <Tooltip title={t("fw.action.togglePolicy")}>
            <IconButton size="small" onClick={togglePolicy} disabled={fw.busy}>
              <ShieldIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Box sx={{ flex: 1 }} />
          <Tooltip title={t("fw.action.refresh")}>
            <span>
              <IconButton size="small" onClick={fw.reload} disabled={fw.busy}>
                <RefreshIcon fontSize="small" />
              </IconButton>
            </span>
          </Tooltip>
        </Stack>
      }
      statusBar={
        <Typography variant="caption" color={fw.error ? "error" : "text.secondary"}>
          {fw.error
            ? t("fw.status.error", { msg: fw.error })
            : t("fw.rules.count", { n: rules.length })}
        </Typography>
      }
    >
      <Stack spacing={2} sx={{ p: 2 }}>
        <PolicyBanner policy={policy} mock={status?.mock ?? false} />
        <Box sx={{ border: 1, borderColor: "divider", borderRadius: 1, overflow: "auto" }}>
          <RuleTable rules={rules} onRemove={(h) => void fw.remove(h)} onCopy={copy} />
        </Box>
      </Stack>

      <AddRuleDialog
        open={adding}
        onCancel={() => setAdding(false)}
        onConfirm={(input) => {
          void fw.add(input);
          setAdding(false);
        }}
      />

      <Dialog open={confirmPolicy} onClose={() => setConfirmPolicy(false)}>
        <DialogTitle>{t("fw.policy.label")}</DialogTitle>
        <DialogContent>
          <DialogContentText>{t("fw.policy.permissiveWarn")}</DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmPolicy(false)}>{t("action.cancel")}</Button>
          <Button
            color="warning"
            variant="contained"
            onClick={() => {
              void fw.setPolicy("accept");
              setConfirmPolicy(false);
            }}
          >
            {t("action.apply")}
          </Button>
        </DialogActions>
      </Dialog>
    </AppShell>
  );
}
