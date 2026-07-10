// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * Conversation — manages the multi-turn dialogue between the user and JarWinX.
 *
 * Maintains a bounded history of messages, calls Ollama for completions,
 * and delegates tool calls to ToolExecutor.
 */

import type { AimlLayer } from "./aiml_layer.ts";
import type { OllamaClient, OllamaMessage } from "./ollama_client.ts";
import type { ToolExecutor } from "./tool_executor.ts";
import type { VoiceBridge } from "./voice_bridge.ts";
import * as readline from "node:readline";

const MAX_HISTORY = 40; // keep last N message pairs to bound context window

export class Conversation {
  private history: OllamaMessage[];

  constructor(
    systemPrompt: string,
    private readonly executor: ToolExecutor,
    private readonly ollama: OllamaClient,
    private readonly aiml: AimlLayer | null = null
  ) {
    this.history = [{ role: "system", content: systemPrompt }];
  }

  /**
   * Headless single-task mode: run *task*, write the assistant response to
   * stdout, then return.  Intended for scripting:
   *   jarwinx-shell --headless --task "list files in /home" --aki-whitelist fs.*
   */
  /**
   * Un turno completo de conversación (AIML → LLM → ejecución de tools AKI)
   * reutilizable desde superficies externas — p. ej. `jarwinx.chat` del IPC
   * server (ADR-0034/0057). Comparte el historial principal del shell.
   */
  async ask(userText: string): Promise<string> {
    return this._turn(userText);
  }

  async runHeadless(task: string): Promise<void> {
    const response = await this._turn(task);
    process.stdout.write(response + "\n");
  }

  /**
   * Main loop.  Reads lines from stdin (or voice via VoiceBridge) and
   * produces assistant responses, executing any tool calls inline.
   */
  async run(voice: VoiceBridge | null): Promise<void> {
    if (voice) {
      await this._voiceLoop(voice);
    } else {
      await this._textLoop();
    }
  }

  private async _textLoop(): Promise<void> {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: false,
    });

    for await (const line of rl) {
      const text = line.trim();
      if (!text) continue;
      const response = await this._turn(text);
      process.stdout.write(response + "\n");
    }
  }

  private async _voiceLoop(voice: VoiceBridge): Promise<void> {
    process.stderr.write(
      'jarwinx-shell: voice mode active — listening for wake-word "JarWinX"...\n'
    );
    while (true) {
      try {
        await voice.waitForWakeWord("JarWinX");
        process.stderr.write("jarwinx-shell: wake-word detected, recording utterance...\n");

        const stt = await voice.recordUtterance(5000);
        const userText = stt.text.trim();
        if (!userText) {
          process.stderr.write("jarwinx-shell: empty utterance — re-listening\n");
          continue;
        }

        process.stderr.write(`jarwinx-shell: STT: "${userText}"\n`);
        const response = await this._turn(userText);
        process.stderr.write(`jarwinx-shell: TTS: "${response.slice(0, 80)}..."\n`);
        await voice.speak(response);
      } catch (err: unknown) {
        // Log and retry — don't let one error kill the voice loop
        process.stderr.write(`jarwinx-shell: voice loop error: ${String(err)}\n`);
        await new Promise<void>((res) => setTimeout(res, 1000));
      }
    }
  }

  private async _turn(userText: string): Promise<string> {
    this.history.push({ role: "user", content: userText });

    // Capa AIML determinista previa al LLM (ADR-0042): comandos, identidad,
    // FAQ y small talk se resuelven al instante sin invocar Ollama.
    if (this.aiml) {
      const aimlReply = await this.aiml.tryRoute(userText);
      if (aimlReply !== null) {
        this.history.push({ role: "assistant", content: aimlReply });
        return aimlReply;
      }
    }

    const resp = await this.ollama.chat(this.history);
    const assistantMsg = resp.message;

    // Execute any tool calls embedded in the response
    const processed = await this.executor.processResponse(
      assistantMsg.content
    );
    this.history.push({ role: "assistant", content: processed.finalContent });

    // Trim history to avoid unbounded growth
    if (this.history.length > MAX_HISTORY + 1 /* system prompt */) {
      this.history = [
        this.history[0]!,
        ...this.history.slice(-(MAX_HISTORY)),
      ];
    }

    return processed.finalContent;
  }
}
