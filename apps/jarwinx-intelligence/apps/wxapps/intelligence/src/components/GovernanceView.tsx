// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * GovernanceView — Vista de autogobierno supervisado (M5.6 §5.29).
 *
 * Muestra las reglas aprendidas por el GovernanceLoop con opciones de
 * aceptar/descartar por el usuario. El autogobierno es transparente,
 * no una caja negra: cada regla muestra la evidencia que la respalda.
 */

import React, { useCallback, useEffect, useState } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import CardActions from "@mui/material/CardActions";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import Divider from "@mui/material/Divider";
import Alert from "@mui/material/Alert";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import BlockIcon from "@mui/icons-material/Block";
import AutoFixHighIcon from "@mui/icons-material/AutoFixHigh";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import TrendingDownIcon from "@mui/icons-material/TrendingDown";

import type {
  GovernanceLoop,
  PolicyRule,
  PolicyRuleStatus,
} from "../agent/runtime/GovernanceLoop";

// ── Props ──────────────────────────────────────────────────────────────────────

export interface GovernanceViewProps {
  loop: GovernanceLoop;
  /** Llamado cuando hay cambios que afectan al runtime (regla aceptada/descartada). */
  onRulesChanged?: () => void;
}

// ── Helpers de presentación ────────────────────────────────────────────────────

function statusColor(
  status: PolicyRuleStatus
): "default" | "success" | "error" {
  if (status === "accepted") return "success";
  if (status === "discarded") return "error";
  return "default";
}

function statusLabel(status: PolicyRuleStatus): string {
  if (status === "accepted") return "Aceptada";
  if (status === "discarded") return "Descartada";
  return "Pendiente";
}

function ruleIcon(type: PolicyRule["type"]): React.ReactNode {
  if (type === "tool_rerank") return <TrendingUpIcon fontSize="small" color="success" />;
  if (type === "tool_penalty") return <TrendingDownIcon fontSize="small" color="error" />;
  if (type === "few_shot_promotion") return <AutoFixHighIcon fontSize="small" color="info" />;
  return <AutoFixHighIcon fontSize="small" />;
}

// ── Componente ─────────────────────────────────────────────────────────────────

export function GovernanceView({
  loop,
  onRulesChanged,
}: GovernanceViewProps): React.JSX.Element {
  const [rules, setRules] = useState<PolicyRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [cycling, setCycling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRules = useCallback(async () => {
    setLoading(true);
    try {
      const fetched = await loop.getRules();
      setRules(fetched);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error cargando reglas");
    } finally {
      setLoading(false);
    }
  }, [loop]);

  useEffect(() => {
    void loadRules();
  }, [loadRules]);

  const handleRunCycle = useCallback(async () => {
    setCycling(true);
    setError(null);
    try {
      const newRules = await loop.runCycle();
      setRules((prev) => [...prev, ...newRules]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error en ciclo de governance");
    } finally {
      setCycling(false);
    }
  }, [loop]);

  const handleAccept = useCallback(
    async (id: string) => {
      try {
        const updated = await loop.acceptRule(id);
        setRules((prev) => prev.map((r) => (r.id === id ? updated : r)));
        onRulesChanged?.();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error aceptando regla");
      }
    },
    [loop, onRulesChanged]
  );

  const handleDiscard = useCallback(
    async (id: string) => {
      try {
        const updated = await loop.discardRule(id);
        setRules((prev) => prev.map((r) => (r.id === id ? updated : r)));
        onRulesChanged?.();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error descartando regla");
      }
    },
    [loop, onRulesChanged]
  );

  const summary = loop.getPolicySummary();
  const pending = rules.filter((r) => r.status === "pending");
  const others = rules.filter((r) => r.status !== "pending");

  return (
    <Box sx={{ p: 2, maxWidth: 720, mx: "auto" }}>
      {/* Cabecera */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2 }}>
        <AutoFixHighIcon color="primary" />
        <Typography variant="h6" fontWeight={600}>
          Autogobierno
        </Typography>
        <Box sx={{ flex: 1 }} />
        <Chip label={`${summary.pending} pendientes`} size="small" />
        <Chip label={`${summary.accepted} aceptadas`} size="small" color="success" />
        <Chip label={`${summary.discarded} descartadas`} size="small" color="error" variant="outlined" />
      </Box>

      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        El agente aprende de tus valoraciones y del historial de uso. Estas son
        las reglas que propone. Acéptalas para que entren en vigor o descártalas.
        El agente nunca modifica su configuración ni se auto-concede permisos.
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Button
        variant="outlined"
        size="small"
        onClick={() => void handleRunCycle()}
        disabled={cycling}
        startIcon={<AutoFixHighIcon />}
        sx={{ mb: 2 }}
      >
        {cycling ? "Analizando…" : "Ejecutar ciclo"}
      </Button>

      {loading && <LinearProgress sx={{ mb: 2 }} />}

      {/* Reglas pendientes */}
      {pending.length > 0 && (
        <>
          <Typography variant="subtitle2" sx={{ mb: 1 }}>
            Pendientes de revisión
          </Typography>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, mb: 3 }}>
            {pending.map((rule) => (
              <RuleCard
                key={rule.id}
                rule={rule}
                onAccept={() => void handleAccept(rule.id)}
                onDiscard={() => void handleDiscard(rule.id)}
              />
            ))}
          </Box>
        </>
      )}

      {pending.length === 0 && !loading && (
        <Alert severity="info" sx={{ mb: 2 }}>
          No hay reglas pendientes. Ejecuta un ciclo para analizar el historial.
        </Alert>
      )}

      {/* Historial */}
      {others.length > 0 && (
        <>
          <Divider sx={{ mb: 2 }} />
          <Typography variant="subtitle2" sx={{ mb: 1 }}>
            Historial
          </Typography>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 1, opacity: 0.7 }}>
            {others.map((rule) => (
              <RuleCard key={rule.id} rule={rule} />
            ))}
          </Box>
        </>
      )}
    </Box>
  );
}

// ── RuleCard ───────────────────────────────────────────────────────────────────

interface RuleCardProps {
  rule: PolicyRule;
  onAccept?: () => void;
  onDiscard?: () => void;
}

function RuleCard({ rule, onAccept, onDiscard }: RuleCardProps): React.JSX.Element {
  const isPending = rule.status === "pending";
  return (
    <Card variant="outlined" sx={{ borderRadius: 2 }}>
      <CardContent sx={{ pb: 0 }}>
        <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1 }}>
          {ruleIcon(rule.type)}
          <Box sx={{ flex: 1 }}>
            <Typography variant="body2" fontWeight={500}>
              {rule.description}
            </Typography>
            <Box sx={{ display: "flex", gap: 1, mt: 0.5, flexWrap: "wrap" }}>
              {rule.toolId && (
                <Chip label={rule.toolId} size="small" variant="outlined" />
              )}
              <Chip
                label={statusLabel(rule.status)}
                size="small"
                color={statusColor(rule.status)}
              />
              <Chip
                label={`Éxito: ${(rule.evidence.successRate * 100).toFixed(0)}%`}
                size="small"
                variant="outlined"
              />
              {rule.evidence.feedbackCount > 0 && (
                <Chip
                  label={`${rule.evidence.feedbackCount} valoraciones`}
                  size="small"
                  variant="outlined"
                />
              )}
              <Chip
                label={`${rule.evidence.trajectoryIds.length} usos`}
                size="small"
                variant="outlined"
              />
            </Box>
          </Box>
        </Box>
      </CardContent>
      {isPending && (
        <CardActions sx={{ justifyContent: "flex-end", pt: 0.5 }}>
          <Tooltip title="Descartar regla">
            <IconButton size="small" color="error" onClick={onDiscard}>
              <BlockIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Button
            size="small"
            color="success"
            variant="contained"
            startIcon={<CheckCircleOutlineIcon />}
            onClick={onAccept}
            sx={{ borderRadius: 4 }}
          >
            Aceptar
          </Button>
        </CardActions>
      )}
    </Card>
  );
}
