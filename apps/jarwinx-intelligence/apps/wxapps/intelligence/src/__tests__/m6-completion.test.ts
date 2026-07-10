// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Tests M6 PRODUCTO — MCP transports, McpClient, McpConfigLoader, voz (audio),
// VCS (git), followup suggestions.
// Ejecutar: bun test __tests__/m6-completion.test.ts

import { describe, test, expect } from "bun:test";

import {
  MockTransport,
  HttpTransport,
  StdioTransport,
  WsTransport,
  SseTransport,
  createTransport,
  isLocalHost,
  McpTransportError,
} from "../agent/mcp/transports";
import type { ChildLike, WebSocketLike, EventSourceLike } from "../agent/mcp/transports";

import { McpClient } from "../agent/mcp/McpClient";
import {
  validateMcpServerConfig,
  parseSimpleYaml,
} from "../agent/mcp/McpConfigLoader";

import {
  MockTranscriptionProvider,
  WhisperCliProvider,
  summarizeMeeting,
  createAudioTools,
} from "../agent/tools/business/audio";
import type { ProcessRunner } from "../agent/tools/business/audio";

import {
  MockGitRunner,
  createGitTools,
  heuristicCommitMessage,
} from "../agent/tools/builtin/git";

import { FollowupSuggester } from "../agent/runtime/FollowupSuggester";

import { TaskStore } from "../agent/stores/TaskStore";
import type { LlmClient, LlmCompletionOptions } from "../agent/providers/LlmClient";

// ── Stub LLM controlable ────────────────────────────────────────────────────────

class StubLlm implements LlmClient {
  readonly modelId = "stub";
  constructor(private readonly reply: string) {}
  async complete(_o: LlmCompletionOptions): Promise<string> {
    return this.reply;
  }
  async *stream(_o: LlmCompletionOptions): AsyncIterable<string> {
    yield this.reply;
  }
}

// ── isLocalHost / privacidad ────────────────────────────────────────────────────

describe("M6 — privacidad de transportes", () => {
  test("isLocalHost acepta localhost/127.0.0.1 y rechaza públicos", () => {
    expect(isLocalHost("http://localhost:8080")).toBe(true);
    expect(isLocalHost("http://127.0.0.1:9000/rpc")).toBe(true);
    expect(isLocalHost("https://api.example.com")).toBe(false);
  });

  test("HttpTransport bloquea endpoint remoto sin allowRemote", () => {
    expect(() => new HttpTransport({ endpoint: "https://evil.example.com" })).toThrow(
      McpTransportError,
    );
  });

  test("HttpTransport permite remoto con allowRemote: true", () => {
    const t = new HttpTransport({
      endpoint: "https://api.example.com",
      allowRemote: true,
      fetchFn: async () => ({ ok: true, status: 200, json: async () => ({}), text: async () => "" }),
    });
    expect(t.kind).toBe("http");
  });
});

// ── HttpTransport ────────────────────────────────────────────────────────────────

describe("M6 — HttpTransport", () => {
  test("send hace POST y devuelve la respuesta JSON-RPC", async () => {
    let captured: { url: string; body: string } | null = null;
    const t = new HttpTransport({
      endpoint: "http://localhost:7000/rpc",
      fetchFn: async (url, init) => {
        captured = { url, body: init.body };
        return {
          ok: true,
          status: 200,
          json: async () => ({ jsonrpc: "2.0", id: 1, result: { ok: true } }),
          text: async () => "",
        };
      },
    });
    await t.start();
    const res = await t.send({ jsonrpc: "2.0", id: 1, method: "ping", params: {} });
    expect(res.result).toEqual({ ok: true });
    expect(captured!.url).toBe("http://localhost:7000/rpc");
    expect(JSON.parse(captured!.body).method).toBe("ping");
  });

  test("send lanza McpTransportError en HTTP no-ok", async () => {
    const t = new HttpTransport({
      endpoint: "http://localhost:7000/rpc",
      fetchFn: async () => ({ ok: false, status: 500, json: async () => ({}), text: async () => "" }),
    });
    await t.start();
    await expect(t.send({ jsonrpc: "2.0", id: 1, method: "ping" })).rejects.toThrow(
      McpTransportError,
    );
  });
});

// ── StdioTransport ──────────────────────────────────────────────────────────────

function makeFakeChild(): { child: ChildLike; emit(line: string): void; exit(code: number): void; written: string[] } {
  let lineCb: (l: string) => void = () => {};
  let exitCb: (c: number | null) => void = () => {};
  const written: string[] = [];
  const child: ChildLike = {
    writeLine: (l) => written.push(l),
    onLine: (cb) => { lineCb = cb; },
    onExit: (cb) => { exitCb = cb; },
    kill: () => {},
  };
  return {
    child,
    emit: (line) => lineCb(line),
    exit: (code) => exitCb(code),
    written,
  };
}

describe("M6 — StdioTransport", () => {
  test("correlaciona respuesta por id", async () => {
    const fake = makeFakeChild();
    const t = new StdioTransport({ command: "mcp-x", spawnFn: () => fake.child });
    await t.start();
    const p = t.send({ jsonrpc: "2.0", id: 42, method: "tools/list" });
    // El servidor responde por stdout.
    fake.emit(JSON.stringify({ jsonrpc: "2.0", id: 42, result: { tools: [] } }));
    const res = await p;
    expect(res.result).toEqual({ tools: [] });
    expect(JSON.parse(fake.written[0]).id).toBe(42);
  });

  test("notificaciones servidor→cliente llegan a onNotification", async () => {
    const fake = makeFakeChild();
    const t = new StdioTransport({ command: "mcp-x", spawnFn: () => fake.child });
    await t.start();
    const got: unknown[] = [];
    t.onNotification((n) => got.push(n));
    fake.emit(JSON.stringify({ jsonrpc: "2.0", method: "notifications/progress", params: { p: 1 } }));
    expect(got.length).toBe(1);
  });

  test("salida del proceso rechaza las peticiones pendientes", async () => {
    const fake = makeFakeChild();
    const t = new StdioTransport({ command: "mcp-x", spawnFn: () => fake.child });
    await t.start();
    const p = t.send({ jsonrpc: "2.0", id: 1, method: "slow" });
    fake.exit(1);
    await expect(p).rejects.toThrow(McpTransportError);
  });
});

// ── WsTransport ──────────────────────────────────────────────────────────────────

function makeFakeWs(): { factory: () => WebSocketLike; ws: WebSocketLike; sent: string[]; open(): void; emit(d: string): void } {
  const sent: string[] = [];
  const ws: WebSocketLike = {
    onopen: null, onmessage: null, onerror: null, onclose: null,
    send: (d) => sent.push(d),
    close: () => {},
  };
  return {
    ws,
    sent,
    factory: () => ws,
    open: () => ws.onopen?.(),
    emit: (d) => ws.onmessage?.({ data: d }),
  };
}

describe("M6 — WsTransport", () => {
  test("abre, envía y correlaciona por id", async () => {
    const fake = makeFakeWs();
    const t = new WsTransport({ url: "ws://localhost:9000", webSocketFactory: fake.factory });
    const startP = t.start();
    fake.open();
    await startP;
    const p = t.send({ jsonrpc: "2.0", id: 7, method: "tools/call" });
    fake.emit(JSON.stringify({ jsonrpc: "2.0", id: 7, result: "done" }));
    const res = await p;
    expect(res.result).toBe("done");
    expect(JSON.parse(fake.sent[0]).id).toBe(7);
  });
});

// ── SseTransport ─────────────────────────────────────────────────────────────────

describe("M6 — SseTransport", () => {
  test("POST envía, SSE entrega la respuesta", async () => {
    let onmsg: ((ev: { data: string }) => void) | null = null;
    const es: EventSourceLike = {
      onmessage: null, onerror: null,
      close: () => {},
    };
    const t = new SseTransport({
      sseUrl: "http://localhost:8000/sse",
      postUrl: "http://localhost:8000/rpc",
      eventSourceFactory: () => {
        // capturar el handler que SseTransport asigna
        Object.defineProperty(es, "onmessage", {
          get: () => onmsg,
          set: (v) => { onmsg = v; },
          configurable: true,
        });
        return es;
      },
      fetchFn: async () => ({ ok: true, status: 200, json: async () => ({}), text: async () => "" }),
    });
    await t.start();
    const p = t.send({ jsonrpc: "2.0", id: 3, method: "ping" });
    onmsg?.({ data: JSON.stringify({ jsonrpc: "2.0", id: 3, result: "pong" }) });
    const res = await p;
    expect(res.result).toBe("pong");
  });
});

// ── createTransport factory ──────────────────────────────────────────────────────

describe("M6 — createTransport", () => {
  test("construye el transporte correcto por kind", () => {
    const http = createTransport({ kind: "http", endpoint: "http://localhost:1/rpc" });
    expect(http.kind).toBe("http");
    const stdio = createTransport({ kind: "stdio", command: "x", spawnFn: () => makeFakeChild().child });
    expect(stdio.kind).toBe("stdio");
  });
});

// ── McpClient ────────────────────────────────────────────────────────────────────

describe("M6 — McpClient", () => {
  function serverTransport(): MockTransport {
    return new MockTransport()
      .on("initialize", () => ({
        protocolVersion: "2024-11-05",
        serverInfo: { name: "test-srv", version: "1.0" },
        capabilities: { tools: {}, prompts: {} },
      }))
      .on("tools/list", () => ({
        tools: [
          {
            name: "search",
            description: "Busca algo",
            inputSchema: { type: "object", properties: { q: { type: "string" } }, required: ["q"] },
          },
        ],
      }))
      .on("tools/call", (params) => ({ content: { echoed: params } }))
      .on("prompts/list", () => ({ prompts: [{ name: "greet" }] }));
  }

  test("connect hace initialize y guarda capabilities", async () => {
    const c = new McpClient(serverTransport(), { serverName: "srv" });
    const init = await c.connect();
    expect(init.protocolVersion).toBe("2024-11-05");
    expect(c.serverCapabilities.tools).toBeDefined();
  });

  test("toToolDefinitions mapea tools a L2 con prefijo de servidor", async () => {
    const c = new McpClient(serverTransport(), { serverName: "srv" });
    await c.connect();
    const defs = await c.toToolDefinitions();
    expect(defs.length).toBe(1);
    expect(defs[0]?.id).toBe("srv.search");
    expect(defs[0]?.trust).toBe("L2");
    expect(defs[0]?.schema.required).toEqual(["q"]);
  });

  test("callTool delega en el transporte", async () => {
    const c = new McpClient(serverTransport(), { serverName: "srv" });
    await c.connect();
    const out = (await c.callTool("search", { q: "hola" })) as { echoed: unknown };
    expect(out.echoed).toEqual({ name: "search", arguments: { q: "hola" } });
  });

  test("listPrompts respeta capabilities", async () => {
    const c = new McpClient(serverTransport(), { serverName: "srv" });
    await c.connect();
    const prompts = await c.listPrompts();
    expect(prompts.map((p) => p.name)).toEqual(["greet"]);
  });

  test("método desconocido produce McpTransportError", async () => {
    const c = new McpClient(new MockTransport().on("initialize", () => ({ protocolVersion: "x" })), {
      serverName: "srv",
    });
    await c.connect();
    await expect(c.listTools()).rejects.toThrow();
  });
});

// ── McpConfigLoader ──────────────────────────────────────────────────────────────

describe("M6 — McpConfigLoader", () => {
  test("valida config stdio correcta", () => {
    const r = validateMcpServerConfig({ name: "email", transport: "stdio", command: "mcp-email" });
    expect(r.valid).toBe(true);
  });

  test("rechaza transporte inválido y campos faltantes", () => {
    const r = validateMcpServerConfig({ name: "", transport: "carrier-pigeon" });
    expect(r.valid).toBe(false);
    expect(r.issues.some((i) => i.field === "name")).toBe(true);
    expect(r.issues.some((i) => i.field === "transport")).toBe(true);
  });

  test("http remoto sin allowRemote es inválido (ADR-0003)", () => {
    const r = validateMcpServerConfig({ name: "x", transport: "http", endpoint: "https://remote.example.com/rpc" });
    expect(r.valid).toBe(false);
    expect(r.issues.some((i) => i.field === "endpoint")).toBe(true);
  });

  test("parseSimpleYaml parsea claves, listas, booleanos y números", () => {
    const yaml = [
      "name: email",
      "transport: stdio",
      "command: mcp-email",
      "args:",
      "  - --imap",
      "  - --tls",
      "enabled: false",
      "port: 993",
    ].join("\n");
    const parsed = parseSimpleYaml(yaml);
    expect(parsed["name"]).toBe("email");
    expect(parsed["args"]).toEqual(["--imap", "--tls"]);
    expect(parsed["enabled"]).toBe(false);
    expect(parsed["port"]).toBe(993);
  });

  test("config parseada del YAML valida correctamente", () => {
    const parsed = parseSimpleYaml("name: ws\ntransport: ws\nendpoint: ws://localhost:9/rpc");
    const r = validateMcpServerConfig(parsed);
    expect(r.valid).toBe(true);
  });
});

// ── Voz ──────────────────────────────────────────────────────────────────────────

describe("M6 — audio/voz", () => {
  test("MockTranscriptionProvider devuelve texto y segmentos", async () => {
    const p = new MockTranscriptionProvider();
    const r = await p.transcribe("/audio/reunion.mp3");
    expect(r.text.length).toBeGreaterThan(0);
    expect(r.language).toBe("es");
    expect(r.segments.length).toBeGreaterThan(0);
  });

  test("summarizeMeeting extrae resumen y action items del JSON del LLM", async () => {
    const transcript = await new MockTranscriptionProvider().transcribe("/a.mp3");
    const llm = new StubLlm('{"resumen":"Reunión sobre facturas","acciones":["Enviar factura","Revisar contrato"]}');
    const sum = await summarizeMeeting(transcript, llm);
    expect(sum.summary).toContain("facturas");
    expect(sum.actionItems).toEqual(["Enviar factura", "Revisar contrato"]);
  });

  test("audio.summarize crea tareas por cada action item", async () => {
    const taskStore = new TaskStore();
    const tools = createAudioTools({
      transcription: new MockTranscriptionProvider(),
      llm: new StubLlm('{"resumen":"x","acciones":["Acción 1","Acción 2"]}'),
      taskStore,
    });
    const summarize = tools.find((t) => t.id === "audio.summarize")!;
    const res = (await summarize.run({ filePath: "/r.mp3", createTasks: true })) as {
      createdTaskIds: string[];
    };
    expect(res.createdTaskIds.length).toBe(2);
    expect(taskStore.size).toBe(2);
  });

  test("WhisperCliProvider parsea la salida JSON del binario", async () => {
    const runner: ProcessRunner = {
      run: async () => ({
        stdout: JSON.stringify({
          text: "hola mundo",
          segments: [{ start: 0, end: 2, text: "hola mundo" }],
        }),
        exitCode: 0,
      }),
    };
    const provider = new WhisperCliProvider(runner, "whisper-medium");
    const r = await provider.transcribe("/a.wav");
    expect(r.text).toBe("hola mundo");
    expect(r.model).toBe("whisper-medium");
    expect(r.durationSec).toBe(2);
  });

  test("audio.transcribe es L2 con confirmación first_time", () => {
    const [transcribe] = createAudioTools({
      transcription: new MockTranscriptionProvider(),
      llm: new StubLlm(""),
    });
    expect(transcribe.trust).toBe("L2");
    expect(transcribe.requiresConfirmation).toBe("first_time");
  });
});

// ── VCS / git ────────────────────────────────────────────────────────────────────

describe("M6 — VCS/git", () => {
  test("git.status devuelve rama y ficheros", async () => {
    const [status] = createGitTools({ git: new MockGitRunner() });
    const r = (await status.run({ repoPath: "." })) as { branch: string; staged: unknown[] };
    expect(r.branch).toBe("main");
    expect(r.staged.length).toBe(1);
  });

  test("git tools de lectura son L1/C0", () => {
    const tools = createGitTools({ git: new MockGitRunner() });
    const status = tools.find((t) => t.id === "git.status")!;
    expect(status.trust).toBe("L1");
    expect(status.cLevel).toBe("C0");
  });

  test("commit_message_generate usa el LLM cuando está disponible", async () => {
    const tools = createGitTools({
      git: new MockGitRunner(),
      llm: new StubLlm("feat(file): añadir constante x"),
    });
    const commit = tools.find((t) => t.id === "git.commit_message_generate")!;
    const r = (await commit.run({ repoPath: "." })) as { message: string; source: string };
    expect(r.message).toBe("feat(file): añadir constante x");
    expect(r.source).toBe("llm");
  });

  test("commit_message_generate cae a heurístico sin LLM", async () => {
    const tools = createGitTools({ git: new MockGitRunner() });
    const commit = tools.find((t) => t.id === "git.commit_message_generate")!;
    const r = (await commit.run({ repoPath: "." })) as { source: string };
    expect(r.source).toBe("heuristic");
  });

  test("commit falla si no hay cambios staged", async () => {
    const tools = createGitTools({
      git: new MockGitRunner({ staged: [], clean: true }),
    });
    const commit = tools.find((t) => t.id === "git.commit_message_generate")!;
    await expect(commit.run({ repoPath: "." })).rejects.toThrow();
  });

  test("heuristicCommitMessage produce Conventional Commit", () => {
    const msg = heuristicCommitMessage("diff", {
      branch: "main",
      staged: [{ path: "src/a.ts", status: "added" }],
      unstaged: [],
      ahead: 0,
      behind: 0,
      clean: false,
    });
    expect(msg.startsWith("feat")).toBe(true);
  });
});

// ── Followup suggestions ─────────────────────────────────────────────────────────

describe("M6 — FollowupSuggester", () => {
  test("usa el array JSON del LLM", async () => {
    const s = new FollowupSuggester({ llm: new StubLlm('["¿A?","¿B?","¿C?","¿D?"]'), max: 3 });
    const out = await s.suggest([{ role: "assistant", content: "respuesta" }]);
    expect(out).toEqual(["¿A?", "¿B?", "¿C?"]);
  });

  test("cae a heurístico temático sin LLM", async () => {
    const s = new FollowupSuggester();
    const out = await s.suggest([{ role: "user", content: "Tengo una factura pendiente" }]);
    expect(out.length).toBeGreaterThan(0);
    expect(out.join(" ").toLowerCase()).toContain("factura");
  });

  test("historial vacío devuelve []", async () => {
    const s = new FollowupSuggester();
    expect(await s.suggest([])).toEqual([]);
  });
});
