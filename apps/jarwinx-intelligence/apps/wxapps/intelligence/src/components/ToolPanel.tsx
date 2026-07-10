// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import React, { useState } from "react";
import {
  Box,
  Typography,
  Chip,
  Divider,
  Button,
  Collapse,
  Paper,
} from "@mui/material";
import BuildIcon from "@mui/icons-material/Build";
import AutoFixHighIcon from "@mui/icons-material/AutoFixHigh";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import CheckIcon from "@mui/icons-material/Check";
import CloseIcon from "@mui/icons-material/Close";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import type { AkiToolMeta } from "@winx/aki";
import type { PendingTool } from "../hooks/useAgent";

// ── Tipos ────────────────────────────────────────────────────────────────────

interface ToolPanelProps {
  tools: AkiToolMeta[];
  pendingApprovals: PendingTool[];
  onApprove: (id: string) => Promise<void>;
  onReject: (id: string) => void;
  /** Nombre del modelo activo (para el banner). */
  modelId?: string;
}

// ── Helpers de clasificación L1/L2/L3 ────────────────────────────────────────

type TrustLevel = "L1" | "L2" | "L3";

function toolTrust(tool: AkiToolMeta): TrustLevel {
  if (tool.dynamic) return "L3";
  // Las tools con id que empiezan por "dynamic." son L3; el resto son L1
  // (las L2 llegan con metadata extra cuando se registran MCP externos).
  const id = String(tool.id);
  if (id.startsWith("dynamic.")) return "L3";
  if ((tool as AkiToolMeta & { trust?: string }).trust === "L2") return "L2";
  return "L1";
}

/** Extrae el área AKI de un id: "fs.read" → "fs". */
function toolArea(id: string): string {
  return id.split(".")[0] ?? id;
}

const TRUST_LABEL: Record<TrustLevel, string> = {
  L1: "Sistema (AKI)",
  L2: "MCP externos",
  L3: "Dinámicas",
};

const TRUST_COLOR: Record<TrustLevel, "default" | "primary" | "secondary" | "warning"> = {
  L1: "primary",
  L2: "default",
  L3: "secondary",
};

// ── Subcomponente: tarjeta de aprobación ─────────────────────────────────────

interface PendingCardProps {
  tool: PendingTool;
  onApprove: (id: string) => Promise<void>;
  onReject: (id: string) => void;
}

function PendingCard({ tool, onApprove, onReject }: PendingCardProps): React.ReactElement {
  const [showCode, setShowCode] = useState(false);
  const [approving, setApproving] = useState(false);

  const handleApprove = async (): Promise<void> => {
    setApproving(true);
    await onApprove(tool.id);
    setApproving(false);
  };

  return (
    <Paper
      sx={{
        p: 1,
        mb: 0.75,
        border: 1,
        borderColor: "warning.main",
        bgcolor: "background.paper",
      }}
    >
      <Box sx={{ display: "flex", alignItems: "flex-start", gap: 0.5 }}>
        <AutoFixHighIcon sx={{ fontSize: 14, color: "warning.main", mt: 0.3, flexShrink: 0 }} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography
            variant="caption"
            fontWeight={600}
            sx={{ display: "block", wordBreak: "break-all" }}
          >
            {tool.id}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
            {tool.description}
          </Typography>
        </Box>
      </Box>

      <Box
        onClick={() => setShowCode((v) => !v)}
        sx={{
          mt: 0.5,
          display: "flex",
          alignItems: "center",
          gap: 0.3,
          cursor: "pointer",
          color: "text.disabled",
          "&:hover": { color: "text.secondary" },
        }}
      >
        {showCode ? (
          <ExpandLessIcon sx={{ fontSize: 12 }} />
        ) : (
          <ExpandMoreIcon sx={{ fontSize: 12 }} />
        )}
        <Typography variant="caption" sx={{ fontSize: "0.6rem" }}>
          {showCode ? "Ocultar código" : "Ver código generado"}
        </Typography>
      </Box>

      <Collapse in={showCode}>
        <Box
          component="pre"
          sx={{
            mt: 0.5,
            p: 0.75,
            fontSize: "0.55rem",
            fontFamily: "monospace",
            bgcolor: "action.hover",
            borderRadius: 1,
            overflow: "auto",
            maxHeight: 120,
            whiteSpace: "pre-wrap",
            wordBreak: "break-all",
          }}
        >
          {tool.sourceCode}
        </Box>
      </Collapse>

      <Box sx={{ display: "flex", gap: 0.5, mt: 0.75 }}>
        <Button
          size="small"
          variant="contained"
          color="success"
          startIcon={<CheckIcon />}
          onClick={() => void handleApprove()}
          disabled={approving}
          sx={{ fontSize: "0.6rem", py: 0.3, flex: 1 }}
        >
          {approving ? "Activando…" : "Aprobar"}
        </Button>
        <Button
          size="small"
          variant="outlined"
          color="error"
          startIcon={<CloseIcon />}
          onClick={() => onReject(tool.id)}
          disabled={approving}
          sx={{ fontSize: "0.6rem", py: 0.3, flex: 1 }}
        >
          Rechazar
        </Button>
      </Box>
    </Paper>
  );
}

// ── Subcomponente: grupo de tools por nivel ───────────────────────────────────

interface TrustGroupProps {
  level: TrustLevel;
  tools: AkiToolMeta[];
}

function TrustGroup({ level, tools }: TrustGroupProps): React.ReactElement | null {
  const [expanded, setExpanded] = useState(level === "L1");
  if (tools.length === 0) return null;

  // Agrupar L1 por área AKI (fs, process, svc, pkg…)
  const grouped =
    level === "L1"
      ? tools.reduce<Record<string, AkiToolMeta[]>>((acc, t) => {
          const area = toolArea(String(t.id));
          (acc[area] ??= []).push(t);
          return acc;
        }, {})
      : null;

  return (
    <Box sx={{ mb: 1 }}>
      <Box
        onClick={() => setExpanded((v) => !v)}
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 0.5,
          cursor: "pointer",
          mb: 0.5,
          "&:hover": { opacity: 0.8 },
        }}
      >
        <LockOutlinedIcon sx={{ fontSize: 11, color: `${TRUST_COLOR[level]}.main` }} />
        <Typography variant="caption" fontWeight={600} color={`${TRUST_COLOR[level]}.main`} sx={{ flex: 1 }}>
          {TRUST_LABEL[level]} ({tools.length})
        </Typography>
        {expanded ? (
          <ExpandLessIcon sx={{ fontSize: 12, color: "text.disabled" }} />
        ) : (
          <ExpandMoreIcon sx={{ fontSize: 12, color: "text.disabled" }} />
        )}
      </Box>

      <Collapse in={expanded}>
        {grouped
          ? Object.entries(grouped).map(([area, areaTools]) => (
              <Box key={area} sx={{ mb: 0.5 }}>
                <Typography variant="caption" color="text.disabled" sx={{ fontSize: "0.6rem", textTransform: "uppercase", letterSpacing: 0.5 }}>
                  {area}
                </Typography>
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.4, mt: 0.3 }}>
                  {areaTools.map((tool) => (
                    <Chip
                      key={String(tool.id)}
                      label={String(tool.id).split(".")[1] ?? tool.id}
                      size="small"
                      color="primary"
                      variant="outlined"
                      title={tool.description}
                      sx={{ fontSize: "0.6rem", height: 18 }}
                    />
                  ))}
                </Box>
              </Box>
            ))
          : (
            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.4 }}>
              {tools.map((tool) => (
                <Chip
                  key={String(tool.id)}
                  label={String(tool.id)}
                  size="small"
                  icon={tool.dynamic ? <AutoFixHighIcon /> : undefined}
                  color={TRUST_COLOR[level]}
                  title={tool.description}
                  sx={{ fontSize: "0.6rem", height: 20 }}
                />
              ))}
            </Box>
          )}
      </Collapse>
    </Box>
  );
}

// ── Componente principal ──────────────────────────────────────────────────────

export function ToolPanel({
  tools,
  pendingApprovals,
  onApprove,
  onReject,
  modelId,
}: ToolPanelProps): React.ReactElement {
  const l1 = tools.filter((t) => toolTrust(t) === "L1");
  const l2 = tools.filter((t) => toolTrust(t) === "L2");
  const l3 = tools.filter((t) => toolTrust(t) === "L3");
  const needConfirm = l2.length + l3.length;

  return (
    <Box
      component="section"
      role="region"
      aria-label="Herramientas del agente"
      sx={{ p: 1.5, borderBottom: 1, borderColor: "divider" }}
    >
      {/* Banner M1.28 */}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 0.5,
          mb: 1,
          px: 0.75,
          py: 0.4,
          borderRadius: 1,
          bgcolor: "action.selected",
        }}
      >
        <BuildIcon sx={{ fontSize: 13, color: "text.secondary" }} />
        <Typography variant="caption" color="text.secondary" sx={{ flex: 1, fontSize: "0.65rem" }}>
          <b>{tools.length}</b> tools disponibles
          {modelId ? ` · ${modelId}` : ""}
          {needConfirm > 0 ? ` · ${needConfirm} requieren aprobación` : " · 0 requieren aprobación"}
        </Typography>
      </Box>

      {/* Grupos por nivel de confianza */}
      {tools.length === 0 ? (
        <Typography variant="caption" color="text.disabled">
          Sin tools cargadas
        </Typography>
      ) : (
        <>
          <TrustGroup level="L1" tools={l1} />
          {l2.length > 0 && <TrustGroup level="L2" tools={l2} />}
          {l3.length > 0 && <TrustGroup level="L3" tools={l3} />}
        </>
      )}

      {/* Aprobaciones pendientes */}
      {pendingApprovals.length > 0 && (
        <>
          <Divider sx={{ my: 1 }} />
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mb: 0.75 }}>
            <AutoFixHighIcon sx={{ fontSize: 14, color: "warning.main" }} />
            <Typography variant="caption" fontWeight={600} color="warning.main">
              PENDIENTE DE APROBACIÓN ({pendingApprovals.length})
            </Typography>
          </Box>
          {pendingApprovals.map((tool) => (
            <PendingCard
              key={tool.id}
              tool={tool}
              onApprove={onApprove}
              onReject={onReject}
            />
          ))}
        </>
      )}
    </Box>
  );
}
