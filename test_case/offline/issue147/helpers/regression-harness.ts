// Package D regression harness: fixture-only Host entry, no product/provider calls.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { contentText } from "@earendil-works/pi-ai";
import { App } from "../../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type StreamFn,
} from "../../../../src/pi_secretary/src/model.ts";
import type {
  Consciousness,
  MaintenanceCycle,
  MemoryExtractionJob,
  WorkItem,
} from "../../../../src/pi_secretary/src/contracts.ts";

export type Role = "summary" | "extraction" | "main";
export type StreamCall = {
  role: Role;
  system: string;
  messages: unknown[];
};
export type Reply = Parameters<typeof replyStream>[0];
export type Script = {
  summary?: (call: StreamCall, n: number) => Reply | Promise<Reply>;
  extraction?: (call: StreamCall, n: number) => Reply | Promise<Reply>;
  main?: (call: StreamCall, n: number) => Reply | Promise<Reply>;
};

export const roleOf = (messages: readonly { role: string; content: unknown }[]): Role => {
  const system = messages
    .filter((m) => m.role === "system")
    .map((m) => (typeof m.content === "string" ? m.content : JSON.stringify(m.content)))
    .join("\n");
  if (system.includes("COMMITMENT_EXTRACTION:")) return "extraction";
  if (system.includes("CONSCIOUSNESS:")) return "summary";
  return "main";
};

export function countStream(script: Script = {}) {
  const calls: StreamCall[] = [];
  const counts = { summary: 0, extraction: 0, main: 0 };
  const stream: StreamFn = async (model, context, options) => {
    const role = roleOf(context.messages as { role: string; content: unknown }[]);
    counts[role] += 1;
    const call: StreamCall = {
      role,
      system: context.messages
        .filter((m) => m.role === "system")
        .map((m) => contentText(m.content as never))
        .join("\n"),
      messages: context.messages,
    };
    calls.push(call);
    const handler = script[role];
    if (handler) return replyStream(await handler(call, counts[role]), model);
    if (role === "summary")
      return replyStream(
        [
          {
            type: "text",
            text: JSON.stringify({
              items: [
                {
                  tier: "ACTIVE",
                  summary: "Synthetic fixture working-memory item.",
                  goals: [],
                  constraints: [],
                  decisions: [],
                  open_questions: [],
                  unfulfilled_commitments: [],
                  task_refs: [],
                  pending_owner: "MAIN",
                },
              ],
              resolutions: [],
            }),
          },
        ],
        model,
      );
    if (role === "extraction")
      return replyStream([{ type: "text", text: JSON.stringify({ quotes: [] }) }], model);
    return fixtureStream(model, context, options);
  };
  return { stream, calls, counts, script };
}

export async function fixtureDir(prefix = "issue147-regression-") {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

export async function openApp(dir: string, stream: StreamFn, model = fixtureModel) {
  return App.open(dir, { model, stream });
}

export type Fixture = {
  app: App;
  dir: string;
  /** Close the current instance and reopen the same data domain. */
  restart: (stream?: StreamFn) => Promise<App>;
};

/** Always closes every opened instance, including on assertion failure. */
export async function withApp(
  prefix: string,
  stream: StreamFn,
  run: (fixture: Fixture) => Promise<void>,
  options: { model?: typeof fixtureModel; keep?: boolean } = {},
) {
  const dir = await fixtureDir(prefix);
  let app = await openApp(dir, stream, options.model);
  const fixture: Fixture = {
    dir,
    get app() {
      return app;
    },
    restart: async (next = stream) => {
      await app.close();
      app = await openApp(dir, next, options.model);
      return app;
    },
  } as Fixture;
  try {
    await run(fixture);
  } finally {
    await app.close().catch(() => {});
    if (!options.keep) fs.rmSync(dir, { recursive: true, force: true });
  }
}

export async function restart(app: App, dir: string, stream: StreamFn, model = fixtureModel) {
  await app.close();
  return openApp(dir, stream, model);
}

export const memory = (app: App) =>
  app.store.get<Consciousness>("Consciousness", app.host.session.consciousness_id);

export const cycles = (app: App) =>
  app.store
    .all<MaintenanceCycle>("MaintenanceCycle")
    .filter((c) => c.session_id === app.host.sessionID);

export const workingCycles = (app: App) =>
  cycles(app).filter((c) => c.owner_type === "CompactionJob");

export const jobs = (app: App) =>
  app.store
    .all<MemoryExtractionJob>("MemoryExtractionJob")
    .filter((j) => j.session_id === app.host.sessionID);

export const items = (app: App) => memory(app).items as WorkItem[];

export function advanceRetryClock(app: App, seconds: number) {
  const base = Date.now() + seconds * 1000;
  // Per-Store clock injection; never a production configuration change.
  return import("../../../../src/pi_secretary/src/model-retry.ts").then(({ retryRuntime }) => {
    retryRuntime.set(app.store, { now: () => base });
  });
}

export function acceptedEventIDs(app: App, inputID: string) {
  return [...app.store.inputAcceptedEventIDs(inputID)];
}

export function lastInput(app: App) {
  return app.store.all("Input").at(-1) as unknown as { id: string; state: string };
}

/** Summary candidate helpers: one item as returned by a fixture summary model. */
export function itemCandidate(over: Partial<WorkItem> & { summary: string }): WorkItem {
  return {
    item_id: over.item_id ?? `item-${Math.random().toString(16).slice(2)}`,
    tier: "ACTIVE",
    goals: [],
    constraints: [],
    decisions: [],
    open_questions: [],
    unfulfilled_commitments: [],
    task_refs: [],
    source_refs: [],
    last_activity_at: null,
    pending_owner: null,
    ...over,
  } as WorkItem;
}

export const summaryReply = (items: unknown[]) =>
  [{ type: "text", text: JSON.stringify({ items, resolutions: [] }) }] as Reply;
export const extractionReply = (quotes: string[]) =>
  [{ type: "text", text: JSON.stringify({ quotes }) }] as Reply;
export const textReply = (text: string) => [{ type: "text", text }] as Reply;
