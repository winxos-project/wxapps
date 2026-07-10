// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX Project Contributors

import type { AkiBridge } from "@winx/aki";
import type { LlmClient } from "./LlmClient";
import { MockLlmClient } from "./MockLlmClient";
import { JarWinXLlmClient } from "./JarWinXLlmClient";
import { JarWinXShellClient } from "./JarWinXShellClient";
import { resolveDefaultModelId } from "./model-selection";
import { ALIALlmClient } from "./ALIALlmClient";
import { Phi4EsProvider } from "./Phi4EsProvider";

/**
 * Crea el cliente LLM síncrono (validación URL en constructor).
 * El health-check async se realiza por separado con `checkLlmHealth()`. M8.
 *
 * Orden de resolución:
 * 1. WINX_DEV_MOCK=1 → MockLlmClient
 * 1b. WINX_LLM_PROVIDER="alia" → ALIALlmClient (castellano, ADR-0042;
 *     lo fija Settings > IA o el entorno; siempre endpoint local)
 * 1c. WINX_LLM_PROVIDER="phi4" → Phi4EsProvider (Phi-4-mini-es, M1.3;
 *     function calling nativo <|tool_call|>, español nativo, 128k ctx).
 *     WINX_PHI4_URL sobrescribe el endpoint (default: localhost:11434).
 * 2. `aki` presente y JARWINX_SHELL≠"0" → JarWinXShellClient (backend orquestador,
 *    ADR-0057). Es el camino preferente cuando jarwinx-shell está disponible; si
 *    no responde, `checkLlmHealth()` lo detecta y el llamador cae a Mock/HTTP.
 * 3. JARWINX_MODELS_URL → JarWinXLlmClient con esa URL
 * 4. localhost:11434 (Ollama default) → JarWinXLlmClient
 * 5. Fallback → MockLlmClient + warning en consola
 *
 * @param aki  Puente AKI opcional. Si se proporciona, habilita el camino
 *             jarwinx-shell (ADR-0057). Los llamadores sin AKI mantienen el
 *             comportamiento previo (HTTP/Mock).
 */
export function createLlmClient(aki?: AkiBridge): LlmClient {
  const env = (typeof process !== "undefined" ? process.env : {}) as Record<
    string,
    string | undefined
  >;

  if (env["WINX_DEV_MOCK"] === "1") {
    return new MockLlmClient();
  }

  // ADR-0042: proveedor ALIA explícito (Settings > IA escribe
  // HKCU\Software\WinX\AI\Provider="alia"; winx-jr lo refleja en
  // WINX_LLM_PROVIDER). Selección de modelo por perfil HW en el cliente.
  if (env["WINX_LLM_PROVIDER"] === "alia") {
    try {
      return new ALIALlmClient(env["JARWINX_MODELS_URL"] ?? "http://127.0.0.1:11434");
    } catch (err) {
      console.warn(`[LlmClientFactory] ALIA rechazado: ${(err as Error).message} — siguiendo cadena estándar`);
    }
  }

  // M1.3: Phi-4-mini-es — function calling nativo, español nativo, 128k ctx.
  // Activar con WINX_LLM_PROVIDER=phi4 (o Settings > IA > Phi-4-mini-es).
  if (env["WINX_LLM_PROVIDER"] === "phi4") {
    return new Phi4EsProvider({
      baseUrl: env["WINX_PHI4_URL"] ?? env["JARWINX_MODELS_URL"] ?? "http://127.0.0.1:11434",
    });
  }

  if (aki && env["JARWINX_SHELL"] !== "0") {
    return new JarWinXShellClient(aki);
  }

  const modelId = resolveDefaultModelId(env);
  const modelsUrl = env["JARWINX_MODELS_URL"];

  if (modelsUrl) {
    try {
      return new JarWinXLlmClient(modelsUrl, modelId);
    } catch (err) {
      console.warn(`[LlmClientFactory] URL inválida (JARWINX_MODELS_URL): ${(err as Error).message}`);
    }
  }

  try {
    return new JarWinXLlmClient("http://127.0.0.1:11434", modelId);
  } catch (err) {
    console.warn(`[LlmClientFactory] localhost:11434 rechazado: ${(err as Error).message}`);
  }

  console.warn(
    "[LlmClientFactory] No se encontró servidor LLM accesible. " +
      "Usando MockLlmClient. Configura JARWINX_MODELS_URL para conectar con jarwinx-models-daemon."
  );
  return new MockLlmClient();
}

/**
 * Crea el cliente LLM y lo deja listo para usar. Cuando el preferido es
 * jarwinx-shell (ADR-0057) y NO responde, cae al camino HTTP/Mock para
 * preservar el "modo autónomo" de intelligence. Para el resto de clientes
 * mantiene el comportamiento de `createLlmClient` sin health-gate adicional.
 */
export async function createLlmClientChecked(aki?: AkiBridge): Promise<LlmClient> {
  const preferred = createLlmClient(aki);
  if (preferred instanceof JarWinXShellClient) {
    if (await checkLlmHealth(preferred)) return preferred;
    return createLlmClient(); // fallback sin AKI → HTTP/Mock
  }
  return preferred;
}

export async function checkLlmHealth(client: LlmClient): Promise<boolean> {
  if (client instanceof JarWinXShellClient) {
    const { ok, reason } = await client.healthCheck();
    if (!ok) {
      console.warn(
        `[LlmClientFactory] jarwinx-shell no responde — se recomienda caer a Mock/HTTP. ` +
          `Causa: ${reason ?? "desconocida"} (ADR-0057).`
      );
    }
    return ok;
  }
  if (client instanceof ALIALlmClient) {
    const { ok, reason } = await client.healthCheck();
    if (!ok) {
      console.warn(
        `[LlmClientFactory] ALIA no responde — usando MockLlmClient. Causa: ${reason ?? "desconocida"}. ` +
          "Verifica que Ollama/llama.cpp sirve los GGUF de ALIA (ADR-0042)."
      );
    }
    return ok;
  }
  if (client instanceof JarWinXLlmClient) {
    const { ok, reason } = await client.healthCheck();
    if (!ok) {
      console.warn(
        `[LlmClientFactory] Health-check fallido — usando MockLlmClient. Causa: ${reason ?? "desconocida"}. ` +
          "Configura JARWINX_MODELS_URL para conectar con jarwinx-models-daemon."
      );
    }
    return ok;
  }
  return true; // MockLlmClient / Phi4EsProvider siempre "saludables" desde este check
}
