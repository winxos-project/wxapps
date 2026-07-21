// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors
//
// LearningReview — revisión HUMANA del autoaprendizaje (ADR-0092 §8.3).
//
// El shell (jarwinx-shell) redacta en reposo borradores de categorías AIML (LLM
// local + RAG) para las frases que el AIML no resuelve. NUNCA se aplican solos:
// aquí el humano los LEE y decide Aprobar / Editar / Rechazar. Habla con el shell
// por el broker AKI (`ipc.connect` -> jarwinx -> aiml.drafts/draft_*).

import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogContent, DialogTitle,
  IconButton, Stack, TextField, Tooltip, Typography,
} from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";
import CloseIcon from "@mui/icons-material/Close";
import RefreshIcon from "@mui/icons-material/Refresh";
import SchoolIcon from "@mui/icons-material/School";
import { createAkiBridge } from "@winx/aki";
import type { AkiBridge } from "@winx/aki";
import { useCallback, useEffect, useState } from "react";

interface Draft {
  id: string;
  pattern: string;
  template: string;
  count: number;
  samples: string[];
  status: string;
}

async function shell(aki: AkiBridge, method: string, params: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await aki.invoke("ipc.connect", { socket: "jarwinx", method, params });
  if (typeof res["error"] === "string") throw new Error(res["error"] as string);
  return res as Record<string, unknown>;
}

/** Hook: nº de borradores pendientes (para el badge del cabecero). Poll 5 s. */
export function usePendingDraftCount(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    let aki: AkiBridge | null = null;
    const tick = async () => {
      try {
        if (!aki) aki = await createAkiBridge();
        const r = await shell(aki, "aiml.drafts", { status: "pending" });
        const drafts = Array.isArray(r["drafts"]) ? (r["drafts"] as Draft[]) : [];
        if (alive) setN(drafts.length);
      } catch {
        /* shell sin drafter o no disponible → 0 */
      }
    };
    void tick();
    const h = setInterval(() => void tick(), 5000);
    return () => { alive = false; clearInterval(h); };
  }, []);
  return n;
}

export function LearningReview({ open, onClose }: { open: boolean; onClose: () => void }): JSX.Element {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [edits, setEdits] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const aki = await createAkiBridge();
      const r = await shell(aki, "aiml.drafts", { status: "pending" });
      setDrafts(Array.isArray(r["drafts"]) ? (r["drafts"] as Draft[]) : []);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "No se pudo consultar el shell (¿drafter activo?).");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (open) void load(); }, [open, load]);

  const act = useCallback(async (method: string, params: Record<string, unknown>) => {
    try {
      const aki = await createAkiBridge();
      await shell(aki, method, params);
      await load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Acción fallida.");
    }
  }, [load]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Stack direction="row" alignItems="center" spacing={1}>
          <SchoolIcon color="primary" />
          <Typography variant="h6" sx={{ flex: 1 }}>Aprendizaje — aprobaciones pendientes</Typography>
          <Chip size="small" label={`${drafts.length} pendiente(s)`} color={drafts.length ? "warning" : "default"} />
          <Tooltip title="Refrescar"><IconButton onClick={() => void load()}><RefreshIcon /></IconButton></Tooltip>
          <IconButton onClick={onClose}><CloseIcon /></IconButton>
        </Stack>
      </DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          JarWinX propuso estas respuestas para frases que aún no sabía contestar. Nada se
          aplica sin tu aprobación. Al aprobar, la respuesta pasa a ser instantánea (offline).
        </Typography>
        {err && <Alert severity="warning" sx={{ mb: 2 }}>{err}</Alert>}
        {loading && <Box sx={{ textAlign: "center", py: 3 }}><CircularProgress size={28} /></Box>}
        {!loading && drafts.length === 0 && !err && (
          <Alert severity="success">No hay nada pendiente de revisar. JarWinX está al día.</Alert>
        )}
        <Stack spacing={2}>
          {drafts.map((d) => (
            <Box key={d.id} sx={{ border: "1px solid", borderColor: "divider", borderRadius: 2, p: 2 }}>
              <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 1 }}>
                <Typography variant="subtitle2" sx={{ flex: 1 }}>Patrón: <b>{d.pattern}</b></Typography>
                <Chip size="small" label={`visto ${d.count}×`} variant="outlined" />
              </Stack>
              {d.samples?.length > 0 && (
                <Typography variant="caption" color="text.secondary">
                  Ejemplos: {d.samples.slice(0, 3).join(" · ")}
                </Typography>
              )}
              <TextField
                fullWidth multiline minRows={2} size="small" sx={{ mt: 1 }}
                label="Respuesta propuesta (editable)"
                value={edits[d.id] ?? d.template}
                onChange={(e) => setEdits((p) => ({ ...p, [d.id]: e.target.value }))}
              />
              <Stack direction="row" spacing={1} sx={{ mt: 1 }} justifyContent="flex-end">
                {edits[d.id] !== undefined && edits[d.id] !== d.template && (
                  <Button size="small" onClick={() => void act("aiml.draft_edit", { id: d.id, template: edits[d.id] })}>
                    Guardar edición
                  </Button>
                )}
                <Button size="small" color="error" startIcon={<CloseIcon />}
                  onClick={() => void act("aiml.draft_reject", { id: d.id })}>Rechazar</Button>
                <Button size="small" variant="contained" color="success" startIcon={<CheckIcon />}
                  onClick={() => void act("aiml.draft_approve", { id: d.id })}>Aprobar</Button>
              </Stack>
            </Box>
          ))}
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
