// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import React, { useState, useRef, useEffect } from "react";
import {
  Box,
  TextField,
  IconButton,
  Typography,
  Paper,
  CircularProgress,
  Collapse,
  Chip,
  Tooltip,
} from "@mui/material";
import SendIcon from "@mui/icons-material/Send";
import SmartToyIcon from "@mui/icons-material/SmartToy";
import PersonIcon from "@mui/icons-material/Person";
import PsychologyIcon from "@mui/icons-material/Psychology";
import BuildIcon from "@mui/icons-material/Build";
import VisibilityIcon from "@mui/icons-material/Visibility";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import LogoutIcon from "@mui/icons-material/Logout";
import ThumbUpOutlinedIcon from "@mui/icons-material/ThumbUpOutlined";
import ThumbUpIcon from "@mui/icons-material/ThumbUp";
import ThumbDownOutlinedIcon from "@mui/icons-material/ThumbDownOutlined";
import ThumbDownIcon from "@mui/icons-material/ThumbDown";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import VolumeUpIcon from "@mui/icons-material/VolumeUp";
import VolumeOffIcon from "@mui/icons-material/VolumeOff";
import type { AgentHandle, ChatMessage, ReActStep } from "../hooks/useAgent";

interface ChatViewProps {
  agent: AgentHandle;
  /** Callback de cierre de sesión. Sólo presente en modo web. */
  onLogout?: () => Promise<void>;
}

interface EngineStatus {
  ready: boolean;
  llmReachable: boolean;
  model: string | null;
}

/**
 * Estado OPERATIVO del motor IA (misma verdad que el Control Center: `ai.status`).
 * Así Intelligence muestra al ABRIR si el LLM está activo y QUÉ modelo hay cargado
 * de verdad (no el elegido por defecto), y se mantiene consistente con el orbe y el
 * centro de control. En modo web (sin puente nativo) devuelve null (se usa el
 * fallback estático).
 */
function useEngineStatus(): EngineStatus | null {
  const [engine, setEngine] = useState<EngineStatus | null>(null);
  useEffect(() => {
    const bridge = (globalThis as Record<string, unknown>)["__winxBridge"] as
      | { call?: (m: string, p?: unknown) => Promise<unknown> } | undefined;
    if (!bridge?.call) return;
    let alive = true;
    const tick = (): void => {
      void bridge.call!("ai.status", {})
        .then((s) => { if (alive) setEngine(s as EngineStatus); })
        .catch(() => {});
    };
    tick();
    const id = setInterval(tick, 3000);
    return () => { alive = false; clearInterval(id); };
  }, []);
  return engine;
}

/** Etiqueta legible del modelo cargado (qwen2.5-1.5b-instruct-q4_k_m → qwen2.5 1.5b). */
function prettyModel(id: string | null): string {
  if (!id) return "";
  const m = id.toLowerCase().match(/([a-z.]+[0-9.]*)[-_](\d+\.?\d*b)/);
  return m ? `${m[1]} ${m[2]}` : id.replace(/\.gguf$/, "");
}

// ── Subcomponente: cadena de razonamiento ─────────────────────────────────────

interface ReasoningTrailProps {
  steps: ReActStep[];
}

function ReasoningTrail({ steps }: ReasoningTrailProps): React.ReactElement | null {
  const [expanded, setExpanded] = useState(false);

  if (steps.length === 0) return null;

  return (
    <Box sx={{ mb: 0.5 }}>
      <Box
        onClick={() => setExpanded((v) => !v)}
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 0.5,
          cursor: "pointer",
          color: "text.secondary",
          userSelect: "none",
          "&:hover": { color: "text.primary" },
        }}
      >
        <PsychologyIcon sx={{ fontSize: 14 }} />
        <Typography variant="caption" fontWeight={500}>
          {steps.length} paso{steps.length !== 1 ? "s" : ""} de razonamiento
        </Typography>
        {expanded ? (
          <ExpandLessIcon sx={{ fontSize: 14 }} />
        ) : (
          <ExpandMoreIcon sx={{ fontSize: 14 }} />
        )}
      </Box>

      <Collapse in={expanded}>
        <Box
          sx={{
            mt: 0.5,
            pl: 1,
            borderLeft: 2,
            borderColor: "divider",
            display: "flex",
            flexDirection: "column",
            gap: 0.75,
          }}
        >
          {steps.map((step, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: steps are positional and stable
            <Box key={i} sx={{ display: "flex", flexDirection: "column", gap: 0.3 }}>
              {step.thought && (
                <Box sx={{ display: "flex", gap: 0.5, alignItems: "flex-start" }}>
                  <PsychologyIcon sx={{ fontSize: 12, color: "primary.main", mt: 0.3 }} />
                  <Typography variant="caption" color="text.secondary" sx={{ fontStyle: "italic" }}>
                    {step.thought}
                  </Typography>
                </Box>
              )}
              {step.action && (
                <Box sx={{ display: "flex", gap: 0.5, alignItems: "center", flexWrap: "wrap" }}>
                  <BuildIcon sx={{ fontSize: 12, color: "secondary.main" }} />
                  <Chip
                    label={step.action}
                    size="small"
                    color="secondary"
                    sx={{ fontSize: "0.6rem", height: 18 }}
                  />
                  {step.actionInput && (
                    <Typography
                      variant="caption"
                      sx={{ fontFamily: "monospace", fontSize: "0.65rem", color: "text.disabled" }}
                    >
                      {JSON.stringify(step.actionInput).slice(0, 60)}
                    </Typography>
                  )}
                </Box>
              )}
              {step.observation !== undefined && (
                <Box sx={{ display: "flex", gap: 0.5, alignItems: "flex-start" }}>
                  {step.observationError ? (
                    <ErrorOutlineIcon sx={{ fontSize: 12, color: "error.main", mt: 0.3 }} />
                  ) : (
                    <VisibilityIcon sx={{ fontSize: 12, color: "success.main", mt: 0.3 }} />
                  )}
                  <Typography
                    variant="caption"
                    color={step.observationError ? "error.main" : "text.secondary"}
                    sx={{ fontFamily: "monospace", fontSize: "0.65rem" }}
                  >
                    {step.observation.slice(0, 120)}
                    {step.observation.length > 120 ? "…" : ""}
                  </Typography>
                </Box>
              )}
            </Box>
          ))}
        </Box>
      </Collapse>
    </Box>
  );
}

// ── Subcomponente: burbuja de mensaje ─────────────────────────────────────────

interface MessageBubbleProps {
  msg: ChatMessage;
  onFeedback?: (msgId: string, rating: "up" | "down") => void;
}

function MessageBubble({ msg, onFeedback }: MessageBubbleProps): React.ReactElement {
  const isUser = msg.role === "user";

  return (
    <Box
      sx={{
        display: "flex",
        gap: 1,
        flexDirection: isUser ? "row-reverse" : "row",
        alignItems: "flex-start",
      }}
    >
      {isUser ? (
        <PersonIcon color="action" sx={{ mt: 0.5, flexShrink: 0 }} />
      ) : (
        <SmartToyIcon color="primary" sx={{ mt: 0.5, flexShrink: 0 }} />
      )}

      <Box sx={{ maxWidth: "78%", display: "flex", flexDirection: "column", gap: 0.5 }}>
        {/* Cadena de razonamiento (solo mensajes del asistente) */}
        {!isUser && <ReasoningTrail steps={msg.steps} />}

        {/* Burbuja de contenido */}
        <Paper
          sx={{
            px: 2,
            py: 1,
            bgcolor: isUser ? "primary.main" : "background.paper",
            color: isUser ? "primary.contrastText" : "text.primary",
            border: 1,
            borderColor: isUser ? "transparent" : "divider",
            position: "relative",
          }}
        >
          {msg.isStreaming && !msg.content && (
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <CircularProgress size={12} />
              <Typography variant="body2" color="text.secondary">
                Procesando…
              </Typography>
            </Box>
          )}

          {msg.content && (
            <Typography variant="body2" sx={{ whiteSpace: "pre-wrap" }}>
              {msg.content}
              {msg.isStreaming && (
                <Box
                  component="span"
                  sx={{
                    display: "inline-block",
                    width: 8,
                    height: "1em",
                    bgcolor: "primary.main",
                    ml: 0.3,
                    animation: "blink 1s step-end infinite",
                    "@keyframes blink": { "50%": { opacity: 0 } },
                    verticalAlign: "text-bottom",
                  }}
                />
              )}
            </Typography>
          )}

          <Typography variant="caption" sx={{ opacity: 0.55, display: "block", mt: 0.5 }}>
            {msg.timestamp.toLocaleTimeString("es", { hour12: false })}
          </Typography>
        </Paper>

        {/* Fase 4: Barra de feedback — solo en mensajes completos del asistente */}
        {!isUser && !msg.isStreaming && onFeedback && (
          <Box
            sx={{ display: "flex", gap: 0.5, mt: 0.3 }}
            role="group"
            aria-label={`Valorar respuesta del asistente`}
          >
            <Tooltip title="Respuesta útil">
              <IconButton
                size="small"
                onClick={() => onFeedback(msg.id, "up")}
                aria-label="Marcar respuesta como útil"
                aria-pressed={msg.feedback === "up"}
                color={msg.feedback === "up" ? "success" : "default"}
                sx={{ opacity: msg.feedback && msg.feedback !== "up" ? 0.35 : 1 }}
              >
                {msg.feedback === "up" ? (
                  <ThumbUpIcon sx={{ fontSize: 16 }} />
                ) : (
                  <ThumbUpOutlinedIcon sx={{ fontSize: 16 }} />
                )}
              </IconButton>
            </Tooltip>
            <Tooltip title="Respuesta no útil">
              <IconButton
                size="small"
                onClick={() => onFeedback(msg.id, "down")}
                aria-label="Marcar respuesta como no útil"
                aria-pressed={msg.feedback === "down"}
                color={msg.feedback === "down" ? "error" : "default"}
                sx={{ opacity: msg.feedback && msg.feedback !== "down" ? 0.35 : 1 }}
              >
                {msg.feedback === "down" ? (
                  <ThumbDownIcon sx={{ fontSize: 16 }} />
                ) : (
                  <ThumbDownOutlinedIcon sx={{ fontSize: 16 }} />
                )}
              </IconButton>
            </Tooltip>
          </Box>
        )}
      </Box>
    </Box>
  );
}

// ── Componente principal ──────────────────────────────────────────────────────

export function ChatView({ agent, onLogout }: ChatViewProps): React.ReactElement {
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const engine = useEngineStatus();

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [agent.messages]);

  const handleSend = async (): Promise<void> => {
    const text = input.trim();
    if (!text || agent.isThinking) return;
    setInput("");
    await agent.sendMessage(text);
  };

  const handleKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%" }}>
      {/* Cabecera */}
      <Paper
        component="header"
        sx={{
          px: 2,
          py: 1.5,
          borderRadius: 0,
          borderBottom: 1,
          borderColor: "divider",
          display: "flex",
          alignItems: "center",
          gap: 1,
        }}
      >
        <SmartToyIcon color="primary" aria-hidden="true" />
        <Box sx={{ flex: 1 }}>
          <Typography variant="h6" fontWeight={600} lineHeight={1.2} component="h1">
            Intelligence
          </Typography>
          <Typography
            variant="caption"
            color={engine ? (engine.ready ? "success.main" : engine.llmReachable ? "warning.main" : "text.secondary") : "text.secondary"}
          >
            {engine === null
              ? `Modelo: ${agent.modelId}`
              : engine.ready
                ? `● Motor activo · ${prettyModel(engine.model) || agent.modelId}`
                : engine.llmReachable
                  ? "◐ Motor: modelo cargando…"
                  : "○ Motor detenido — se iniciará al usarlo"}
          </Typography>
        </Box>
        {agent.isThinking && (
          <CircularProgress size={16} aria-label="El agente está pensando…" />
        )}
        <Tooltip title={agent.voiceEnabled ? "Voz activada — el orbe lee las respuestas" : "Voz desactivada"}>
          <IconButton
            size="small"
            color={agent.voiceEnabled ? "primary" : "default"}
            onClick={() => agent.setVoiceEnabled(!agent.voiceEnabled)}
            aria-label={agent.voiceEnabled ? "Desactivar voz" : "Activar voz"}
          >
            {agent.voiceEnabled ? <VolumeUpIcon fontSize="small" /> : <VolumeOffIcon fontSize="small" />}
          </IconButton>
        </Tooltip>
        {agent.messages.length > 0 && (
          <Tooltip title="Limpiar historial">
            <IconButton
              size="small"
              onClick={() => agent.clearHistory()}
              aria-label="Limpiar historial de conversación"
            >
              <DeleteOutlineIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
        {onLogout && (
          <Tooltip title="Cerrar sesión">
            <IconButton
              size="small"
              onClick={() => void onLogout()}
              aria-label="Cerrar sesión en JarWinX Server"
            >
              <LogoutIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
      </Paper>

      {/* Mensajes */}
      <Box
        role="log"
        aria-label="Historial de conversación"
        aria-live="polite"
        aria-relevant="additions"
        sx={{ flex: 1, overflowY: "auto", p: 2, display: "flex", flexDirection: "column", gap: 2 }}
      >
        {agent.messages.length === 0 && (
          <Box sx={{ textAlign: "center", mt: 6, color: "text.secondary" }} aria-label="Sin mensajes">
            <SmartToyIcon sx={{ fontSize: 48, opacity: 0.25, mb: 1 }} aria-hidden="true" />
            <Typography variant="body2">
              Escribe un mensaje para iniciar la conversación.
            </Typography>
            <Typography variant="caption" display="block" sx={{ mt: 1, opacity: 0.7 }}>
              El agente puede conversar, listar ficheros y leer su contenido, todo en local.
            </Typography>
          </Box>
        )}

        {agent.messages.map((msg) => (
          <MessageBubble
            key={msg.id}
            msg={msg}
            onFeedback={agent.rateFeedback}
          />
        ))}

        <div ref={bottomRef} aria-hidden="true" />
      </Box>

      {/* Input */}
      <Box
        component="form"
        onSubmit={(e: React.FormEvent) => { e.preventDefault(); void handleSend(); }}
        sx={{ p: 2, borderTop: 1, borderColor: "divider", display: "flex", gap: 1 }}
        aria-label="Formulario de mensaje"
      >
        <TextField
          fullWidth
          multiline
          maxRows={5}
          size="small"
          placeholder="Escribe un mensaje… (Enter para enviar, Shift+Enter para nueva línea)"
          value={input}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={agent.isThinking}
          inputProps={{
            "aria-label": "Escribe un mensaje para el agente",
            "aria-multiline": "true",
          }}
        />
        <Tooltip title="Enviar mensaje">
          <span>
            <IconButton
              type="submit"
              color="primary"
              disabled={!input.trim() || agent.isThinking}
              aria-label="Enviar mensaje"
            >
              <SendIcon />
            </IconButton>
          </span>
        </Tooltip>
      </Box>
    </Box>
  );
}
