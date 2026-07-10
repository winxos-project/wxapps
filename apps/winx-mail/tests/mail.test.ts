// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, expect, test } from "bun:test";
import { sanitizeEmailHtml } from "../src/sanitizeHtml.ts";
import { formatAddress, parseAddress, threadOf, unreadCount, type Message } from "../src/model.ts";

describe("sanitizeEmailHtml (anti-tracking)", () => {
  test("blocks remote images and counts them", () => {
    const r = sanitizeEmailHtml('<img src="https://t.example/pixel.gif"><p>hi</p>');
    expect(r.blocked).toBe(1);
    expect(r.html).not.toContain("https://t.example");
    expect(r.html).toContain("data-blocked-src");
  });
  test("strips scripts and on* handlers", () => {
    const r = sanitizeEmailHtml('<script>steal()</script><a onclick="x()">y</a>');
    expect(r.html).not.toContain("script");
    expect(r.html).not.toContain("onclick");
  });
  test("allowRemote keeps images", () => {
    const r = sanitizeEmailHtml('<img src="https://ok/a.png">', { allowRemote: true });
    expect(r.blocked).toBe(0);
    expect(r.html).toContain("https://ok/a.png");
  });
});

describe("address parsing", () => {
  test("name + email round-trip", () => {
    expect(parseAddress("Ada Lovelace <ada@winx.eu>")).toEqual({ name: "Ada Lovelace", email: "ada@winx.eu" });
    expect(parseAddress("bare@winx.eu")).toEqual({ email: "bare@winx.eu" });
    expect(formatAddress({ name: "Ada", email: "a@b" })).toBe("Ada <a@b>");
  });
});

describe("model", () => {
  const mk = (over: Partial<Message>): Message => ({
    id: "1", from: { email: "a@b" }, to: [], subject: "", date: 0,
    messageId: "m1", read: false, folder: "inbox", ...over,
  });
  test("unreadCount by folder", () => {
    const msgs = [mk({ messageId: "a", read: false }), mk({ messageId: "b", read: true }), mk({ messageId: "c", read: false, folder: "spam" })];
    expect(unreadCount(msgs)).toBe(2);
    expect(unreadCount(msgs, "inbox")).toBe(1);
  });
  test("threadOf groups replies under root", () => {
    const root = mk({ messageId: "root" });
    const reply = mk({ messageId: "r1", inReplyTo: "root", references: ["root"] });
    const t = threadOf([root, reply]);
    expect(t.get("root")!.length).toBe(2);
  });
});
