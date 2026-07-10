// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
// jarwinx-flow types — recipe .jxf format (ADR-0027)

export type TriggerType = "cron" | "event" | "webhook" | "manual";
export type ActionType = "aki-tool" | "http" | "shell" | "notify" | "set-var";

export interface CronTrigger {
  type: "cron";
  schedule: string; // cron expression e.g. "0 9 * * 1-5"
  timezone?: string;
}

export interface EventTrigger {
  type: "event";
  event: string; // e.g. "file.created", "network.connected"
  filter?: Record<string, unknown>;
}

export interface WebhookTrigger {
  type: "webhook";
  path: string; // e.g. "/hooks/my-recipe"
  secret?: string;
}

export interface ManualTrigger {
  type: "manual";
}

export type Trigger = CronTrigger | EventTrigger | WebhookTrigger | ManualTrigger;

export interface AkiToolAction {
  type: "aki-tool";
  tool: string;
  args: Record<string, unknown>;
}

export interface HttpAction {
  type: "http";
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  url: string;
  headers?: Record<string, string>;
  body?: unknown;
  outputVar?: string;
}

export interface ShellAction {
  type: "shell";
  command: string;
  outputVar?: string;
}

export interface NotifyAction {
  type: "notify";
  title: string;
  body: string;
  icon?: string;
}

export interface SetVarAction {
  type: "set-var";
  name: string;
  value: unknown;
}

export type Action = AkiToolAction | HttpAction | ShellAction | NotifyAction | SetVarAction;

export interface RecipeStep {
  id: string;
  name: string;
  action: Action;
  condition?: string; // e.g. "{{lastResult.status}} === 200"
  onError?: "stop" | "continue" | "retry";
  retries?: number;
}

export interface Recipe {
  id: string;
  name: string;
  description?: string;
  version: 1;
  enabled: boolean;
  trigger: Trigger;
  steps: RecipeStep[];
  tags?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface RecipeRun {
  runId: string;
  recipeId: string;
  startedAt: string;
  finishedAt?: string;
  status: "running" | "success" | "error" | "cancelled";
  stepResults: Array<{
    stepId: string;
    status: "pending" | "running" | "success" | "error" | "skipped";
    output?: unknown;
    error?: string;
    durationMs?: number;
  }>;
}
