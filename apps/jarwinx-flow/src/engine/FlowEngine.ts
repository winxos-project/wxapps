// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// FlowEngine — executes a Recipe step by step, propagating variables between
// steps and reporting progress via an optional callback.

import type { Recipe, RecipeRun } from "../types.ts";
import { createContext, evalCondition } from "./VarContext.ts";
import { runAction } from "./ActionRunner.ts";

/**
 * Executes all steps of a recipe in order.
 *
 * `onProgress` is called after each step change so the UI can render live
 * status updates (running → success/error/skipped).  The callback receives a
 * shallow copy of the current `RecipeRun` snapshot so React can detect the
 * reference change and re-render.
 *
 * Returns the final `RecipeRun` once all steps have completed or the run has
 * been aborted by an error.
 */
export async function executeRecipe(
  recipe: Recipe,
  onProgress?: (snapshot: RecipeRun) => void,
  initialVars?: Record<string, unknown>,
): Promise<RecipeRun> {
  const run: RecipeRun = {
    runId: `run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    recipeId: recipe.id,
    startedAt: new Date().toISOString(),
    status: "running",
    stepResults: recipe.steps.map((s) => ({ stepId: s.id, status: "pending" })),
  };

  const emit = (): void => onProgress?.({ ...run, stepResults: [...run.stepResults] });
  emit();

  const ctx = createContext();
  // Variables iniciales (p. ej. {{vars.event.text}} desde el EventBus —
  // nodo Speech Input, ADR-0036).
  if (initialVars) Object.assign(ctx.vars, initialVars);

  for (let i = 0; i < recipe.steps.length; i++) {
    const step = recipe.steps[i];

    // Condition check — skip step if expression evaluates to false
    if (step.condition) {
      try {
        if (!evalCondition(step.condition, ctx)) {
          run.stepResults[i] = { stepId: step.id, status: "skipped" };
          emit();
          continue;
        }
      } catch {
        // Malformed condition — skip and continue
        run.stepResults[i] = { stepId: step.id, status: "skipped", error: "condition parse error" };
        emit();
        continue;
      }
    }

    run.stepResults[i] = { stepId: step.id, status: "running" };
    emit();

    const retries = step.retries ?? 0;
    let lastError: string | undefined;
    let lastOutput: unknown;
    let succeeded = false;

    for (let attempt = 0; attempt <= retries; attempt++) {
      const start = Date.now();
      const result = await runAction(step.action, ctx);
      const durationMs = Date.now() - start;

      if (!result.error) {
        lastOutput = result.output;
        run.stepResults[i] = { stepId: step.id, status: "success", output: lastOutput, durationMs };
        succeeded = true;
        break;
      }

      lastError = result.error;
      lastOutput = result.output;

      if (attempt < retries) {
        // Brief pause before retry (100 ms × attempt)
        await new Promise<void>((res) => setTimeout(res, 100 * (attempt + 1)));
      } else {
        run.stepResults[i] = { stepId: step.id, status: "error", error: lastError, durationMs };
      }
    }

    if (succeeded) {
      ctx.lastResult = lastOutput;
      ctx.lastError = null;
      // Store output in named variable if the action declares outputVar
      const outputVar = (step.action as { outputVar?: string }).outputVar;
      if (outputVar) ctx.vars[outputVar] = lastOutput;
    } else {
      ctx.lastError = lastError ?? "unknown error";
      ctx.lastResult = lastOutput;
      emit();

      const policy = step.onError ?? "stop";
      if (policy === "stop") {
        run.status = "error";
        run.finishedAt = new Date().toISOString();
        emit();
        return run;
      }
      // "continue" — mark step error and keep going
    }

    emit();
  }

  run.status = "success";
  run.finishedAt = new Date().toISOString();
  emit();
  return run;
}
