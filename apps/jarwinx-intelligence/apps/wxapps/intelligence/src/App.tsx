// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import React, { useState } from "react";
import { Badge, Box, Button } from "@mui/material";
import SchoolIcon from "@mui/icons-material/School";
import { ChatView } from "./components/ChatView";
import { AgentLog } from "./components/AgentLog";
import { ToolPanel } from "./components/ToolPanel";
import { LearningReview, usePendingDraftCount } from "./components/LearningReview";
import { useAgent } from "./hooks/useAgent";

interface AppProps {
  /** Callback de cierre de sesión. Sólo disponible en modo web (JarWinX Server). */
  onLogout?: () => Promise<void>;
}

/**
 * Componente raíz de la aplicación.
 *
 * Requiere que el ancestro provea un `ThemeProvider` y `CssBaseline`.
 * En modo nativo lo hace `main.tsx`; en modo web, `main.web.tsx`.
 */
export function App({ onLogout }: AppProps = {}): React.ReactElement {
  const agent = useAgent();
  const pendingDrafts = usePendingDraftCount();
  const [learnOpen, setLearnOpen] = useState(false);

  return (
    <Box
      sx={{ display: "flex", height: "100%", overflow: "hidden" }}
      aria-label="Intelligence — Agente IA"
    >
      {/* Área principal: chat */}
      <Box
        component="main"
        id="main-content"
        sx={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden" }}
        tabIndex={-1}
      >
        <ChatView agent={agent} onLogout={onLogout} />
      </Box>

      {/* Panel lateral: tools y log */}
      <Box
        component="aside"
        aria-label="Panel lateral: herramientas y diagnóstico"
        sx={{
          width: 280,
          display: "flex",
          flexDirection: "column",
          borderLeft: 1,
          borderColor: "divider",
          overflow: "hidden",
        }}
      >
        {/* Aprendizaje: aprobaciones pendientes del autoaprendizaje (ADR-0092 §8.3). */}
        <Box sx={{ p: 1, borderBottom: 1, borderColor: "divider" }}>
          <Badge badgeContent={pendingDrafts} color="warning" sx={{ width: "100%" }}>
            <Button
              fullWidth size="small" startIcon={<SchoolIcon />}
              variant={pendingDrafts > 0 ? "contained" : "text"}
              color={pendingDrafts > 0 ? "warning" : "inherit"}
              onClick={() => setLearnOpen(true)}
              aria-label={`Aprendizaje: ${pendingDrafts} aprobaciones pendientes`}
            >
              Aprendizaje
            </Button>
          </Badge>
        </Box>
        <ToolPanel
          tools={agent.activeTools}
          pendingApprovals={agent.pendingApprovals}
          onApprove={agent.approveTool}
          onReject={agent.rejectTool}
        />
        <AgentLog entries={agent.log} />
      </Box>
      <LearningReview open={learnOpen} onClose={() => setLearnOpen(false)} />
    </Box>
  );
}

