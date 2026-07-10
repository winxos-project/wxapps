// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
// jarwinx-flow App — Editor visual de recetas .jxf (ADR-0027)

import { useState, useCallback, useEffect } from "react";
import { executeRecipe } from "./engine/FlowEngine.ts";
import {
  Stack, Box, Typography, List, ListItemButton, ListItemText,
  Chip, Button, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField, Switch,
  FormControlLabel, Divider, Alert,
} from "@mui/material";
import type { Recipe, RecipeRun } from "./types.ts";

// ── Sample built-in recipes ───────────────────────────────────────────────

const BUILTIN_RECIPES: Recipe[] = [
  {
    id: "daily-backup",
    name: "Backup diario de documentos",
    description: "Copia ~/Documents a ~/Backups cada día a las 9:00",
    version: 1,
    enabled: true,
    trigger: { type: "cron", schedule: "0 9 * * *" },
    tags: ["backup", "daily"],
    steps: [
      { id: "s1", name: "Crear carpeta backup", action: { type: "shell", command: "mkdir -p ~/Backups/$(date +%Y%m%d)" } },
      { id: "s2", name: "Copiar documentos", action: { type: "shell", command: "rsync -a ~/Documents/ ~/Backups/$(date +%Y%m%d)/" } },
      { id: "s3", name: "Notificar", action: { type: "notify", title: "Backup completado", body: "Documentos copiados a ~/Backups" } },
    ],
    createdAt: "2026-06-05T00:00:00Z",
    updatedAt: "2026-06-05T00:00:00Z",
  },
  {
    id: "temp-cleanup",
    name: "Limpieza de temporales",
    description: "Elimina archivos temporales cada lunes a las 02:00",
    version: 1,
    enabled: true,
    trigger: { type: "cron", schedule: "0 2 * * 1" },
    tags: ["cleanup", "weekly"],
    steps: [
      { id: "s1", name: "Limpiar /tmp", action: { type: "shell", command: "find /tmp -type f -mtime +7 -delete" } },
      { id: "s2", name: "Limpiar cache bun", action: { type: "shell", command: "bun pm cache rm" } },
    ],
    createdAt: "2026-06-05T00:00:00Z",
    updatedAt: "2026-06-05T00:00:00Z",
  },
  {
    id: "network-notify",
    name: "Notificar red conectada",
    description: "Notifica cuando se conecta a una red",
    version: 1,
    enabled: false,
    trigger: { type: "event", event: "network.connected" },
    tags: ["network"],
    steps: [
      { id: "s1", name: "Notificar", action: { type: "notify", title: "Red conectada", body: "{{event.ssid}}" } },
    ],
    createdAt: "2026-06-05T00:00:00Z",
    updatedAt: "2026-06-05T00:00:00Z",
  },
  {
    id: "sync-files",
    name: "Sincronizar con servidor",
    description: "rsync a servidor remoto vía SSH cada hora",
    version: 1,
    enabled: false,
    trigger: { type: "cron", schedule: "0 * * * *" },
    tags: ["sync", "remote"],
    steps: [
      { id: "s1", name: "Sync via rsync", action: { type: "shell", command: "rsync -az ~/Projects/ user@server:/backup/projects/" } },
    ],
    createdAt: "2026-06-05T00:00:00Z",
    updatedAt: "2026-06-05T00:00:00Z",
  },
];

// ── App component ─────────────────────────────────────────────────────────

export default function FlowApp(): JSX.Element {
  const [recipes, setRecipes] = useState<Recipe[]>(BUILTIN_RECIPES);
  const [selected, setSelected] = useState<Recipe | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [newRecipeOpen, setNewRecipeOpen] = useState(false);
  const [runs, setRuns] = useState<RecipeRun[]>([]);
  const [running, setRunning] = useState<string | null>(null);

  // Request Notification permission on mount (needed for notify actions)
  useEffect(() => {
    if (typeof Notification !== "undefined" && Notification.permission === "default") {
      void Notification.requestPermission();
    }
  }, []);

  const toggleEnabled = (id: string) => {
    setRecipes(rs => rs.map(r => r.id === id ? { ...r, enabled: !r.enabled } : r));
  };

  const runRecipe = useCallback(async (recipe: Recipe) => {
    setRunning(recipe.id);

    await executeRecipe(recipe, (snapshot) => {
      setRuns((rs) => {
        const idx = rs.findIndex((r) => r.runId === snapshot.runId);
        if (idx >= 0) {
          const next = [...rs];
          next[idx] = snapshot;
          return next;
        }
        return [snapshot, ...rs];
      });
    });

    setRunning(null);
  }, []);

  const triggerLabel = (recipe: Recipe): string => {
    if (recipe.trigger.type === "cron") return `⏰ ${(recipe.trigger as { schedule: string }).schedule}`;
    if (recipe.trigger.type === "event") return `⚡ ${(recipe.trigger as { event: string }).event}`;
    if (recipe.trigger.type === "webhook") return `🔗 webhook`;
    return "▶ manual";
  };

  return (
    <Stack sx={{ height: "100vh", bgcolor: "background.default" }}>
      {/* Header */}
      <Box sx={{ px: 3, py: 2, borderBottom: "1px solid rgba(255,255,255,0.08)", display: "flex", alignItems: "center" }}>
        <Typography variant="h5" fontWeight={700}>⚡ JarWinX Flow</Typography>
        <Box flex={1} />
        <Button variant="contained" size="small" onClick={() => setNewRecipeOpen(true)}>
          + Nueva receta
        </Button>
      </Box>

      <Stack direction="row" flex={1} sx={{ overflow: "hidden" }}>
        {/* Recipe list */}
        <Box sx={{ width: 320, borderRight: "1px solid rgba(255,255,255,0.08)", overflow: "auto" }}>
          <List dense>
            {recipes.map(recipe => (
              <ListItemButton
                key={recipe.id}
                selected={selected?.id === recipe.id}
                onClick={() => setSelected(recipe)}
                sx={{ borderBottom: "1px solid rgba(255,255,255,0.04)" }}
              >
                <ListItemText
                  primary={
                    <Stack direction="row" alignItems="center" spacing={1}>
                      <Typography variant="body2" fontWeight={600}>{recipe.name}</Typography>
                      {recipe.enabled ? <Chip label="activa" size="small" color="success" variant="outlined" /> :
                       <Chip label="pausada" size="small" color="default" variant="outlined" />}
                    </Stack>
                  }
                  secondary={
                    <Stack spacing={0.5} sx={{ mt: 0.5 }}>
                      <Typography variant="caption" color="text.secondary">{triggerLabel(recipe)}</Typography>
                      <Stack direction="row" spacing={0.5} flexWrap="wrap">
                        {recipe.tags?.map(t => <Chip key={t} label={t} size="small" sx={{ height: 16, fontSize: 10 }} />)}
                      </Stack>
                    </Stack>
                  }
                />
              </ListItemButton>
            ))}
          </List>
        </Box>

        {/* Detail panel */}
        <Box flex={1} sx={{ overflow: "auto", p: 3 }}>
          {selected ? (
            <Stack spacing={3}>
              <Stack direction="row" alignItems="flex-start" spacing={2}>
                <Stack flex={1}>
                  <Typography variant="h6">{selected.name}</Typography>
                  <Typography variant="body2" color="text.secondary">{selected.description}</Typography>
                </Stack>
                <Button variant="outlined" size="small" onClick={() => setEditOpen(true)}>Editar</Button>
                <Button
                  variant="contained"
                  size="small"
                  onClick={() => runRecipe(selected)}
                  disabled={running === selected.id}
                >
                  {running === selected.id ? "Ejecutando..." : "▶ Ejecutar"}
                </Button>
                <FormControlLabel
                  control={<Switch checked={selected.enabled} onChange={() => toggleEnabled(selected.id)} size="small" />}
                  label="Activa"
                />
              </Stack>

              <Divider />

              <Box>
                <Typography variant="subtitle2" gutterBottom>Trigger</Typography>
                <Alert severity="info" sx={{ py: 0.5 }}>{triggerLabel(selected)}</Alert>
              </Box>

              <Box>
                <Typography variant="subtitle2" gutterBottom>Pasos ({selected.steps.length})</Typography>
                <Stack spacing={1}>
                  {selected.steps.map((step, i) => {
                    const lastRun = runs.find(r => r.recipeId === selected.id);
                    const stepResult = lastRun?.stepResults.find(sr => sr.stepId === step.id);
                    return (
                      <Box key={step.id} sx={{ p: 1.5, borderRadius: 1, border: "1px solid rgba(255,255,255,0.08)", background: "rgba(255,255,255,0.02)" }}>
                        <Stack direction="row" alignItems="center" spacing={1}>
                          <Typography variant="caption" color="text.secondary" sx={{ minWidth: 20 }}>{i+1}.</Typography>
                          <Typography variant="body2" flex={1}>{step.name}</Typography>
                          <Chip label={step.action.type} size="small" variant="outlined" />
                          {stepResult && (
                            <Chip
                              label={stepResult.status}
                              size="small"
                              color={stepResult.status === "success" ? "success" : stepResult.status === "error" ? "error" : "default"}
                            />
                          )}
                        </Stack>
                        <Typography variant="caption" sx={{ fontFamily: "monospace", color: "text.secondary", display: "block", mt: 0.5 }}>
                          {step.action.type === "shell" ? (step.action as { command: string }).command :
                           step.action.type === "notify" ? `🔔 ${(step.action as { title: string }).title}` :
                           step.action.type === "http" ? `${(step.action as { method: string; url: string }).method} ${(step.action as { url: string }).url}` :
                           JSON.stringify(step.action).slice(0, 80)}
                        </Typography>
                      </Box>
                    );
                  })}
                </Stack>
              </Box>

              {runs.filter(r => r.recipeId === selected.id).length > 0 && (
                <Box>
                  <Typography variant="subtitle2" gutterBottom>Historial de ejecuciones</Typography>
                  <Stack spacing={0.5}>
                    {runs.filter(r => r.recipeId === selected.id).slice(0, 5).map(run => (
                      <Stack key={run.runId} direction="row" alignItems="center" spacing={1} sx={{ py: 0.5, borderBottom: "1px solid rgba(255,255,255,0.04)" }}>
                        <Chip label={run.status} size="small" color={run.status === "success" ? "success" : run.status === "error" ? "error" : "default"} />
                        <Typography variant="caption" color="text.secondary">{new Date(run.startedAt).toLocaleString()}</Typography>
                        {run.finishedAt && (
                          <Typography variant="caption" color="text.secondary">
                            ({Math.round((new Date(run.finishedAt).getTime() - new Date(run.startedAt).getTime()))}ms)
                          </Typography>
                        )}
                      </Stack>
                    ))}
                  </Stack>
                </Box>
              )}
            </Stack>
          ) : (
            <Box sx={{ textAlign: "center", pt: 8 }}>
              <Typography variant="h6" color="text.secondary">⚡ Selecciona una receta</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                O crea una nueva con el botón de arriba.
              </Typography>
            </Box>
          )}
        </Box>
      </Stack>

      {/* New recipe dialog */}
      <Dialog open={newRecipeOpen} onClose={() => setNewRecipeOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Nueva receta</DialogTitle>
        <DialogContent>
          <Alert severity="info" sx={{ mb: 2 }}>
            El editor visual completo está en desarrollo (M1 ADR-0027). Por ahora puedes crear recetas en YAML/JSON.
          </Alert>
          <TextField label="Nombre" size="small" fullWidth sx={{ mb: 2 }} />
          <TextField label="Descripción" size="small" fullWidth sx={{ mb: 2 }} />
          <TextField
            label="Trigger (tipo)"
            size="small"
            fullWidth
            select
            SelectProps={{ native: true }}
            sx={{ mb: 2 }}
          >
            <option value="cron">⏰ Cron</option>
            <option value="event">⚡ Evento</option>
            <option value="webhook">🔗 Webhook</option>
            <option value="manual">▶ Manual</option>
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setNewRecipeOpen(false)}>Cancelar</Button>
          <Button variant="contained" onClick={() => setNewRecipeOpen(false)}>Crear</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
