// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

/**
 * E2E ADR-0057: intelligence.wxapp ↔ jarwinx-shell por el puente ipc.connect.
 *
 * Cadena REAL bajo test (sin mocks en los extremos):
 *   JarWinXShellClient (cliente LLM real de intelligence)
 *     → IpcConnectEmulator (semántica exacta del proxy AKI, socket UNIX real)
 *       → JarWinXIpcServer (servidor real de jarwinx-shell)
 *         → MockLlm / MockAiml (única pieza simulada: el modelo)
 *
 * Cierra el "resta E2E" del ROADMAP §6.2 a nivel de protocolo; cuando el
 * kernel incorpore el proxy Rust (mismo contrato, validado por sus 12 tests
 * inline), esta suite pasa a ser el smoke de integración del sistema.
 */

import { afterEach, describe, expect, test } from "bun:test";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { JarWinXIpcServer } from "../../../../../../jarwinx-shell/src/ipc_server.ts";
import type { OllamaMessage } from "../../../../../../jarwinx-shell/src/ollama_client.ts";
import { JarWinXShellClient } from "../agent/providers/JarWinXShellClient";
import { createLlmClientChecked } from "../agent/providers/LlmClientFactory";
import { MockLlmClient } from "../agent/providers/MockLlmClient";
import { IpcConnectEmulator } from "./helpers/IpcConnectEmulator";

class MockLlm {
  readonly received: OllamaMessage[][] = [];
  constructor(private readonly tokens: string[]) {}
  async *chatStream(messages: OllamaMessage[]) {
    this.received.push(messages);
    for (const t of this.tokens) yield { message: { content: t }, done: false };
    yield { message: { content: "" }, done: true };
  }
}

let server: JarWinXIpcServer | null = null;

async function boot(tokens: string[]): Promise<{ bridge: IpcConnectEmulator; llm: MockLlm }> {
  const path = join(tmpdir(), `e2e-adr0057-${process.pid}-${Math.random().toString(36).slice(2)}.sock`);
  const llm = new MockLlm(tokens);
  server = new JarWinXIpcServer({ socketPath: path, llm });
  await server.listen();
  return { bridge: new IpcConnectEmulator(path), llm };
}

afterEach(async () => {
  await server?.close();
  server = null;
});

describe("E2E intelligence ↔ jarwinx-shell (ADR-0057)", () => {
  test("healthCheck crea y cierra sesión a través del puente", async () => {
    const { bridge } = await boot(["ok"]);
    const client = new JarWinXShellClient(bridge);
    const health = await client.healthCheck();
    expect(health.ok).toBe(true);
  });

  test("complete() entrega la respuesta del shell con mensajes reales", async () => {
    const { bridge, llm } = await boot(["Hola ", "desde ", "el shell"]);
    const client = new JarWinXShellClient(bridge);
    const reply = await client.complete({
      messages: [
        { role: "system", content: "Eres JarWinX." },
        { role: "user", content: "saluda" },
      ],
    });
    expect(reply).toBe("Hola desde el shell");
    // El shell recibió los mensajes del cliente intactos.
    expect(llm.received[0]?.map((m) => m.role)).toEqual(["system", "user"]);
    // El puente acumuló los deltas intermedios (semántica del proxy Rust).
    expect(bridge.lastNotifications.length).toBe(3);
    expect(bridge.lastNotifications[0]?.method).toBe("llm.delta");
  });

  test("stream() emite el contenido final como chunk único", async () => {
    const { bridge } = await boot(["42"]);
    const client = new JarWinXShellClient(bridge);
    const chunks: string[] = [];
    for await (const c of client.stream({ messages: [{ role: "user", content: "6x7" }] })) {
      chunks.push(c);
    }
    expect(chunks).toEqual(["42"]);
  });

  test("jarwinx.chat funciona por el mismo puente (ADR-0034)", async () => {
    const { bridge } = await boot(["respuesta libre"]);
    const res = await bridge.invoke("ipc.connect", {
      socket: "jarwinx",
      method: "jarwinx.chat",
      params: { text: "pregunta cualquiera" },
    });
    expect(res["source"]).toBe("llm");
    expect(res["reply"]).toBe("respuesta libre");
    expect(typeof res["sessionId"]).toBe("string");
  });

  test("backend caído → healthCheck ok:false y la factory cae a Mock", async () => {
    // Socket inexistente: emula AKI con proxy activo pero shell parado.
    const bridge = new IpcConnectEmulator(join(tmpdir(), "no-such-jarwinx.sock"));
    const client = new JarWinXShellClient(bridge);
    const health = await client.healthCheck();
    expect(health.ok).toBe(false);

    // createLlmClientChecked preserva el modo autónomo: cae a Mock/HTTP.
    process.env["JARWINX_SHELL"] = "1";
    process.env["WINX_DEV_MOCK"] = "";
    const fallback = await createLlmClientChecked(bridge);
    expect(fallback instanceof JarWinXShellClient).toBe(false);
  });

  test("alias de socket no allowlisted es rechazado sin tocar la red", async () => {
    const { bridge } = await boot(["x"]);
    const res = await bridge.invoke("ipc.connect", {
      socket: "evil",
      method: "session.create",
      params: {},
    });
    expect(res["error"]).toBe("socket_not_allowed");
  });

  test("WINX_DEV_MOCK=1 sigue teniendo prioridad (autonomía local)", async () => {
    const { bridge } = await boot(["x"]);
    process.env["WINX_DEV_MOCK"] = "1";
    const client = await createLlmClientChecked(bridge);
    process.env["WINX_DEV_MOCK"] = "";
    expect(client instanceof MockLlmClient).toBe(true);
  });
});
