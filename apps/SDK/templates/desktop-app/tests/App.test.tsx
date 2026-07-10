// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { describe, it, expect, beforeEach } from "bun:test";
import { render, screen, fireEvent } from "@testing-library/react";
import { AKIMock } from "@winxos/aki/testing";
import App from "../src/App";

describe("App", () => {
  beforeEach(() => {
    AKIMock.reset();
    AKIMock.setup({
      "fs.write_file": async () => undefined,
      "notifications.send": async () => undefined,
    });
  });

  it("renders the heading", () => {
    render(<App />);
    expect(screen.getByText("Notas rápidas")).toBeDefined();
  });

  it("disables save when textarea is empty", () => {
    render(<App />);
    const button = screen.getByRole("button", { name: /guardar/i });
    expect(button.getAttribute("disabled")).not.toBeNull();
  });

  it("calls fs.write_file and notifications.send on save", async () => {
    render(<App />);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "hola" } });
    fireEvent.click(screen.getByRole("button", { name: /guardar/i }));

    // Esperar a que las promesas se resuelvan
    await new Promise((r) => setTimeout(r, 0));

    expect(AKIMock.wasCalled("fs.write_file")).toBe(true);
    expect(AKIMock.wasCalled("notifications.send")).toBe(true);
    const calls = AKIMock.callsTo("fs.write_file");
    expect(calls[0]?.args.content).toBe("hola");
  });
});
