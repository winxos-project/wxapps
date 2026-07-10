// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * jarwinx-shell — Entry point.
 *
 * Initialises the Ollama client, AKI socket connection, and optionally the
 * voice bridge, then hands off to the conversation loop.
 *
 * Runs on winx-jr (Bun fork).  TypeScript strict mode, ES2022 target.
 */

import { OllamaClient } from "./ollama_client.ts";
import { AkiClient } from "./aki_client.ts";
import { createAimlLayer } from "./aiml_layer.ts";
import { Conversation } from "./conversation.ts";
import { ToolExecutor } from "./tool_executor.ts";
import { VoiceBridge } from "./voice_bridge.ts";
import { JarWinXIpcServer } from "./ipc_server.ts";
import { ConversationMemory } from "./memory.ts";
import { embedderFromEnv } from "./embedder.ts";
import { TargetingLog } from "./targeting.ts";
import { KnowledgeStore } from "./knowledge.ts";
import { SystemIndexer, nodeSource } from "./indexer.ts";
import { IdleLearner } from "./idle_learner.ts";
import { CategoryDrafter } from "./drafter.ts";
import { BuildOrchestrator, HashChainAudit, NoopCheckpointer, childProcessRunner } from "./orchestrator.ts";
import { ComponentRegistry } from "./components.ts";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
// En un ELF compilado (bun --compile) __dirname apunta al FS virtual /$bunfs,
// donde los ficheros leídos en runtime NO están embebidos → ENOENT y el daemon
// petaba en bucle (rc11). Preferir la ruta de instalación (env), con fallback
// al layout de repo (dev).
const SYSTEM_PROMPT_PATH =
  process.env["JARWINX_SYSTEM_PROMPT"] ??
  join(__dirname, "..", "prompts", "system.md");
const DEFAULT_SYSTEM_PROMPT =
  "Eres JarWinX, el asistente local de WinX OS. Responde en español, de forma " +
  "breve y útil. No inventes acciones que no puedas realizar.";

// ---------------------------------------------------------------------------
// CLI argument parsing
// ---------------------------------------------------------------------------

interface CliArgs {
  headless:     boolean;
  task:         string | null;
  akiWhitelist: string[] | null; // null = allow all
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = { headless: false, task: null, akiWhitelist: null };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--headless") {
      args.headless = true;
    } else if (a === "--task" && i + 1 < argv.length) {
      args.task = argv[++i]!;
    } else if (a === "--aki-whitelist" && i + 1 < argv.length) {
      // Comma-separated list: "fs.*,proc.list"
      args.akiWhitelist = argv[++i]!.split(",").map((s) => s.trim()).filter(Boolean);
    } else if (a === "--help") {
      process.stdout.write(
        "Usage: jarwinx-shell [options]\n" +
        "  --headless              Run a single task and exit (requires --task)\n" +
        "  --task <text>           Task description for headless mode\n" +
        "  --aki-whitelist <list>  Comma-separated AKI tool patterns (e.g. fs.*,proc.list)\n" +
        "  JARWINX_OLLAMA_URL      Override Ollama base URL (default: http://127.0.0.1:11434)\n" +
        "  JARWINX_MODEL           Override model name (default: jarwinx:7b)\n" +
        "  AKI_SOCKET              Override AKI socket path (default: /run/winx/aki.sock)\n" +
        "  JARWINX_VOICE=1         Enable voice bridge (requires winx-speech)\n"
      );
      process.exit(0);
    }
  }
  return args;
}

// ---------------------------------------------------------------------------
// Entry point
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const cliArgs = parseArgs(process.argv);

  if (cliArgs.headless && !cliArgs.task) {
    process.stderr.write("jarwinx-shell: --headless requires --task <text>\n");
    process.exit(1);
  }

  // No-fatal: sin el prompt (ruta mala, ELF sin fichero) usar el mínimo interno
  // — el daemon NUNCA debe morir por esto (era la causa del bucle de restart).
  let systemPrompt: string;
  try {
    systemPrompt = readFileSync(SYSTEM_PROMPT_PATH, "utf-8");
  } catch {
    console.error(`[jarwinx] system prompt no encontrado en ${SYSTEM_PROMPT_PATH} — usando el interno`);
    systemPrompt = DEFAULT_SYSTEM_PROMPT;
  }

  // Targeting AIML (opt-out JARWINX_TARGETING=0): registra local las frases que
  // el AIML no resuelve, para crear categorías nuevas (roadmap jarwinx-aiml §5).
  const targeting =
    process.env["JARWINX_TARGETING"] === "0" ? null : new TargetingLog();

  const ollama = new OllamaClient({
    baseUrl: process.env["JARWINX_OLLAMA_URL"] ?? "http://127.0.0.1:11434",
    model: process.env["JARWINX_MODEL"] ?? "jarwinx:7b",
  });

  const aki = new AkiClient({
    socketPath: process.env["AKI_SOCKET"] ?? "/run/winx/aki.sock",
  });

  const executor = new ToolExecutor(aki, cliArgs.akiWhitelist);

  // Capa AIML pre-LLM (opcional, ADR-0042). Si las bases no están, sigue
  // el flujo LLM puro sin error. JARWINX_AIML=0 la desactiva explícitamente.
  const aiml =
    process.env["JARWINX_AIML"] === "0"
      ? null
      : createAimlLayer(aki, cliArgs.akiWhitelist, targeting);
  if (aiml) process.stderr.write("jarwinx-shell: AIML pre-LLM layer active\n");

  const conversation = new Conversation(systemPrompt, executor, ollama, aiml);

  // No-fatal (rc11): sin el broker AKI (socket ausente o carrera de arranque
  // con winx-akid) las tools AKI quedan indisponibles, pero el shell + AIML +
  // el IPC server (jarwinx.sock) SÍ deben arrancar. Antes un fallo aquí mataba
  // el daemon antes de crear su socket → jarwinx.sock nunca aparecía.
  try {
    await aki.connect();
  } catch (err) {
    console.error(
      `[jarwinx] AKI no disponible (${(err as Error).message}) — tools AKI off, el resto sigue`,
    );
  }

  const ollamaOk = await ollama.healthCheck();
  if (!ollamaOk) {
    process.stderr.write(
      `jarwinx-shell: WARN: Ollama not reachable at ${process.env["JARWINX_OLLAMA_URL"] ?? "http://127.0.0.1:11434"} — will retry on first request\n`
    );
  }

  // Headless mode: run single task and exit
  if (cliArgs.headless) {
    process.stderr.write(`jarwinx-shell: headless task: ${cliArgs.task!.slice(0, 80)}\n`);
    await conversation.runHeadless(cliArgs.task!);
    aki.disconnect();
    return;
  }

  // Interactive / voice mode
  let voice: VoiceBridge | null = null;
  if (process.env["JARWINX_VOICE"] === "1") {
    voice = new VoiceBridge({
      socketPath: process.env["SPEECH_SOCKET"] ?? "/run/winx/speech.sock",
    });
    await voice.connect();
  }

  // IPC backend (ADR-0057): expose STT→LLM→TTS to UI clients (intelligence.wxapp)
  // over /run/winx/jarwinx.sock. Non-fatal — a bind failure (missing /run/winx,
  // permissions) only disables the IPC surface; the shell keeps running.
  // Memoria conversacional local (ADR-0003): recuerda lo hablado y a la persona.
  // Persistente en el equipo; nada sale fuera. Opt-out con JARWINX_MEMORY=0.
  const memory =
    process.env["JARWINX_MEMORY"] === "0"
      ? null
      : new ConversationMemory({ asyncEmbedder: embedderFromEnv() });

  // Conocimiento del sistema (ADR-0092): RAG del WINXOS SDK + docs, todo local.
  // El aprendizaje en reposo (IdleLearner) lo amplía durante la inactividad.
  let knowledge: KnowledgeStore | null = null;
  let reindex: (() => unknown) | null = null;
  let idleLearner: IdleLearner | null = null;
  let drafter: CategoryDrafter | null = null;
  if (process.env["JARWINX_KNOWLEDGE"] !== "0") {
    try {
      const repoRoot = process.env["JARWINX_REPO_ROOT"] ?? join(__dirname, "..", "..", "..");
      const roots = (process.env["JARWINX_KNOWLEDGE_ROOTS"] ?? "apps/SDK,docs")
        .split(",").map((x) => x.trim()).filter(Boolean);
      const store = new KnowledgeStore({ asyncEmbedder: embedderFromEnv() });
      const indexer = new SystemIndexer(store, nodeSource(repoRoot, roots), { sourceTag: "sdk" });
      knowledge = store;
      reindex = () => indexer.indexAll();

      // Fase 3: borrador asistido de categorías (LLM local + RAG). Opt-out JARWINX_DRAFTER=0.
      if (process.env["JARWINX_DRAFTER"] !== "0") {
        const draftLlm = {
          complete: async (prompt: string): Promise<string> => {
            let out = "";
            for await (const c of ollama.chatStream([{ role: "user", content: prompt }])) {
              out += c.message?.content ?? "";
              if (c.done) break;
            }
            return out;
          },
        };
        drafter = new CategoryDrafter({ llm: draftLlm, knowledge: store });
      }

      // Autoaprendizaje = SETTING de JarWinX (Ajustes > JarWinX). Lee
      // /var/lib/winx/jarwinx.json {selfLearning}. Default OFF (opt-in): no consume
      // CPU en reposo ni acumula borradores sin que el usuario lo active. El env
      // JARWINX_IDLE_LEARN=0 lo fuerza off (override de despliegue).
      let selfLearning = false;
      try {
        const cfg = JSON.parse(readFileSync("/var/lib/winx/jarwinx.json", "utf-8")) as { selfLearning?: boolean };
        selfLearning = cfg.selfLearning === true;
      } catch { /* sin config → OFF por defecto */ }
      if (selfLearning && process.env["JARWINX_IDLE_LEARN"] !== "0") {
        // En reposo, además de reindexar, redacta UN borrador del top candidato
        // de targeting aún sin borrador (acotado: uno por ciclo).
        const idleTask = async (): Promise<void> => {
          if (!drafter || !drafter.available || !aiml?.targetingCandidates) return;
          const cands = aiml.targetingCandidates({ limit: 20, minCount: 2 });
          const seen = new Set(drafter.list().map((d) => d.norm));
          const next = cands.find((c) => !seen.has(c.norm));
          if (next) await drafter.draftBatch([next]);
        };
        idleLearner = new IdleLearner(
          { indexer, targeting, idleTask },
          { idleAfterMs: Number(process.env["JARWINX_IDLE_AFTER_MS"] ?? 60_000), batchFiles: 25 },
        );
        idleLearner.start(15_000);
        process.stderr.write("jarwinx-shell: idle learner active (RAG del SDK + borradores en reposo)\n");
      }
    } catch (err: unknown) {
      process.stderr.write(`jarwinx-shell: WARN: knowledge/idle disabled: ${String(err)}\n`);
    }
  }

  // Fase 4 (ADR-0092 §8.3): orquestador de build autónomo. OPT-IN (JARWINX_BUILD=1).
  // Alcance: Tier 3 + .wxpkg; las áreas congeladas (kernel/ABI/AKI/claves) se BLOQUEAN.
  // La ejecución real es opt-in adicional (JARWINX_AUTONOMOUS_BUILD=1); por defecto
  // plan/dry-run. Blanket §8.3 concedido en sesión 2026-06-27.
  let orchestrator: BuildOrchestrator | null = null;
  let components: ComponentRegistry | null = null;
  let buildAudit: HashChainAudit | null = null;
  if (process.env["JARWINX_BUILD"] === "1") {
    try {
      components = new ComponentRegistry();
      buildAudit = new HashChainAudit();
      orchestrator = new BuildOrchestrator(
        { runner: childProcessRunner(), checkpointer: new NoopCheckpointer(), audit: buildAudit },
        {
          allowAutonomous: process.env["JARWINX_AUTONOMOUS_BUILD"] === "1",
          allowedTiers: ["tier3-tool", "wxapp", "wxpkg-addon"],
        },
      );
      process.stderr.write(
        `jarwinx-shell: build orchestrator active (autónomo=${process.env["JARWINX_AUTONOMOUS_BUILD"] === "1"}, alcance=Tier3+.wxpkg)\n`,
      );
    } catch (err: unknown) {
      process.stderr.write(`jarwinx-shell: WARN: build orchestrator disabled: ${String(err)}\n`);
    }
  }

  let ipc: JarWinXIpcServer | null = null;
  if (process.env["JARWINX_IPC"] !== "0") {
    ipc = new JarWinXIpcServer({
      socketPath: process.env["JARWINX_SHELL_SOCKET"] ?? "/run/winx/jarwinx.sock",
      llm: ollama,
      voice,
      aiml,
      memory,
      knowledge,
      reindex,
      drafter,
      orchestrator,
      components,
      buildAudit,
      onActivity: idleLearner ? () => idleLearner!.markActivity() : null,
      react: (text: string) => conversation.ask(text),
      systemPrompt,
    });
    try {
      await ipc.listen();
      process.stderr.write(
        `jarwinx-shell: IPC backend on ${process.env["JARWINX_SHELL_SOCKET"] ?? "/run/winx/jarwinx.sock"}\n`
      );
    } catch (err: unknown) {
      process.stderr.write(`jarwinx-shell: WARN: IPC backend disabled: ${String(err)}\n`);
      ipc = null;
    }
  }

  process.stderr.write("jarwinx-shell: ready\n");
  // Modo DAEMON (IPC activo y sin TTY, p.ej. systemd): la vida del proceso la
  // sostiene el IPC server; NO ejecutar el REPL interactivo — sin stdin
  // retornaría al instante y el proceso saldría (bucle de restart, rc11).
  // Se bloquea hasta SIGTERM/SIGINT (systemctl stop / reinicio del stack).
  if (ipc && !process.stdin.isTTY) {
    await new Promise<void>((resolve) => {
      const stop = (): void => resolve();
      process.on("SIGTERM", stop);
      process.on("SIGINT", stop);
    });
  } else {
    await conversation.run(voice);
  }
  idleLearner?.stop();
  await ipc?.close();
}

main().catch((err: unknown) => {
  process.stderr.write(`jarwinx-shell: fatal: ${String(err)}\n`);
  process.exit(1);
});
