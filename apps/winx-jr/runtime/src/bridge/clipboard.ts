// SPDX-License-Identifier: MIT
// clipboard.* — portapapeles del sistema (ADR-0062). Usa wl-clipboard
// (wl-paste/wl-copy), que habla ext-data-control-v1 / wl_data_device con el
// compositor. El historial y la política de privacidad viven en el panel
// (winx-panel/clipboard); aquí solo se lee/escribe la selección actual.

interface RunResult {
  ok: boolean;
  out: Uint8Array;
}

async function run(cmd: string[], stdin?: Uint8Array): Promise<RunResult> {
  try {
    const proc = Bun.spawn(cmd, {
      stdin: stdin ? "pipe" : "ignore",
      stdout: "pipe",
      stderr: "ignore",
    });
    if (stdin && proc.stdin) {
      proc.stdin.write(stdin);
      await proc.stdin.end();
    }
    const out = new Uint8Array(await new Response(proc.stdout).arrayBuffer());
    const code = await proc.exited;
    return { ok: code === 0, out };
  } catch {
    return { ok: false, out: new Uint8Array() };
  }
}

async function readText(): Promise<string> {
  const r = await run(["wl-paste", "--no-newline"]);
  return r.ok ? new TextDecoder().decode(r.out) : "";
}

async function writeText(text: string): Promise<Record<string, never>> {
  await run(["wl-copy"], new TextEncoder().encode(text));
  return {};
}

interface ClipboardContent {
  kind: "text" | "image" | "files";
  text?: string;
  imageBase64?: string;
  files?: string[];
}

async function read(): Promise<ClipboardContent> {
  const types = await run(["wl-paste", "--list-types"]);
  const list = types.ok ? new TextDecoder().decode(types.out) : "";
  if (/\bimage\/png\b/.test(list)) {
    const img = await run(["wl-paste", "--type", "image/png"]);
    if (img.ok && img.out.length > 0) {
      return { kind: "image", imageBase64: Buffer.from(img.out).toString("base64") };
    }
  }
  if (/\btext\/uri-list\b/.test(list)) {
    const u = await run(["wl-paste", "--type", "text/uri-list"]);
    const files = new TextDecoder()
      .decode(u.out)
      .split(/\r?\n/)
      .filter((l) => l && !l.startsWith("#"))
      .map((l) => l.replace(/^file:\/\//, ""));
    if (files.length > 0) return { kind: "files", files };
  }
  return { kind: "text", text: await readText() };
}

async function writeImage(imageBase64: string): Promise<Record<string, never>> {
  const bytes = Buffer.from(imageBase64, "base64");
  await run(["wl-copy", "--type", "image/png"], new Uint8Array(bytes));
  return {};
}

async function writeFiles(files: string[]): Promise<Record<string, never>> {
  const uris = files.map((f) => (f.startsWith("file://") ? f : `file://${f}`)).join("\n");
  await run(["wl-copy", "--type", "text/uri-list"], new TextEncoder().encode(uris));
  return {};
}

export async function handle(fn: string, params: Record<string, unknown>): Promise<unknown> {
  switch (fn) {
    case "readText":
      return readText();
    case "writeText":
      return writeText(typeof params.text === "string" ? params.text : "");
    case "read":
      return read();
    case "writeImage":
      return writeImage(typeof params.imageBase64 === "string" ? params.imageBase64 : "");
    case "writeFiles":
      return writeFiles(Array.isArray(params.files) ? (params.files as string[]) : []);
    default:
      throw new Error(`clipboard.${fn} not implemented`);
  }
}
