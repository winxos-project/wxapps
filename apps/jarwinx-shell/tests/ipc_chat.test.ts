// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Tests de los métodos IPC añadidos 2026-06-12 (ROADMAP §6.2/§6.4b/§6.7):
// shell.ping, aiml.match (dispatch de jarwinx.aiml_match) y jarwinx.chat
// (ADR-0034: AIML → LLM → ReAct opcional).

import { afterEach, describe, expect, test } from "bun:test";
import * as net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type AimlLike,
  JarWinXIpcServer,
  type LlmStreamer,
} from "../src/ipc_server.ts";
import type { OllamaMessage } from "../src/ollama_client.ts";
import { ConversationMemory, type MemoryFs } from "../src/memory.ts";

function memFs(): MemoryFs { const st=new Map<string,string>(); return { readText:(p)=>st.get(p)??null, appendLine:(p,l)=>st.set(p,(st.get(p)??"")+l+"\n"), writeText:(p,t)=>st.set(p,t), ensureDir:()=>{} }; }

class MockLlm implements LlmStreamer {
  readonly received: OllamaMessage[][] = [];
  constructor(private readonly tokens: string[]) {}
  async *chatStream(messages: OllamaMessage[]) {
    this.received.push(messages);
    for (const t of this.tokens) yield { message: { content: t }, done: false };
    yield { message: { content: "" }, done: true };
  }
}

/** AIML double: resuelve "hola" determinísticamente; el resto → null. */
class MockAiml implements AimlLike {
  readonly routed: string[] = [];
  async tryRoute(text: string): Promise<string | null> {
    this.routed.push(text);
    return text.toLowerCase().includes("hola") ? "¡Hola! Soy JarWinX." : null;
  }
  aimlTool = {
    handler: async (args: Record<string, unknown>) => ({
      matched: String(args.text).includes("hola"),
      text: "¡Hola! Soy JarWinX.",
      score: 1,
      intents: [],
    }),
  };
}

interface CallResult {
  result?: unknown;
  error?: { code: number; message: string };
}

class Client {
  private sock!: net.Socket;
  private buf = "";
  private nextId = 1;
  private readonly pending = new Map<number, (r: CallResult) => void>();

  async connect(path: string): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.sock = net.createConnection({ path }, resolve);
      this.sock.setEncoding("utf-8");
      this.sock.on("error", reject);
      this.sock.on("data", (c: string) => {
        this.buf += c;
        let nl: number;
        while ((nl = this.buf.indexOf("\n")) !== -1) {
          const line = this.buf.slice(0, nl);
          this.buf = this.buf.slice(nl + 1);
          if (!line.trim()) continue;
          const msg = JSON.parse(line) as CallResult & { id?: number; method?: string };
          if (typeof msg.id !== "number") continue; // notificaciones fuera
          const p = this.pending.get(msg.id);
          if (p) {
            this.pending.delete(msg.id);
            p({ result: msg.result, error: msg.error });
          }
        }
      });
    });
  }

  call(method: string, params: Record<string, unknown> = {}): Promise<CallResult> {
    const id = this.nextId++;
    return new Promise((resolve) => {
      this.pending.set(id, resolve);
      this.sock.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    });
  }

  close(): void {
    this.sock.destroy();
  }
}

let server: JarWinXIpcServer | null = null;
let client: Client | null = null;

function sockPath(): string {
  return join(tmpdir(), `jarwinx-chat-test-${process.pid}-${Math.random().toString(36).slice(2)}.sock`);
}

async function boot(opts: {
  tokens?: string[];
  aiml?: AimlLike | null;
  react?: ((text: string) => Promise<string>) | null;
  memory?: ConversationMemory | null;
}): Promise<{ llm: MockLlm; client: Client; memory: ConversationMemory | null }> {
  const llm = new MockLlm(opts.tokens ?? ["res", "puesta"]);
  const path = sockPath();
  const memory = opts.memory ?? null;
  server = new JarWinXIpcServer({
    socketPath: path,
    llm,
    aiml: opts.aiml,
    memory,
    react: opts.react,
  });
  await server.listen();
  client = new Client();
  await client.connect(path);
  return { llm, client, memory };
}

afterEach(async () => {
  client?.close();
  client = null;
  await server?.close();
  server = null;
});

describe("shell.ping", () => {
  test("responde pong con timestamp", async () => {
    const { client } = await boot({});
    const r = await client.call("shell.ping");
    const result = r.result as { pong: boolean; t: number };
    expect(r.error).toBeUndefined();
    expect(result.pong).toBe(true);
    expect(typeof result.t).toBe("number");
  });
});

describe("aiml.match", () => {
  test("despacha jarwinx.aiml_match al handler de la capa", async () => {
    const { client } = await boot({ aiml: new MockAiml() });
    const r = await client.call("aiml.match", { text: "hola jarwinx" });
    const result = r.result as { matched: boolean; text: string };
    expect(result.matched).toBe(true);
    expect(result.text).toBe("¡Hola! Soy JarWinX.");
  });

  test("sin capa AIML devuelve ERR_NO_AIML (-32003)", async () => {
    const { client } = await boot({ aiml: null });
    const r = await client.call("aiml.match", { text: "hola" });
    expect(r.error?.code).toBe(-32003);
  });

  test("text es obligatorio", async () => {
    const { client } = await boot({ aiml: new MockAiml() });
    const r = await client.call("aiml.match", {});
    expect(r.error?.code).toBe(-32602);
  });
});

describe("tools.list / tools.call (jarwinx.aiml_match)", () => {
  test("tools.list anuncia jarwinx.aiml_match con su esquema", async () => {
    const { client } = await boot({ aiml: new MockAiml() });
    const r = await client.call("tools.list");
    const result = r.result as { tools: Array<{ name: string; inputSchema: { required: string[] } }> };
    expect(result.tools.length).toBe(1);
    expect(result.tools[0]!.name).toBe("jarwinx.aiml_match");
    expect(result.tools[0]!.inputSchema.required).toContain("text");
  });

  test("tools.call enruta jarwinx.aiml_match al handler", async () => {
    const { client } = await boot({ aiml: new MockAiml() });
    const r = await client.call("tools.call", { name: "jarwinx.aiml_match", arguments: { text: "hola" } });
    const result = r.result as { matched: boolean; text: string };
    expect(result.matched).toBe(true);
    expect(result.text).toBe("¡Hola! Soy JarWinX.");
  });

  test("tools.call con tool desconocida → ERR_METHOD_NOT_FOUND (-32601)", async () => {
    const { client } = await boot({ aiml: new MockAiml() });
    const r = await client.call("tools.call", { name: "no.existe", arguments: {} });
    expect(r.error?.code).toBe(-32601);
  });

  test("tools.list sin capa AIML devuelve lista vacía", async () => {
    const { client } = await boot({ aiml: null });
    const r = await client.call("tools.list");
    expect((r.result as { tools: unknown[] }).tools.length).toBe(0);
  });
});

describe("jarwinx.chat", () => {
  test("ruta AIML determinista cuando la base resuelve", async () => {
    const { llm, client } = await boot({ aiml: new MockAiml() });
    const r = await client.call("jarwinx.chat", { text: "hola jarwinx" });
    const result = r.result as { reply: string; source: string; sessionId: string };
    expect(result.source).toBe("aiml");
    expect(result.reply).toBe("¡Hola! Soy JarWinX.");
    expect(llm.received.length).toBe(0); // el LLM no se toca
  });

  test("cae al LLM con sesión implícita cuando AIML no resuelve", async () => {
    const { llm, client } = await boot({ aiml: new MockAiml(), tokens: ["42"] });
    const r = await client.call("jarwinx.chat", { text: "cuánto es 6x7" });
    const result = r.result as { reply: string; source: string; sessionId: string };
    expect(result.source).toBe("llm");
    expect(result.reply).toBe("42");
    expect(result.sessionId.length).toBeGreaterThan(0);
    expect(llm.received.length).toBe(1);
  });

  test("la sesión conserva historial entre turnos", async () => {
    const { llm, client } = await boot({ tokens: ["ok"] });
    const r1 = await client.call("jarwinx.chat", { text: "primero" });
    const sid = (r1.result as { sessionId: string }).sessionId;
    await client.call("jarwinx.chat", { text: "segundo", sessionId: sid });
    const second = llm.received[1];
    if (!second) throw new Error("segunda llamada LLM ausente");
    const contents = second.map((m) => m.content);
    expect(contents).toContain("primero");
    expect(contents).toContain("segundo");
  });

  test("sessionId desconocida → ERR_NO_SESSION (-32002)", async () => {
    const { client } = await boot({});
    const r = await client.call("jarwinx.chat", { text: "x", sessionId: "nope" });
    expect(r.error?.code).toBe(-32002);
  });

  test("ruta ReAct cuando el shell inyecta Conversation.ask", async () => {
    const asked: string[] = [];
    const { llm, client } = await boot({
      aiml: new MockAiml(),
      react: async (text) => {
        asked.push(text);
        return `react:${text}`;
      },
    });
    const r = await client.call("jarwinx.chat", { text: "abre el editor" });
    const result = r.result as { reply: string; source: string };
    expect(result.source).toBe("react");
    expect(result.reply).toBe("react:abre el editor");
    expect(asked).toEqual(["abre el editor"]);
    expect(llm.received.length).toBe(0);
  });

  test("react:false fuerza la ruta de sesión", async () => {
    const { client } = await boot({
      tokens: ["directo"],
      react: async () => "no debería usarse",
    });
    const r = await client.call("jarwinx.chat", { text: "x", react: false });
    expect((r.result as { source: string }).source).toBe("llm");
    expect((r.result as { reply: string }).reply).toBe("directo");
  });
});


describe("memoria conversacional (memory.*)", () => {
  test("jarwinx.chat persiste el turno y memory.recent lo devuelve", async () => {
    const memory = new ConversationMemory({ fs: memFs(), path: "/m.jsonl" });
    const { client } = await boot({ aiml: new MockAiml(), memory });
    await client.call("jarwinx.chat", { text: "hola jarwinx", speaker: "Xavier" });
    const r = await client.call("memory.recent", { limit: 10 });
    const turns = (r.result as { turns: Array<{ speaker: string }> }).turns;
    expect(turns.length).toBe(2);
    expect(turns[0]!.speaker).toBe("Xavier");
  });

  test("memory.remember + memory.profile recuerdan a la persona", async () => {
    const memory = new ConversationMemory({ fs: memFs(), path: "/m.jsonl" });
    const { client } = await boot({ aiml: new MockAiml(), memory });
    await client.call("memory.remember", { speaker: "Ana", key: "ciudad", value: "Vigo" });
    const r = await client.call("memory.profile", { speaker: "Ana" });
    expect((r.result as { profile: Record<string, string> }).profile.ciudad).toBe("Vigo");
  });

  test("tools.call jarwinx.memory_recall recupera por RAG", async () => {
    const memory = new ConversationMemory({ fs: memFs(), path: "/m.jsonl" });
    const { client } = await boot({ aiml: new MockAiml(), memory });
    await client.call("memory.append", { role: "user", text: "uso nginx en producción", speaker: "Xavier" });
    const r = await client.call("tools.call", { name: "jarwinx.memory_recall", arguments: { query: "qué servidor uso" } });
    expect((r.result as { hits: unknown[] }).hits.length).toBeGreaterThan(0);
  });

  test("sin memoria, memory.recall devuelve ERR_NO_MEMORY (-32004)", async () => {
    const { client } = await boot({ aiml: new MockAiml(), memory: null });
    const r = await client.call("memory.recall", { query: "x" });
    expect(r.error?.code).toBe(-32004);
  });
});
