// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DeleteIcon from "@mui/icons-material/Delete";
import {
  Box,
  Chip,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import type { firewall } from "@winxos/desktop";
import { useI18n } from "@winxos/ui";
import { useState } from "react";

interface ContextState {
  anchor: { left: number; top: number } | null;
  rule: firewall.FirewallRule | null;
}

const TARGET_COLOR: Record<firewall.RuleTarget, "success" | "error" | "warning"> = {
  ACCEPT: "success",
  DROP: "error",
  REJECT: "warning",
};

/**
 * Tabla de reglas del chain OUTPUT. Cada fila ofrece menú contextual (clic
 * derecho) con Eliminar y Copiar destino, conforme a la política UX 2026-05-28.
 */
export function RuleTable({
  rules,
  onRemove,
  onCopy,
}: {
  rules: firewall.FirewallRule[];
  onRemove: (handle: string) => void;
  onCopy: (text: string) => void;
}): JSX.Element {
  const { t } = useI18n();
  const [ctx, setCtx] = useState<ContextState>({ anchor: null, rule: null });

  const openCtx = (e: React.MouseEvent, rule: firewall.FirewallRule) => {
    e.preventDefault();
    setCtx({ anchor: { left: e.clientX, top: e.clientY }, rule });
  };
  const closeCtx = () => setCtx({ anchor: null, rule: null });

  const dash = (s: string) => (s ? s : t("fw.any"));

  return (
    <Box>
      <Table size="small" stickyHeader>
        <TableHead>
          <TableRow>
            <TableCell>{t("fw.col.handle")}</TableCell>
            <TableCell>{t("fw.col.target")}</TableCell>
            <TableCell>{t("fw.col.proto")}</TableCell>
            <TableCell>{t("fw.col.daddr")}</TableCell>
            <TableCell>{t("fw.col.dport")}</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rules.length === 0 && (
            <TableRow>
              <TableCell colSpan={5}>
                <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                  {t("fw.rules.empty")}
                </Typography>
              </TableCell>
            </TableRow>
          )}
          {rules.map((r) => (
            <TableRow
              key={r.handle}
              hover
              onContextMenu={(e) => openCtx(e, r)}
              sx={{ cursor: "context-menu" }}
            >
              <TableCell>{r.handle}</TableCell>
              <TableCell>
                <Chip size="small" label={r.target} color={TARGET_COLOR[r.target]} />
              </TableCell>
              <TableCell>{dash(r.proto)}</TableCell>
              <TableCell title={r.comment ?? undefined}>{dash(r.daddr)}</TableCell>
              <TableCell>{dash(r.dport)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <Menu
        open={ctx.anchor !== null}
        onClose={closeCtx}
        anchorReference="anchorPosition"
        anchorPosition={ctx.anchor ?? undefined}
      >
        <MenuItem
          disabled={!ctx.rule || ctx.rule.target !== "ACCEPT"}
          onClick={() => {
            if (ctx.rule) onRemove(ctx.rule.handle);
            closeCtx();
          }}
        >
          <ListItemIcon>
            <DeleteIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{t("fw.action.remove")}</ListItemText>
        </MenuItem>
        <MenuItem
          disabled={!ctx.rule?.daddr}
          onClick={() => {
            if (ctx.rule?.daddr) onCopy(ctx.rule.daddr);
            closeCtx();
          }}
        >
          <ListItemIcon>
            <ContentCopyIcon fontSize="small" />
          </ListItemIcon>
          <ListItemText>{t("fw.action.copy")}</ListItemText>
        </MenuItem>
      </Menu>
    </Box>
  );
}
