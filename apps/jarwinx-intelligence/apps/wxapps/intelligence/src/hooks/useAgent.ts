// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import { useState, useCallback, useRef, useEffect } from "react";
import { createAkiBridge } from "@winx/aki";
import type { AkiBridge, AkiToolMeta } from "@winx/aki";
import { createLlmClientChecked } from "../agent/providers/LlmClientFactory";
import { JarWinXShellClient } from "../agent/providers/JarWinXShellClient";
import { ReActLoop } from "../agent/runtime/ReActLoop";
import type { ReActStep } from "../agent/runtime/ReActLoop";
import type { LlmClient } from "../agent/providers/LlmClient";
import { createDefaultAimlEngine } from "../agent/aiml";
import type { AimlEngine } from "../agent/aiml";
import { McpGenerator } from "../agent/mcp/McpGenerator";
import { McpRegistry } from "../agent/mcp/McpRegistry";
import { DynamicAkiBridge } from "../agent/bridge/DynamicAkiBridge";
import { ConversationStore } from "../agent/stores/ConversationStore";
import type { StoredMessage } from "../agent/stores/ConversationStore";
import { KnowledgeStore } from "../agent/stores/KnowledgeStore";
import { FeedbackStore } from "../agent/stores/FeedbackStore";
import { ToolEvaluator } from "../agent/tools/ToolEvaluator";
import { createPresencePublisher } from "../agent/runtime/PresencePublisher";
import type { PresencePublisher } from "../agent/runtime/PresencePublisher";

export type { ReActStep };

// ── Tipos públicos ────────────────────────────────────────────────────────────

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: Date;
  isStreaming: boolean;
  steps: ReActStep[];
  /** Valoración del usuario para esta respuesta del asistente. */
  feedback?: "up" | "down";
}

export interface LogEntry {
  id: string;
  level: "info" | "warn" | "error";
  message: string;
  timestamp: Date;
}

/** Tool generada por el agente pendiente de aprobación del usuario. */
export interface PendingTool {
  id: string;
  description: string;
  sourceCode: string;
  generatedAt: Date;
}

export interface AgentHandle {
  messages: ChatMessage[];
  activeTools: AkiToolMeta[];
  pendingApprovals: PendingTool[];
  log: LogEntry[];
  isThinking: boolean;
  modelId: string;
  sendMessage: (text: string) => Promise<void>;
  /** Aprueba una tool pendiente: la valida con ToolEvaluator, activa y registra. */
  approveTool: (id: string) => Promise<void>;
  /** Rechaza una tool pendiente sin ejecutar ningún código. */
  rejectTool: (id: string) => void;
  /** Registra la valoración del usuario para un mensaje del asistente. */
  rateFeedback: (msgId: string, rating: "up" | "down") => void;
  /** Limpia el historial de conversación en memoria. */
  clearHistory: () => void;
  /** Voz: el orbe LEE en alto las respuestas del asistente (TTS local). */
  voiceEnabled: boolean;
  setVoiceEnabled: (on: boolean) => void;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function genId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}

// ── Hook principal ────────────────────────────────────────────────────────────

/**
 * Hook central del agente Intelligence (Fase 2).
 *
 * Conecta el motor ReActLoop con la UI, incluyendo:
 * - Streaming de tokens y pasos de razonamiento.
 * - Pipeline de generación y aprobación de tools MCP dinámicas.
 */
export function useAgent(): AgentHandle {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeTools, setActiveTools] = useState<AkiToolMeta[]>([]);
  const [pendingApprovals, setPendingApprovals] = useState<PendingTool[]>([]);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [isThinking, setIsThinking] = useState(false);

  // Voz (TTS): el orbe lee en alto las respuestas. Persistente por usuario;
  // DEFAULT ON — la voz es parte de la presencia viva de JarWinX.
  const [voiceEnabled, setVoiceEnabledState] = useState<boolean>(() => {
    try { return localStorage.getItem("winx.intelligence.voice") !== "0"; }
    catch { return true; }
  });
  const voiceRef = useRef(voiceEnabled);
  const setVoiceEnabled = useCallback((on: boolean) => {
    voiceRef.current = on;
    setVoiceEnabledState(on);
    try { localStorage.setItem("winx.intelligence.voice", on ? "1" : "0"); } catch { /* */ }
  }, []);

  // Refs: se inicializan la primera vez que el usuario envía un mensaje
  const dynamicBridgeRef = useRef<DynamicAkiBridge | null>(null);
  const rawBridgeRef = useRef<AkiBridge | null>(null);
  const llmRef = useRef<LlmClient | null>(null);
  const loopRef = useRef<ReActLoop | null>(null);
  const registryRef = useRef<McpRegistry | null>(null);

  // M1/AIML: motor conversacional local (offline, sin red). Primera capa del
  // ReActLoop — resuelve saludos, identidad, FAQ y small-talk sin LLM, de modo
  // que el chat responde aunque no haya modelo (Ollama/phi4) disponible.
  const aimlEngineRef = useRef<AimlEngine | null>(null);

  // Fase 4: stores de persistencia y evaluación
  const convStoreRef = useRef<ConversationStore | null>(null);
  const knowledgeRef = useRef<KnowledgeStore | null>(null);
  const feedbackRef = useRef<FeedbackStore | null>(null);
  const evaluatorRef = useRef<ToolEvaluator>(new ToolEvaluator());

  // Productor de presencia: publica el estado del agente en el bus InterWinX
  // para que el avatar (org.winx.jarwinx.avatar) refleje qué hace el sistema.
  const presenceRef = useRef<PresencePublisher | null>(null);

  // ID de sesión único por montaje del hook
  const sessionIdRef = useRef<string>(`session-${Date.now()}`);

  // Acumulador de steps por respuesta (evita closures obsoletos sobre estado)
  const stepsRef = useRef<ReActStep[]>([]);

  // M4: mirror de messages para que rateFeedback no necesite un segundo setMessages
  const messagesRef = useRef<ChatMessage[]>([]);

  // M4: mantener messagesRef sincronizado para lectura sin setState doble
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Cargar índice de conocimiento al montar
  useEffect(() => {
    const store = new ConversationStore(null);
    const knowledge = new KnowledgeStore(null);
    const feedback = new FeedbackStore(null);
    convStoreRef.current = store;
    knowledgeRef.current = knowledge;
    feedbackRef.current = feedback;
    presenceRef.current = createPresencePublisher();

    // Cuando el AKI esté disponible, los stores se reconectan en sendMessage
    return () => {
      presenceRef.current?.dispose();
      presenceRef.current = null;
    };
  }, []);

  const appendLog = useCallback((level: LogEntry["level"], message: string) => {
    setLog((prev) => [
      ...prev,
      { id: genId("log"), level, message, timestamp: new Date() },
    ]);
  }, []);

  const patchAssistantMsg = useCallback(
    (id: string, patch: Partial<Omit<ChatMessage, "id">>) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, ...patch } : m))
      );
    },
    []
  );

  // ── Aprobación y rechazo de tools ─────────────────────────────────────────

  const approveTool = useCallback(
    async (id: string) => {
      if (!registryRef.current || !dynamicBridgeRef.current) {
        appendLog("error", `No se puede aprobar '${id}': el agente no está inicializado.`);
        return;
      }

      // Fase 4: evaluar la tool antes de aprobarla
      const pending = pendingApprovals.find((p) => p.id === id);
      if (pending) {
        const evalResult = evaluatorRef.current!.evaluate(id, pending.sourceCode);
        const summary = evaluatorRef.current!.summarize(evalResult);
        appendLog(evalResult.passed ? "info" : "warn", `Evaluación: ${summary}`);
        if (!evalResult.passed) {
          appendLog(
            "error",
            `Tool '${id}' rechazada automáticamente por evaluación: score ${evalResult.score}/100`
          );
          registryRef.current?.deprecate(id);
          setPendingApprovals((prev) => prev.filter((p) => p.id !== id));
          return;
        }
      }

      try {
        await registryRef.current.approve(id);
        const tools = await dynamicBridgeRef.current.listTools();
        setActiveTools(tools);
        setPendingApprovals((prev) => prev.filter((p) => p.id !== id));
        appendLog("info", `Tool aprobada y activada: ${id}`);
      } catch (err) {
        appendLog("error", `Error al aprobar '${id}': ${String(err)}`);
      } finally {
        presenceRef.current?.publish({ state: "idle", initiatedBy: "user" });
      }
    },
    [appendLog, pendingApprovals]
  );

  const rejectTool = useCallback(
    (id: string) => {
      registryRef.current?.deprecate(id);
      setPendingApprovals((prev) => prev.filter((p) => p.id !== id));
      presenceRef.current?.publish({ state: "idle", initiatedBy: "user" });
      appendLog("warn", `Tool rechazada: ${id}`);
    },
    [appendLog]
  );

  // ── Fase 4: feedback y limpieza ───────────────────────────────────────────

  const rateFeedback = useCallback(
    (msgId: string, rating: "up" | "down") => {
      setMessages((prev) =>
        prev.map((m) => (m.id === msgId ? { ...m, feedback: rating } : m))
      );
      // M4: lee desde ref en lugar de un segundo setMessages para evitar
      // el antipatrón setState-para-leer y el re-render extra en concurrent mode
      void (async () => {
        const target = messagesRef.current.find((m) => m.id === msgId);
        if (feedbackRef.current && target) {
          await feedbackRef.current.submit(msgId, rating, target.content);
        }
        appendLog("info", `Feedback '${rating}' registrado para mensaje ${msgId}`);
      })();
    },
    [appendLog]
  );

  const clearHistory = useCallback(() => {
    setMessages([]);
    stepsRef.current = [];
    sessionIdRef.current = `session-${Date.now()}`;
    presenceRef.current?.publish({ state: "idle", initiatedBy: "user" });
    appendLog("info", "Historial de conversación limpiado.");
  }, [appendLog]);

  // ── Envío de mensajes ─────────────────────────────────────────────────────

  const sendMessage = useCallback(
    async (text: string) => {
      const userMsg: ChatMessage = {
        id: genId("msg"),
        role: "user",
        content: text,
        timestamp: new Date(),
        isStreaming: false,
        steps: [],
      };
      setMessages((prev) => [...prev, userMsg]);
      setIsThinking(true);
      presenceRef.current?.publish({
        state: "thinking",
        message: "Procesando consulta…",
        initiatedBy: "user",
        control: "C1",
      });
      appendLog(
        "info",
        `Mensaje recibido: "${text.slice(0, 60)}${text.length > 60 ? "…" : ""}"`
      );

      // Inicializar infraestructura la primera vez
      if (!dynamicBridgeRef.current) {
        const base = await createAkiBridge();
        rawBridgeRef.current = base;
        dynamicBridgeRef.current = new DynamicAkiBridge(base);
        const tools = await dynamicBridgeRef.current.listTools();
        setActiveTools(tools);
        appendLog("info", `AKI conectado — ${tools.length} tools disponibles.`);

        // Fase 4: reconectar stores con AKI disponible
        const akiClient = {
          invoke: async (tool: string, args: Record<string, unknown>) => {
            return base.invoke(tool as Parameters<typeof base.invoke>[0], args);
          },
        };
        convStoreRef.current = new ConversationStore(akiClient);
        knowledgeRef.current = new KnowledgeStore(akiClient);
        feedbackRef.current = new FeedbackStore(akiClient);
        await knowledgeRef.current.loadIndex();
        appendLog("info", `KnowledgeStore cargado — ${knowledgeRef.current.size} entradas.`);
      }
      if (!llmRef.current) {
        // Prefiere jarwinx-shell (ADR-0057) cuando el AKI está disponible;
        // si no responde, cae a HTTP/Mock (createLlmClientChecked).
        llmRef.current = await createLlmClientChecked(rawBridgeRef.current ?? undefined);
        appendLog("info", `LLM activo: ${llmRef.current.modelId}`);
      }
      if (!registryRef.current) {
        registryRef.current = new McpRegistry(dynamicBridgeRef.current);
      }
      if (!aimlEngineRef.current) {
        aimlEngineRef.current = createDefaultAimlEngine();
      }
      if (!loopRef.current) {
        const generator = new McpGenerator(llmRef.current);
        // Cablea las dos capas AIML deterministas del ReActLoop (M1/AIML) para
        // que el chat funcione sin LLM: (1) motor local offline y (2) el AIML de
        // jarwinx-shell vía `aimlMatch` cuando el cliente es el backend shell.
        // Sin esto, toda consulta iba directa al LLM y fallaba sin Ollama.
        const shellClient =
          llmRef.current instanceof JarWinXShellClient ? llmRef.current : undefined;
        loopRef.current = new ReActLoop(
          llmRef.current,
          dynamicBridgeRef.current,
          generator,
          registryRef.current,
          undefined, // toolRegistry (M5 DI) — no cableado aún
          shellClient,
          aimlEngineRef.current
        );
      }

      // Fase 4: enriquecer la query con contexto del KnowledgeStore
      let queryWithContext = text;
      if (knowledgeRef.current && knowledgeRef.current.size > 0) {
        const chunks = await knowledgeRef.current.retrieve(text, 3);
        if (chunks.length > 0) {
          const context = chunks
            .map((c) => `- ${c.entry.content.slice(0, 200)}`)
            .join("\n");
          queryWithContext = `Contexto de conversaciones anteriores:\n${context}\n\nPregunta actual: ${text}`;
          appendLog("info", `RAG: ${chunks.length} fragmentos de contexto añadidos.`);
        }
      }

      // Mensaje del asistente en blanco (se llena progresivamente)
      const assistantId = genId("msg");
      setMessages((prev) => [
        ...prev,
        {
          id: assistantId,
          role: "assistant",
          content: "",
          timestamp: new Date(),
          isStreaming: true,
          steps: [],
        },
      ]);

      // Resetear el acumulador de steps para esta respuesta
      stepsRef.current = [];

      // Si la respuesta termina solicitando aprobación, no volvemos a idle:
      // el avatar debe permanecer en "asking" hasta que el humano decida.
      let endedAsking = false;

      try {
        for await (const event of loopRef.current.run(queryWithContext)) {
          switch (event.type) {
            case "thought": {
              // Cada Thought abre un nuevo paso de razonamiento
              stepsRef.current = [...stepsRef.current, { thought: event.text }];
              patchAssistantMsg(assistantId, { steps: [...stepsRef.current] });
              presenceRef.current?.publish({
                state: "thinking",
                message: "Razonando…",
                detail: event.text.slice(0, 80),
                initiatedBy: "user",
                control: "C1",
              });
              appendLog("info", `Thought: ${event.text.slice(0, 80)}…`);
              break;
            }

            case "action_start": {
              // Actualizar el último paso con la action y sus args
              const steps: ReActStep[] = [...stepsRef.current];
              const lastIdx = steps.length - 1;
              const lastStep = steps[lastIdx];
              if (lastStep) {
                steps[lastIdx] = {
                  ...lastStep,
                  action: event.tool,
                  actionInput: event.args,
                };
              } else {
                steps.push({ thought: "", action: event.tool, actionInput: event.args });
              }
              stepsRef.current = steps;
              patchAssistantMsg(assistantId, { steps: [...stepsRef.current] });
              presenceRef.current?.publish({
                state: "working",
                message: `Ejecutando ${event.tool}…`,
                detail: JSON.stringify(event.args).slice(0, 80),
                initiatedBy: "user",
                control: "C2",
              });
              appendLog("info", `Action: ${event.tool} ${JSON.stringify(event.args).slice(0, 60)}`);
              break;
            }

            case "observation": {
              const steps: ReActStep[] = [...stepsRef.current];
              const lastIdx = steps.length - 1;
              const lastStep = steps[lastIdx];
              if (lastStep) {
                steps[lastIdx] = {
                  ...lastStep,
                  observation: event.result,
                  observationError: event.error,
                };
              }
              stepsRef.current = steps;
              patchAssistantMsg(assistantId, { steps: [...stepsRef.current] });
              if (event.error) {
                presenceRef.current?.publish({
                  state: "correcting",
                  message: "Corrigiendo tras un error…",
                  detail: event.result.slice(0, 80),
                  initiatedBy: "user",
                  control: "C1",
                });
              }
              appendLog(event.error ? "warn" : "info", `Observation: ${event.result.slice(0, 80)}`);
              break;
            }

            case "token":
              if (presenceRef.current?.state !== "communicating") {
                presenceRef.current?.publish({
                  state: "communicating",
                  message: "Respondiendo…",
                  initiatedBy: "user",
                  control: "C1",
                });
              }
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, content: m.content + event.text } : m
                )
              );
              break;

            case "final_answer":
              presenceRef.current?.publish({
                state: "communicating",
                message: "Respuesta lista.",
                initiatedBy: "user",
                control: "C1",
              });
              // VOZ: pedir al orbe que lea la respuesta (campo `speak` del estado
              // compartido; el orbe deduplica por speakTs y la dice una vez). El
              // texto se recorta a algo hablable; el bridge trunca a ~600 chars.
              if (voiceRef.current && event.text.trim()) {
                const bridge = (globalThis as Record<string, unknown>)["__winxBridge"] as
                  | { call?: (m: string, p?: unknown) => Promise<unknown> } | undefined;
                void bridge?.call?.("intelligence.setState", {
                  speak: event.text.trim().slice(0, 600),
                }).catch(() => {});
              }
              appendLog("info", "Final Answer generado.");

              // Actualizar mensaje + persistir conversación e indexar conocimiento
              setMessages((prev) => {
                const withAssistant = prev.map((m) =>
                  m.id === assistantId ? { ...m, content: event.text, isStreaming: false } : m
                );
                const storedMessages: StoredMessage[] = withAssistant.map((m) => ({
                  id: m.id,
                  role: m.role,
                  content: m.content,
                  timestamp: m.timestamp.toISOString(),
                  feedback: m.feedback,
                }));
                void convStoreRef.current?.save(sessionIdRef.current ?? "", storedMessages);
                void knowledgeRef.current?.indexConversation(
                  sessionIdRef.current ?? "",
                  storedMessages.map((m) => ({ role: m.role, content: m.content }))
                );
                return withAssistant;
              });
              break;

            case "tool_proposed":
              setPendingApprovals((prev) => [
                ...prev,
                {
                  id: event.toolId,
                  description: event.description,
                  sourceCode: event.sourceCode,
                  generatedAt: new Date(),
                },
              ]);
              endedAsking = true;
              presenceRef.current?.publish({
                state: "asking",
                message: `Aprobación requerida: ${event.toolId}`,
                detail: event.description,
                initiatedBy: "autonomous",
                control: "C1",
                voice: {
                  id: `approve-${event.toolId}`,
                  prompt: `He generado una herramienta nueva para ${event.description}. ¿La apruebo?`,
                  expects: "confirm",
                  requestedControl: "C2",
                  urgency: "normal",
                },
              });
              appendLog(
                "info",
                `Tool propuesta: ${event.toolId} — pendiente de aprobación.`
              );
              break;

            case "error":
              presenceRef.current?.publish({
                state: "correcting",
                message: "Error en el ciclo de razonamiento.",
                detail: event.message.slice(0, 80),
                initiatedBy: "user",
                control: "C1",
              });
              appendLog("error", event.message);
              patchAssistantMsg(assistantId, {
                content: `⚠ ${event.message}`,
                isStreaming: false,
              });
              break;
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        presenceRef.current?.publish({
          state: "correcting",
          message: "Error inesperado.",
          detail: msg.slice(0, 80),
          initiatedBy: "user",
          control: "C1",
        });
        appendLog("error", `Error inesperado: ${msg}`);
        patchAssistantMsg(assistantId, {
          content: `Error interno: ${msg}`,
          isStreaming: false,
        });
      } finally {
        patchAssistantMsg(assistantId, { isStreaming: false });
        setIsThinking(false);
        if (!endedAsking) {
          presenceRef.current?.publish({ state: "idle", initiatedBy: "user" });
        }
      }
    },
    [appendLog, patchAssistantMsg]
  );

  const modelId = llmRef.current?.modelId ?? "—";

  return {
    messages,
    activeTools,
    pendingApprovals,
    log,
    isThinking,
    modelId,
    sendMessage,
    approveTool,
    rejectTool,
    rateFeedback,
    clearHistory,
    voiceEnabled,
    setVoiceEnabled,
  };
}
