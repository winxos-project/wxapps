// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// renderer.test.ts — cobertura de los tags AIML estándar del renderer,
// incluidos los añadidos para completar el motor (<think>, <sr/>, <condition>,
// <person>, <date/>).

import { describe, expect, test } from "bun:test";
import { render, type RenderContext } from "../renderer";

function ctx(over: Partial<RenderContext> = {}): RenderContext {
  return {
    stars: over.stars ?? [],
    bot: over.bot ?? { name: "JarWinX" },
    session: over.session ?? new Map<string, string>(),
    resolveSrai: over.resolveSrai ?? ((s) => `SRAI:${s}`),
  };
}

describe("renderer — tags estándar", () => {
  test("<star/> y <star index>", () => {
    expect(render("hola <star/>", ctx({ stars: ["mundo"] })).text).toBe("hola mundo");
    expect(render("<star index=\"2\"/>", ctx({ stars: ["a", "b"] })).text).toBe("b");
  });

  test("<bot name>", () => {
    expect(render("soy <bot name=\"name\"/>", ctx()).text).toBe("soy JarWinX");
  });

  test("<set>/<get> de sesión", () => {
    const c = ctx();
    expect(render("<set name=\"tema\">oscuro</set>", c).text).toBe("oscuro");
    expect(c.session.get("tema")).toBe("oscuro");
    expect(render("tema: <get name=\"tema\"/>", c).text).toBe("tema: oscuro");
  });

  test("<random> elige una rama", () => {
    const out = render("<random><li>uno</li><li>dos</li></random>", ctx()).text;
    expect(["uno", "dos"]).toContain(out);
  });

  test("<srai> re-consulta", () => {
    expect(render("<srai>FOO</srai>", ctx()).text).toBe("SRAI:FOO");
  });

  test("<oob><tool> extrae intención y no habla", () => {
    const r = render("ok <oob><tool name=\"app.open\">{\"id\":\"<star/>\"}</tool></oob>", ctx({ stars: ["firefox"] }));
    expect(r.text).toBe("ok");
    expect(r.intents).toEqual([{ tool: "app.open", args: { id: "firefox" } }]);
  });
});

describe("renderer — tags añadidos", () => {
  test("<think> aplica <set> pero no produce texto", () => {
    const c = ctx();
    const r = render("hecho<think><set name=\"flag\">1</set></think>", c);
    expect(r.text).toBe("hecho");
    expect(c.session.get("flag")).toBe("1");
  });

  test("<sr/> ≡ <srai><star/></srai>", () => {
    expect(render("<sr/>", ctx({ stars: ["abrir"] })).text).toBe("SRAI:abrir");
  });

  test("<condition> forma A (name+value)", () => {
    const yes = ctx({ session: new Map([["tema", "oscuro"]]) });
    expect(render("<condition name=\"tema\" value=\"oscuro\">ya está oscuro</condition>", yes).text)
      .toBe("ya está oscuro");
    const no = ctx({ session: new Map([["tema", "claro"]]) });
    expect(render("<condition name=\"tema\" value=\"oscuro\">x</condition>", no).text).toBe("");
  });

  test("<condition> forma B (ramas <li> + default)", () => {
    const tpl = "<condition name=\"n\"><li value=\"1\">uno</li><li value=\"2\">dos</li><li>otro</li></condition>";
    expect(render(tpl, ctx({ session: new Map([["n", "2"]]) })).text).toBe("dos");
    expect(render(tpl, ctx({ session: new Map([["n", "9"]]) })).text).toBe("otro");
  });

  test("<person> intercambia pronombres 1ª/2ª", () => {
    expect(render("<person>yo tengo</person>", ctx()).text).toBe("tú tienes");
    expect(render("<person>tú eres</person>", ctx()).text).toBe("yo soy");
  });

  test("<date/> produce una fecha no vacía", () => {
    const out = render("hoy es <date/>", ctx()).text;
    expect(out.startsWith("hoy es ")).toBe(true);
    expect(out.length).toBeGreaterThan("hoy es ".length + 3);
  });
});
