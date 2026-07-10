// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * TasksKanbanView — Vista Kanban de tareas empresariales (M5.4 §5.19).
 *
 * Muestra las tareas del TaskStore agrupadas en columnas de estado.
 * El filtro "por agente / manual" distingue tareas iniciadas autónomamente.
 * El drag-and-drop (@dnd-kit, marcado 🟡 en el roadmap) se añadirá en M6+.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Chip from "@mui/material/Chip";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import CardActions from "@mui/material/CardActions";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import LinearProgress from "@mui/material/LinearProgress";
import Alert from "@mui/material/Alert";
import CheckIcon from "@mui/icons-material/Check";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import PauseIcon from "@mui/icons-material/Pause";
import CancelIcon from "@mui/icons-material/Cancel";

import type { Task, TaskState, TaskStore } from "../agent/stores/TaskStore";

// ── Columnas Kanban ────────────────────────────────────────────────────────────

const COLUMNS: Array<{ state: TaskState; label: string; color: string }> = [
  { state: "planning", label: "Planificando", color: "#7c3aed" },
  { state: "active", label: "En curso", color: "#0284c7" },
  { state: "paused", label: "En pausa", color: "#d97706" },
  { state: "completed", label: "Completada", color: "#16a34a" },
  { state: "abandoned", label: "Abandonada", color: "#9ca3af" },
];

// ── Labels de tipo empresarial ────────────────────────────────────────────────

function typeLabel(type: Task["type"]): string {
  const map: Record<Task["type"], string> = {
    generic: "General",
    InvoiceReview: "Factura",
    ContractRenewal: "Contrato",
    ReportGeneration: "Informe",
    ClientFollowUp: "CRM",
    EmailApproval: "Email",
  };
  return map[type] ?? type;
}

function typeColor(
  type: Task["type"]
): "default" | "primary" | "secondary" | "warning" | "info" | "success" | "error" {
  const map: Record<Task["type"], ReturnType<typeof typeColor>> = {
    generic: "default",
    InvoiceReview: "warning",
    ContractRenewal: "info",
    ReportGeneration: "secondary",
    ClientFollowUp: "primary",
    EmailApproval: "success",
  };
  return map[type] ?? "default";
}

// ── Props ──────────────────────────────────────────────────────────────────────

export interface TasksKanbanViewProps {
  taskStore: TaskStore;
}

type AssigneeFilter = "all" | "agent" | "user";

// ── Componente principal ───────────────────────────────────────────────────────

export function TasksKanbanView({
  taskStore,
}: TasksKanbanViewProps): React.JSX.Element {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [assigneeFilter, setAssigneeFilter] = useState<AssigneeFilter>("all");

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const all = await taskStore.list();
      setTasks(all);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error cargando tareas");
    } finally {
      setLoading(false);
    }
  }, [taskStore]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const handleMove = useCallback(
    async (id: string, state: TaskState) => {
      try {
        await taskStore.move(id, state);
        await loadTasks();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error moviendo tarea");
      }
    },
    [taskStore, loadTasks]
  );

  const filteredTasks = useMemo(() => {
    if (assigneeFilter === "all") return tasks;
    return tasks.filter((t) => t.assignee === assigneeFilter);
  }, [tasks, assigneeFilter]);

  const tasksByState = useMemo(() => {
    const map = new Map<TaskState, Task[]>();
    for (const col of COLUMNS) {
      map.set(col.state, []);
    }
    for (const t of filteredTasks) {
      const bucket = map.get(t.state);
      if (bucket) bucket.push(t);
    }
    return map;
  }, [filteredTasks]);

  return (
    <Box sx={{ p: 2 }}>
      {/* Cabecera */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 2 }}>
        <Typography variant="h6" fontWeight={600}>
          Tareas
        </Typography>
        <ToggleButtonGroup
          value={assigneeFilter}
          exclusive
          size="small"
          onChange={(_, v: AssigneeFilter | null) => {
            if (v !== null) setAssigneeFilter(v);
          }}
        >
          <ToggleButton value="all">Todas</ToggleButton>
          <ToggleButton value="agent">Agente</ToggleButton>
          <ToggleButton value="user">Manual</ToggleButton>
        </ToggleButtonGroup>
        <Box sx={{ flex: 1 }} />
        <Chip label={`${filteredTasks.length} tareas`} size="small" />
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {loading && <LinearProgress sx={{ mb: 1 }} />}

      {/* Board */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: `repeat(${COLUMNS.length}, minmax(200px, 1fr))`,
          gap: 2,
          overflowX: "auto",
          pb: 1,
        }}
      >
        {COLUMNS.map((col) => {
          const colTasks = tasksByState.get(col.state) ?? [];
          return (
            <Box key={col.state}>
              {/* Encabezado de columna */}
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 1,
                  mb: 1,
                  px: 1,
                }}
              >
                <Box
                  sx={{
                    width: 8,
                    height: 8,
                    borderRadius: "50%",
                    bgcolor: col.color,
                  }}
                />
                <Typography variant="caption" fontWeight={600} noWrap>
                  {col.label}
                </Typography>
                <Chip label={colTasks.length} size="small" sx={{ ml: "auto" }} />
              </Box>

              {/* Tarjetas */}
              <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                {colTasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    onMove={(state) => void handleMove(task.id, state)}
                  />
                ))}
                {colTasks.length === 0 && (
                  <Box
                    sx={{
                      border: "1px dashed",
                      borderColor: "divider",
                      borderRadius: 2,
                      p: 1.5,
                      textAlign: "center",
                    }}
                  >
                    <Typography variant="caption" color="text.disabled">
                      Sin tareas
                    </Typography>
                  </Box>
                )}
              </Box>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

// ── TaskCard ───────────────────────────────────────────────────────────────────

interface TaskCardProps {
  task: Task;
  onMove: (state: TaskState) => void;
}

function TaskCard({ task, onMove }: TaskCardProps): React.JSX.Element {
  const isActive = task.state === "active";
  const isPaused = task.state === "paused";
  const isPlanning = task.state === "planning";
  const isDone = task.state === "completed" || task.state === "abandoned";

  return (
    <Card
      variant="outlined"
      sx={{
        borderRadius: 2,
        opacity: isDone ? 0.65 : 1,
        transition: "opacity 0.2s",
      }}
    >
      <CardContent sx={{ pb: "4px !important" }}>
        <Typography variant="body2" fontWeight={500} sx={{ mb: 0.5 }}>
          {task.title}
        </Typography>
        <Box sx={{ display: "flex", gap: 0.5, flexWrap: "wrap" }}>
          <Chip
            label={typeLabel(task.type)}
            size="small"
            color={typeColor(task.type)}
            variant="outlined"
          />
          <Chip
            label={task.assignee === "agent" ? "Agente" : task.assignee === "user" ? "Manual" : "—"}
            size="small"
            variant="outlined"
          />
          {task.dueAt && (
            <Chip
              label={new Date(task.dueAt).toLocaleDateString("es-ES")}
              size="small"
              variant="outlined"
              color={new Date(task.dueAt) < new Date() ? "error" : "default"}
            />
          )}
        </Box>
      </CardContent>
      {!isDone && (
        <CardActions sx={{ pt: 0, justifyContent: "flex-end" }}>
          {isPlanning && (
            <Tooltip title="Iniciar">
              <IconButton size="small" onClick={() => onMove("active")}>
                <PlayArrowIcon fontSize="small" color="primary" />
              </IconButton>
            </Tooltip>
          )}
          {isActive && (
            <Tooltip title="Pausar">
              <IconButton size="small" onClick={() => onMove("paused")}>
                <PauseIcon fontSize="small" color="warning" />
              </IconButton>
            </Tooltip>
          )}
          {isPaused && (
            <Tooltip title="Reanudar">
              <IconButton size="small" onClick={() => onMove("active")}>
                <PlayArrowIcon fontSize="small" color="primary" />
              </IconButton>
            </Tooltip>
          )}
          {(isActive || isPaused) && (
            <Tooltip title="Completar">
              <IconButton size="small" onClick={() => onMove("completed")}>
                <CheckIcon fontSize="small" color="success" />
              </IconButton>
            </Tooltip>
          )}
          <Tooltip title="Abandonar">
            <IconButton size="small" onClick={() => onMove("abandoned")}>
              <CancelIcon fontSize="small" color="error" />
            </IconButton>
          </Tooltip>
        </CardActions>
      )}
    </Card>
  );
}
