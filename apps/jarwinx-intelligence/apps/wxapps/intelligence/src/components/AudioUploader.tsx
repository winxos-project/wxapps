// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * `AudioUploader` — carga de audio de reuniones (M6.19).
 *
 * Permite arrastrar y soltar (o seleccionar) un fichero MP3/WAV/M4A para que el
 * agente lo transcriba y resuma con `audio.summarize`. Muestra la barra de
 * progreso de transcripción y el resultado (resumen + action items). La lógica de
 * transcripción se inyecta vía `onSummarize` (la UI no conoce el provider).
 */

import { useState, useCallback, useRef } from "react";
import {
  Box,
  Typography,
  LinearProgress,
  Chip,
  Paper,
  List,
  ListItem,
  ListItemText,
  Alert,
} from "@mui/material";
import GraphicEqIcon from "@mui/icons-material/GraphicEq";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";

export interface AudioSummaryView {
  summary: string;
  actionItems: string[];
  durationSec: number;
  createdTaskIds?: string[];
}

export interface AudioUploaderProps {
  /** Procesa el fichero y devuelve el resumen. */
  onSummarize: (file: File, createTasks: boolean) => Promise<AudioSummaryView>;
  /** Crear tareas por cada action item. Default true. */
  createTasks?: boolean;
  accept?: string;
}

type Phase = "idle" | "transcribing" | "done" | "error";

export function AudioUploader({
  onSummarize,
  createTasks = true,
  accept = "audio/mpeg,audio/wav,audio/mp4,audio/x-m4a",
}: AudioUploaderProps): JSX.Element {
  const [phase, setPhase] = useState<Phase>("idle");
  const [result, setResult] = useState<AudioSummaryView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const process = useCallback(
    async (file: File) => {
      setPhase("transcribing");
      setError(null);
      setResult(null);
      try {
        const r = await onSummarize(file, createTasks);
        setResult(r);
        setPhase("done");
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
        setPhase("error");
      }
    },
    [onSummarize, createTasks],
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragging(false);
      const file = e.dataTransfer.files[0];
      if (file) void process(file);
    },
    [process],
  );

  return (
    <Box role="region" aria-label="Cargar audio de reunión">
      <Paper
        variant="outlined"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        sx={{
          p: 4,
          textAlign: "center",
          cursor: "pointer",
          borderStyle: "dashed",
          borderColor: dragging ? "primary.main" : "divider",
          bgcolor: dragging ? "action.hover" : "transparent",
        }}
      >
        <GraphicEqIcon fontSize="large" color="action" />
        <Typography variant="body1" sx={{ mt: 1 }}>
          Arrastra un audio de reunión o haz clic para seleccionar
        </Typography>
        <Typography variant="caption" color="text.secondary">
          MP3, WAV, M4A — transcripción en español
        </Typography>
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          hidden
          aria-label="Seleccionar fichero de audio"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void process(file);
          }}
        />
      </Paper>

      {phase === "transcribing" && (
        <Box sx={{ mt: 2 }} aria-live="polite">
          <Typography variant="caption">Transcribiendo y resumiendo…</Typography>
          <LinearProgress />
        </Box>
      )}

      {error && (
        <Alert severity="error" sx={{ mt: 2 }}>
          {error}
        </Alert>
      )}

      {result && phase === "done" && (
        <Paper variant="outlined" sx={{ mt: 2, p: 2 }} aria-live="polite">
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
            <CheckCircleIcon color="success" fontSize="small" />
            <Typography variant="subtitle2">
              Resumen ({Math.round(result.durationSec / 60)} min)
            </Typography>
            {result.createdTaskIds && result.createdTaskIds.length > 0 && (
              <Chip size="small" label={`${result.createdTaskIds.length} tareas creadas`} />
            )}
          </Box>
          <Typography variant="body2" sx={{ mb: 1 }}>
            {result.summary}
          </Typography>
          {result.actionItems.length > 0 && (
            <>
              <Typography variant="caption" color="text.secondary">
                Action items
              </Typography>
              <List dense>
                {result.actionItems.map((item, i) => (
                  <ListItem key={i} disablePadding>
                    <ListItemText primary={`• ${item}`} />
                  </ListItem>
                ))}
              </List>
            </>
          )}
        </Paper>
      )}
    </Box>
  );
}

export default AudioUploader;
