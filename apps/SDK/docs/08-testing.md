# 08 — Testing

> Tres capas de tests: **unit** (Bun test + Testing Library), **visual** (screenshot regression) y **integration** (QEMU con WinX real).

---

## 1. Unit tests con `bun:test`

`winx-jr` incluye `bun:test`, una versión cero-config de Jest/Vitest. No instales nada extra.

```bash
bun test                          # ejecuta todos
bun test --watch                  # watch mode
bun test src/App.test.tsx         # un archivo
bun test --coverage               # con cobertura
```

### Ejemplo

```tsx
// src/App.test.tsx
import { describe, it, expect, beforeEach } from "bun:test";
import { render, screen, fireEvent } from "@testing-library/react";
import { AKIMock } from "@winx/aki/testing";
import App from "./App";

describe("App", () => {
  beforeEach(() => {
    AKIMock.setup({
      "fs.write_file": async () => undefined,
      "notifications.send": async () => undefined,
    });
  });

  it("renderiza el título", () => {
    render(<App />);
    expect(screen.getByText("Mi Primera App")).toBeDefined();
  });

  it("guarda al pulsar el botón", async () => {
    render(<App />);
    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Hola" },
    });
    fireEvent.click(screen.getByText("Guardar"));

    expect(AKIMock.wasCalled("fs.write_file")).toBe(true);
    expect(AKIMock.callsTo("notifications.send")[0].args.title).toBe("Guardado");
  });
});
```

### `AKIMock` API

```ts
AKIMock.setup({ "tool.name": async (args) => result });   // configurar respuestas
AKIMock.wasCalled("tool.name"): boolean                   // ¿se llamó?
AKIMock.callsTo("tool.name"): Array<{ args, result }>     // todas las llamadas
AKIMock.reset()                                            // limpiar entre tests
AKIMock.fail("tool.name", new AKIError("PERMISSION_DENIED"))  // simular fallo
```

---

## 2. Visual regression

```bash
bun run test:visual            # captura + compara contra baseline
bun run test:visual --update   # actualiza el baseline (después de cambios UI intencionados)
```

Usa `perceptualdiff`. Los baselines se guardan en `tests/__snapshots__/visual/`.

```ts
// tests/visual/app.visual.ts
import { test } from "@winx/testing/visual";

test("home page light", async ({ page, theme }) => {
  await theme.set("light");
  await page.goto("/");
  await expect(page).toMatchScreenshot("home-light.png");
});

test("home page dark", async ({ page, theme }) => {
  await theme.set("dark");
  await page.goto("/");
  await expect(page).toMatchScreenshot("home-dark.png");
});
```

**Mínimo obligatorio**: capturas en `light`, `dark` y `high-contrast`.

---

## 3. Integration tests en QEMU

Levanta una imagen QEMU con WinX real y ejecuta tu app contra el AKI real:

```powershell
# Desde PowerShell 7 (host Windows)
make qemu-test ARCH=x86_64 APP=mi-app
make qemu-test ARCH=aarch64 APP=mi-app
```

Esto:

1. Compila tu `.wxapp` en ambas arquitecturas.
2. Lanza QEMU con la última ISO de desarrollo WinX.
3. Instala tu `.wxapp`.
4. Ejecuta `tests/integration/smoke.test.ts` contra el WinX real (no mocks).
5. Captura screenshots y logs.

```ts
// tests/integration/smoke.test.ts
import { test, expect } from "@winx/testing/integration";

test("la app arranca y guarda un archivo", async ({ wxapp, fs }) => {
  await wxapp.launch("com.tuempresa.mi-app");
  await wxapp.waitForReady();

  await wxapp.click("button:has-text('Guardar')");
  await wxapp.waitForNotification({ title: "Guardado" });

  const content = await fs.readFile("~/Documents/nota.txt");
  expect(content).toContain("...");
});
```

---

## 4. Testing en CI

`.github/workflows/wxapp-ci.yml` recomendado (la plantilla `desktop-app` lo incluye):

```yaml
jobs:
  test:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v1
        with: { bun-version: latest }
      - run: bun install
      - run: bun run lint
      - run: bun run typecheck
      - run: bun test

  build-multi-arch:
    needs: test
    strategy:
      matrix:
        arch: [x86_64, aarch64]
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4
      - uses: oven-sh/setup-bun@v1
      - run: bun install
      - run: bun run build:native:${{ matrix.arch }}
      - uses: actions/upload-artifact@v4
        with:
          name: wxapp-${{ matrix.arch }}
          path: dist/*.wxapp
```

---

## 5. Cobertura mínima requerida para publicar en Store

| Métrica | Mínimo |
| --- | --- |
| Tests unitarios | 60% líneas |
| Visual regression | light + dark + high-contrast |
| Build x86_64 | ✅ pasa |
| Build aarch64 | ✅ pasa |
| QEMU smoke test | ✅ pasa en ambas arch |
| Reproducible build | hash idéntico en 2 runners |

El Store rechaza paquetes que no cumplan. Ver [docs/07_WinX_StoreAndUpdate.md §4](../../docs/07_WinX_StoreAndUpdate.md).
