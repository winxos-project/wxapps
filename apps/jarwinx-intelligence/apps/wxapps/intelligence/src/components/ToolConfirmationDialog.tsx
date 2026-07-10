// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * `ToolConfirmationDialog` — diálogo de confirmación humana para tools L2/L3 (M3.8).
 *
 * Se presenta al usuario cuando el `Runtime` emite `pause_required`, es decir,
 * cuando una tool requiere aprobación explícita antes de ejecutarse. El diálogo
 * muestra el nombre de la tool, sus argumentos y el nivel de impacto (C1–C3)
 * para que el usuario tome una decisión informada.
 *
 * El diálogo es modal (bloquea la UI) y el resultado se resuelve via la
 * Promise `onDecide`. Si el usuario cierra sin decidir, se considera `"rejected"`.
 */

import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Typography,
  Box,
  Chip,
  Divider,
} from "@mui/material";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import type { ConfirmationRequest, ConfirmationDecision } from "../agent/runtime/Runtime";

// ── Props ────────────────────────────────────────────────────────────────────

export interface ToolConfirmationDialogProps {
  /** Si el diálogo está abierto. */
  open: boolean;
  /** Petición de confirmación emitida por el Runtime. */
  request: ConfirmationRequest | null;
  /** Callback con la decisión del usuario. */
  onDecide: (decision: ConfirmationDecision) => void;
}

// ── Helpers de presentación ───────────────────────────────────────────────────

type CLevel = "C0" | "C1" | "C2" | "C3";

const C_LEVEL_LABELS: Record<CLevel, string> = {
  C0: "C0 — Observación",
  C1: "C1 — Acción local",
  C2: "C2 — Acción sistémica",
  C3: "C3 — Impacto externo irreversible",
};

const C_LEVEL_COLORS: Record<CLevel, "success" | "info" | "warning" | "error"> =
  {
    C0: "success",
    C1: "info",
    C2: "warning",
    C3: "error",
  };

function getCLevel(request: ConfirmationRequest): CLevel {
  const lvl = request.tool.cLevel;
  if (lvl === "C0" || lvl === "C1" || lvl === "C2" || lvl === "C3") return lvl;
  return "C1";
}

/** Formatea los argumentos de la tool para mostrarlos al usuario. */
function formatArgs(args: Record<string, unknown>): string {
  try {
    return JSON.stringify(args, null, 2);
  } catch {
    return String(args);
  }
}

// ── Componente ────────────────────────────────────────────────────────────────

export function ToolConfirmationDialog({
  open,
  request,
  onDecide,
}: ToolConfirmationDialogProps) {
  if (!request) return null;

  const cLevel = getCLevel(request);
  const color = C_LEVEL_COLORS[cLevel];
  const levelLabel = C_LEVEL_LABELS[cLevel];
  const isHighImpact = cLevel === "C2" || cLevel === "C3";

  function handleApprove() {
    onDecide("approved");
  }

  function handleReject() {
    onDecide("rejected");
  }

  return (
    <Dialog
      open={open}
      onClose={handleReject}
      maxWidth="sm"
      fullWidth
      aria-labelledby="tool-confirm-title"
      PaperProps={{
        sx: {
          backdropFilter: "blur(8px)",
          background: "rgba(18,18,24,0.92)",
          border: "1px solid",
          borderColor: isHighImpact ? "error.dark" : "divider",
        },
      }}
    >
      <DialogTitle
        id="tool-confirm-title"
        sx={{ display: "flex", alignItems: "center", gap: 1 }}
      >
        <WarningAmberIcon color={color} />
        <Typography variant="h6" component="span">
          Confirmar acción del agente
        </Typography>
      </DialogTitle>

      <DialogContent>
        {/* Tool info */}
        <Box sx={{ mb: 2 }}>
          <Typography variant="subtitle2" color="text.secondary" gutterBottom>
            Herramienta
          </Typography>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
            <Typography
              variant="body1"
              component="code"
              sx={{ fontFamily: "monospace", fontWeight: 600 }}
            >
              {request.tool.id}
            </Typography>
            <Chip
              label={levelLabel}
              color={color}
              size="small"
              variant="outlined"
            />
            <Chip
              label={`L${request.tool.trust.slice(1)}`}
              size="small"
              variant="outlined"
              color={
                request.tool.trust === "L3"
                  ? "error"
                  : request.tool.trust === "L2"
                  ? "warning"
                  : "default"
              }
            />
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {request.tool.description}
          </Typography>
        </Box>

        <Divider sx={{ mb: 2 }} />

        {/* Argumentos */}
        <Box sx={{ mb: 2 }}>
          <Typography variant="subtitle2" color="text.secondary" gutterBottom>
            Argumentos
          </Typography>
          <Box
            component="pre"
            sx={{
              p: 1.5,
              borderRadius: 1,
              background: "rgba(255,255,255,0.05)",
              fontSize: "0.8rem",
              fontFamily: "monospace",
              overflowX: "auto",
              maxHeight: 200,
              whiteSpace: "pre-wrap",
              wordBreak: "break-all",
            }}
          >
            {formatArgs(request.args)}
          </Box>
        </Box>

        {/* Advertencia para C3 */}
        {cLevel === "C3" && (
          <Box
            sx={{
              p: 1.5,
              borderRadius: 1,
              background: "rgba(211,47,47,0.12)",
              border: "1px solid",
              borderColor: "error.dark",
            }}
          >
            <Typography variant="body2" color="error.light">
              ⚠️ Esta acción es <strong>irreversible</strong> y tiene impacto
              externo al sistema. Revisa cuidadosamente los argumentos antes de
              aprobar.
            </Typography>
          </Box>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
        <Button
          onClick={handleReject}
          variant="outlined"
          color="inherit"
          startIcon={<CancelOutlinedIcon />}
          aria-label="Rechazar acción"
        >
          Rechazar
        </Button>
        <Button
          onClick={handleApprove}
          variant="contained"
          color={isHighImpact ? "error" : "primary"}
          startIcon={<CheckCircleOutlineIcon />}
          aria-label="Aprobar acción"
        >
          {isHighImpact ? "Sí, ejecutar" : "Aprobar"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default ToolConfirmationDialog;
