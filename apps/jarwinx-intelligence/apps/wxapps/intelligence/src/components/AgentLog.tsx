// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import React, { useRef, useEffect } from "react";
import { Box, Typography } from "@mui/material";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import type { LogEntry } from "../hooks/useAgent";

interface AgentLogProps {
  entries: LogEntry[];
}

const LEVEL_COLOR: Record<LogEntry["level"], string> = {
  info: "text.secondary",
  warn: "warning.main",
  error: "error.main",
};

const LEVEL_ICON: Record<LogEntry["level"], React.ReactElement> = {
  info: <InfoOutlinedIcon sx={{ fontSize: 12 }} />,
  warn: <WarningAmberIcon sx={{ fontSize: 12 }} />,
  error: <ErrorOutlineIcon sx={{ fontSize: 12 }} />,
};

export function AgentLog({ entries }: AgentLogProps): React.ReactElement {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [entries]);

  return (
    <Box
      component="section"
      aria-label="Log del agente"
      sx={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}
    >
      <Box sx={{ px: 1.5, py: 1, borderBottom: 1, borderColor: "divider" }}>
        <Typography variant="caption" fontWeight={600} color="text.secondary" component="h2">
          LOG DEL AGENTE
        </Typography>
      </Box>

      <Box
        role="log"
        aria-live="polite"
        aria-relevant="additions"
        aria-label="Eventos del agente en tiempo real"
        sx={{
          flex: 1,
          overflowY: "auto",
          p: 1,
          fontFamily: "monospace",
          fontSize: "0.65rem",
          display: "flex",
          flexDirection: "column",
          gap: 0.3,
        }}
      >
        {entries.length === 0 && (
          <Typography variant="caption" color="text.disabled" sx={{ p: 0.5 }}>
            Sin eventos
          </Typography>
        )}

        {entries.map((entry) => (
          <Box
            key={entry.id}
            sx={{ display: "flex", gap: 0.5, alignItems: "flex-start", color: LEVEL_COLOR[entry.level] }}
          >
            <Box sx={{ pt: 0.2, flexShrink: 0 }}>{LEVEL_ICON[entry.level]}</Box>
            <Box>
              <span style={{ opacity: 0.6 }}>
                {entry.timestamp.toLocaleTimeString("es", { hour12: false })}
              </span>{" "}
              {entry.message}
            </Box>
          </Box>
        ))}

        <div ref={bottomRef} />
      </Box>
    </Box>
  );
}
