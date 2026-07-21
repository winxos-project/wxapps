// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Tests del cliente JMAP contra un transporte simulado (sin red). Cubre el
// round-trip sesión → Email/query → Email/get (back-ref #ids) → Email/set flags,
// el mapeo a `Message`, y el stub criptográfico.

import { describe, expect, test } from "bun:test";
import { CAP_MAIL, JmapClient, wellKnownUrl } from "../src/jmap/client.ts";
import { JmapMail, KEYWORD_SEEN, toMessage, type JmapEmail } from "../src/jmap/mail.ts";
import { StubMailCryptoProvider } from "../src/jmap/crypto.ts";
import type { HttpRequest, HttpResponse, Transport } from "../src/jmap/transport.ts";

/** Transporte simulado: enruta por (método, URL sufijo) a respuestas guionadas. */
class MockTransport implements Transport {
  sent: HttpRequest[] = [];
  constructor(private readonly handler: (req: HttpRequest) => HttpResponse) {}
  async send(req: HttpRequest): Promise<HttpResponse> {
    this.sent.push(req);
    return this.handler(req);
  }
}

const ok = (obj: unknown): HttpResponse => ({
  status: 200,
  headers: { "content-type": "application/json" },
  text: JSON.stringify(obj),
});

const SESSION = {
  capabilities: { "urn:ietf:params:jmap:core": {}, [CAP_MAIL]: {} },
  accounts: { acc1: { name: "Ada", isPersonal: true, isReadOnly: false, accountCapabilities: {} } },
  primaryAccounts: { [CAP_MAIL]: "acc1" },
  username: "ada@winx.eu",
  apiUrl: "https://mail.winx.eu/jmap/api",
  downloadUrl: "https://mail.winx.eu/dl",
  uploadUrl: "https://mail.winx.eu/up",
  state: "s1",
};

function mkEmail(over: Partial<JmapEmail>): JmapEmail {
  return {
    id: "E1",
    mailboxIds: { "mbx-inbox": true },
    keywords: {},
    from: [{ name: "Ada", email: "ada@winx.eu" }],
    to: [{ name: null, email: "bob@winx.eu" }],
    subject: "Hola",
    receivedAt: "2026-06-16T09:00:00Z",
    messageId: ["<m1@winx.eu>"],
    inReplyTo: null,
    references: null,
    ...over,
  };
}

describe("JmapClient sesión", () => {
  test("wellKnownUrl normaliza el host", () => {
    expect(wellKnownUrl("https://mail.winx.eu/")).toBe("https://mail.winx.eu/.well-known/jmap");
  });

  test("connect descubre sesión y cuenta primaria", async () => {
    const t = new MockTransport((req) => {
      expect(req.url).toBe("https://mail.winx.eu/.well-known/jmap");
      expect(req.headers.Authorization).toBe("Bearer tok");
      return ok(SESSION);
    });
    const client = new JmapClient({ host: "https://mail.winx.eu", authToken: "tok", transport: t });
    const s = await client.connect();
    expect(s.apiUrl).toBe("https://mail.winx.eu/jmap/api");
    expect(client.primaryAccountId()).toBe("acc1");
  });
});

describe("JmapMail round-trip query→get→set", () => {
  test("queryEmails envía back-ref #ids y mapea a Message", async () => {
    let apiBody: unknown;
    const t = new MockTransport((req) => {
      if (req.url.endsWith("/.well-known/jmap")) return ok(SESSION);
      apiBody = JSON.parse(req.body!);
      return ok({
        sessionState: "s1",
        methodResponses: [
          ["Email/query", { ids: ["E1"], position: 0 }, "q"],
          ["Email/get", { list: [mkEmail({ keywords: { [KEYWORD_SEEN]: true } })] }, "g"],
        ],
      });
    });
    const client = new JmapClient({ host: "https://mail.winx.eu", authToken: "tok", transport: t });
    await client.connect();
    const mail = new JmapMail(client);
    const msgs = await mail.queryEmails({ filter: { inMailbox: "mbx-inbox" }, limit: 20 });

    // La petición usó back-reference #ids sobre el resultado de Email/query.
    const calls = (apiBody as { methodCalls: unknown[] }).methodCalls as unknown[][];
    const getArgs = calls[1]![1] as Record<string, unknown>;
    expect(getArgs["#ids"]).toEqual({ resultOf: "q", name: "Email/query", path: "/ids" });

    expect(msgs.length).toBe(1);
    expect(msgs[0]!.from).toEqual({ name: "Ada", email: "ada@winx.eu" });
    expect(msgs[0]!.subject).toBe("Hola");
    expect(msgs[0]!.read).toBe(true);
    expect(msgs[0]!.messageId).toBe("<m1@winx.eu>");
    expect(msgs[0]!.date).toBe(Date.UTC(2026, 5, 16, 9, 0, 0));
  });

  test("setSeen emite Email/set con patch de keyword", async () => {
    let body: unknown;
    const t = new MockTransport((req) => {
      if (req.url.endsWith("/.well-known/jmap")) return ok(SESSION);
      body = JSON.parse(req.body!);
      return ok({ sessionState: "s1", methodResponses: [["Email/set", { updated: { E1: null } }, "u"]] });
    });
    const client = new JmapClient({ host: "https://mail.winx.eu", authToken: "tok", transport: t });
    await client.connect();
    await new JmapMail(client).setSeen("E1", true);
    const call = (body as { methodCalls: unknown[][] }).methodCalls[0]!;
    expect(call[0]).toBe("Email/set");
    expect((call[1] as Record<string, unknown>).update).toEqual({ E1: { "keywords/$seen": true } });
  });

  test("setSeen propaga notUpdated como error", async () => {
    const t = new MockTransport((req) => {
      if (req.url.endsWith("/.well-known/jmap")) return ok(SESSION);
      return ok({
        sessionState: "s1",
        methodResponses: [["Email/set", { notUpdated: { E1: { type: "forbidden" } } }, "u"]],
      });
    });
    const client = new JmapClient({ host: "https://mail.winx.eu", authToken: "tok", transport: t });
    await client.connect();
    await expect(new JmapMail(client).setSeen("E1", true)).rejects.toThrow("forbidden");
  });

  test("getEmailBody devuelve texto desde bodyValues", async () => {
    const t = new MockTransport((req) => {
      if (req.url.endsWith("/.well-known/jmap")) return ok(SESSION);
      return ok({
        sessionState: "s1",
        methodResponses: [
          [
            "Email/get",
            {
              list: [
                mkEmail({
                  textBody: [{ partId: "1", type: "text/plain" }],
                  bodyValues: { "1": { value: "cuerpo", isTruncated: false } },
                }),
              ],
            },
            "gb",
          ],
        ],
      });
    });
    const client = new JmapClient({ host: "https://mail.winx.eu", authToken: "tok", transport: t });
    await client.connect();
    const body = await new JmapMail(client).getEmailBody("E1");
    expect(body.text).toBe("cuerpo");
  });

  test("resultFor lanza en error de método", async () => {
    const t = new MockTransport((req) => {
      if (req.url.endsWith("/.well-known/jmap")) return ok(SESSION);
      return ok({ sessionState: "s1", methodResponses: [["error", { type: "unknownMethod" }, "x"]] });
    });
    const client = new JmapClient({ host: "https://mail.winx.eu", authToken: "tok", transport: t });
    await client.connect();
    const resp = await client.request([["Bogus/get", {}, "x"]]);
    expect(() => JmapClient.resultFor(resp, "x")).toThrow("unknownMethod");
  });
});

describe("toMessage mapeo", () => {
  test("usa id JMAP cuando falta messageId RFC5322", () => {
    const m = toMessage(mkEmail({ messageId: null }), () => "inbox");
    expect(m.messageId).toBe("E1");
    expect(m.folder).toBe("inbox");
  });
});

describe("StubMailCryptoProvider (frontera)", () => {
  test("encrypt/decrypt round-trip", async () => {
    const p = new StubMailCryptoProvider("openpgp");
    const pt = new TextEncoder().encode("secreto");
    const ct = await p.encrypt(pt, ["bob@winx.eu"]);
    expect(new TextDecoder().decode(await p.decrypt(ct))).toBe("secreto");
  });
  test("sign/verify round-trip", async () => {
    const p = new StubMailCryptoProvider("smime");
    const data = new TextEncoder().encode("m");
    const sig = await p.sign(data, "ada@winx.eu");
    const v = await p.verify(data, sig);
    expect(v.valid).toBe(true);
    expect(v.signer).toBe("ada@winx.eu");
  });
});
