// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * `DocumentUploader` — componente de carga y extracción de documentos (M4.15).
 *
 * Permite al usuario arrastrar y soltar (o seleccionar) un PDF o imagen para
 * que el agente lo procese con `document.extract`. Muestra el estado del
 * pipeline y el resultado de la extracción (texto, campos estructurados,
 * chunks indexados).
 */

import { useState, useCallback, useRef } from "react";
import {
  Box,
  Typography,
  LinearProgress,
  Chip,
  Paper,
  IconButton,
  Tooltip,
  Alert,
  Collapse,
} from "@mui/material";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import type { DocumentExtraction } from "../agent/tools/builtin/document";

// ── Props ─────────────────────────────────────────────────────────────────────

export interface DocumentUploaderProps {
  /**
   * Callback invocado cuando el usuario selecciona un fichero.
   * El componente pasa el File y espera una Promise con el resultado.
   */
  onExtract: (file: File) => Promise<DocumentExtraction>;
  /** Si mostrar el panel de extracción tras procesar. Default: true. */
  showResult?: boolean;
  /** Tipos de archivo aceptados. Default: "application/pdf,image/*". */
  accept?: string;
}

// ── Estado interno ────────────────────────────────────────────────────────────

type UploadState =
  | { status: "idle" }
  | { status: "loading"; filename: string }
  | { status: "done"; result: DocumentExtraction }
  | { status: "error"; message: string };

// ── Componente ────────────────────────────────────────────────────────────────

export function DocumentUploader({
  onExtract,
  showResult = true,
  accept = "application/pdf,image/*",
}: DocumentUploaderProps) {
  const [uploadState, setUploadState] = useState<UploadState>({ status: "idle" });
  const [dragOver, setDragOver] = useState(false);
  const [expandResult, setExpandResult] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const processFile = useCallback(
    async (file: File) => {
      setUploadState({ status: "loading", filename: file.name });
      try {
        const result = await onExtract(file);
        setUploadState({ status: "done", result });
        setExpandResult(true);
      } catch (err) {
        setUploadState({
          status: "error",
          message:
            err instanceof Error
              ? err.message
              : "Error desconocido al extraer el documento.",
        });
      }
    },
    [onExtract]
  );

  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) void processFile(file);
  }

  function handleFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) void processFile(file);
    // Reset para permitir subir el mismo archivo de nuevo
    if (inputRef.current) inputRef.current.value = "";
  }

  function handleClick() {
    inputRef.current?.click();
  }

  return (
    <Box>
      {/* Zona de drop */}
      <Paper
        variant="outlined"
        onClick={handleClick}
        onDrop={handleDrop}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        sx={{
          p: 3,
          cursor: "pointer",
          textAlign: "center",
          borderStyle: "dashed",
          borderColor: dragOver ? "primary.main" : "divider",
          background: dragOver ? "rgba(90,110,255,0.08)" : "transparent",
          transition: "all 0.2s",
          "&:hover": { borderColor: "primary.light" },
        }}
        aria-label="Zona de carga de documentos"
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === "Enter" && handleClick()}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          style={{ display: "none" }}
          onChange={handleFileInput}
          aria-label="Seleccionar archivo"
        />
        <UploadFileIcon sx={{ fontSize: 40, color: "text.secondary", mb: 1 }} />
        <Typography variant="body1" color="text.secondary">
          Arrastra un PDF o imagen aquí, o{" "}
          <Typography component="span" color="primary.main" sx={{ fontWeight: 600 }}>
            selecciona un archivo
          </Typography>
        </Typography>
        <Typography variant="caption" color="text.disabled">
          Admite PDF y JPG/PNG — el agente extrae texto, NIF, totales y fechas
        </Typography>
      </Paper>

      {/* Estado de carga */}
      {uploadState.status === "loading" && (
        <Box sx={{ mt: 2 }}>
          <Typography variant="body2" color="text.secondary" gutterBottom>
            Procesando «{uploadState.filename}»…
          </Typography>
          <LinearProgress />
        </Box>
      )}

      {/* Error */}
      {uploadState.status === "error" && (
        <Alert
          severity="error"
          icon={<ErrorOutlineIcon />}
          sx={{ mt: 2 }}
          onClose={() => setUploadState({ status: "idle" })}
        >
          {uploadState.message}
        </Alert>
      )}

      {/* Resultado */}
      {showResult && uploadState.status === "done" && (
        <Box sx={{ mt: 2 }}>
          <Paper
            variant="outlined"
            sx={{ p: 2, borderColor: "success.dark" }}
          >
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <CheckCircleIcon color="success" fontSize="small" />
                <Typography variant="body2" fontWeight={600}>
                  {uploadState.result.filename}
                </Typography>
                <Chip
                  label={`${uploadState.result.totalPages} página${uploadState.result.totalPages !== 1 ? "s" : ""}`}
                  size="small"
                  variant="outlined"
                />
                {uploadState.result.chunksIndexed > 0 && (
                  <Chip
                    label={`${uploadState.result.chunksIndexed} chunks VecDB`}
                    size="small"
                    color="primary"
                    variant="outlined"
                  />
                )}
              </Box>
              <Tooltip title={expandResult ? "Colapsar" : "Ver detalle"}>
                <IconButton
                  size="small"
                  onClick={() => setExpandResult((v) => !v)}
                  aria-label={expandResult ? "Colapsar resultado" : "Ver resultado"}
                >
                  {expandResult ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                </IconButton>
              </Tooltip>
            </Box>

            <Collapse in={expandResult}>
              <Box sx={{ mt: 2 }}>
                {/* Campos estructurados */}
                {uploadState.result.structured &&
                  Object.keys(uploadState.result.structured).length > 0 && (
                    <Box sx={{ mb: 2 }}>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        display="block"
                        gutterBottom
                      >
                        Campos detectados
                      </Typography>
                      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                        {Object.entries(uploadState.result.structured).map(
                          ([k, v]) =>
                            v !== undefined && (
                              <Chip
                                key={k}
                                label={`${k}: ${String(v)}`}
                                size="small"
                                variant="outlined"
                                color="info"
                              />
                            )
                        )}
                      </Box>
                    </Box>
                  )}

                {/* Vista previa del texto */}
                <Typography
                  variant="caption"
                  color="text.secondary"
                  display="block"
                  gutterBottom
                >
                  Vista previa del texto
                </Typography>
                <Box
                  component="pre"
                  sx={{
                    fontSize: "0.75rem",
                    fontFamily: "monospace",
                    background: "rgba(255,255,255,0.04)",
                    p: 1.5,
                    borderRadius: 1,
                    maxHeight: 200,
                    overflow: "auto",
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word",
                  }}
                >
                  {uploadState.result.fullText.slice(0, 1000)}
                  {uploadState.result.fullText.length > 1000 && "\n… (truncado)"}
                </Box>
              </Box>
            </Collapse>
          </Paper>
        </Box>
      )}
    </Box>
  );
}

export default DocumentUploader;
