import assert from "node:assert/strict";
import { contentText } from "@earendil-works/pi-ai";
import type { App } from "../../../../src/pi_secretary/src/app.ts";
import {
  budgetConfig,
  requestBudget,
} from "../../../../src/pi_secretary/src/budget.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type StreamFn,
} from "../../../../src/pi_secretary/src/model.ts";
import type {
  AlignmentFinding,
  AlignmentJob,
  MemoryDeltaReceipt,
  WorkItem,
} from "../../../../src/pi_secretary/src/contracts.ts";
import type { AlignmentProposal } from "../../../../src/pi_secretary/src/memory-alignment-contract.ts";
import { alignmentSchedule } from "../../../../src/pi_secretary/src/memory-alignment-schedule.ts";
import { retryRuntime } from "../../../../src/pi_secretary/src/model-retry.ts";
import {
  withApp,
  type Fixture,
} from "../../issue147/helpers/regression-harness.ts";

export type Packet = {
  lane: AlignmentJob["lane"];
  proposal?: AlignmentProposal;
  ledger: (WorkItem & { id: string; target_kind: string })[];
  sources: {
    key: string;
    body: string;
    provenance: string;
    event_type?: string;
    ref: { id: string; source: string };
  }[];
};
export const rule = "Keep the signed receipts encrypted.";
export const promise = "I will send the inventory tomorrow.";
export function create(packet: Packet, text = rule): AlignmentProposal[] {
  const source = packet.sources.find((s) => s.body === text);
  if (!source || packet.proposal) return [];
  return [
    {
      source_id: source.key,
      target_kind: text === promise ? "commitment" : "item",
      change: "create",
      quote: text,
      text,
      scope: text === promise ? "inventory" : "receipts",
      reason: "explicit original",
      ...(text === promise ? {} : { item: { constraints: [text] } }),
    },
  ];
}
export class Script {
  order: string[] = [];
  packets: Packet[] = [];
  propose: (packet: Packet) => AlignmentProposal[] = () => [];
  verdict: (source: Packet["sources"][number], packet: Packet) => string = () =>
    "clear";
  before?: (packet: Packet) => Promise<void> | void;
  ordinary: StreamFn = fixtureStream;
  stream: StreamFn = async (model, context, options) => {
    const system = context.messages
      .filter((m) => m.role === "system")
      .map((m) => contentText(m.content))
      .join("\n");
    const role = system.startsWith("ALIGNMENT_V1.")
      ? "alignment"
      : system.includes("CONSCIOUSNESS:")
        ? "summary"
        : system.includes("COMMITMENT_EXTRACTION:")
          ? "extraction"
          : "main";
    this.order.push(role);
    if (role !== "alignment") return this.ordinary(model, context, options);
    await options?.onPayload?.(
      {
        model: model.id,
        messages: context.messages,
        max_tokens: options.maxTokens,
      },
      model,
    );
    const packet = JSON.parse(
      contentText(context.messages.at(-1)!.content),
    ) as Packet;
    this.packets.push(packet);
    await this.before?.(packet);
    const proposals = packet.proposal ? [] : this.propose(packet);
    const assessments = packet.sources.map((s) => ({
      id: s.key,
      verdict: this.verdict(s, packet),
      reason: "fixture comparison",
    }));
    return replyStream(
      [{ type: "text", text: JSON.stringify({ assessments, proposals }) }],
      model,
    );
  };
}
export const schedule = (app: App) =>
  alignmentSchedule(app.store, app.host.sessionID);
export const reviews = (app: App) =>
  app.store.all<AlignmentJob>("AlignmentJob");
export const findings = (app: App) =>
  app.store.all<AlignmentFinding>("AlignmentFinding");
export const deltas = (app: App) =>
  app.store.all<MemoryDeltaReceipt>("MemoryDeltaReceipt");
export const at = (app: App, ms = Date.parse(schedule(app).next_due_at!)) =>
  retryRuntime.set(app.store, { now: () => ms });
export async function tick(app: App, ms?: number) {
  at(app, ms);
  await app.pump();
  await app.host.settingsIdle();
}
export async function until(app: App, done: () => boolean, n = 16) {
  for (let i = 0; i < n && !done(); i++) {
    await tick(app);
    const last = reviews(app).at(-1);
    assert.notEqual(
      last?.state,
      "FAILED",
      last?.last_error ?? "review failure",
    );
  }
  assert(
    done(),
    JSON.stringify({
      reviews: reviews(app).map((j) => [j.lane, j.state, j.last_error]),
      findings: findings(app).map((f) => [
        f.scope,
        f.state,
        app.store.read<{ reason: string }>(f.details_ref).reason,
      ]),
    }),
  );
}
export async function input(app: App, text: string) {
  const accepted = app.host.accept(text);
  await app.host.drain();
  return app.store.inputAcceptedEventIDs(accepted.id)[0];
}
export async function fixture(
  run: (app: App, script: Script, f: Fixture) => Promise<void>,
  model = fixtureModel,
) {
  const script = new Script();
  await withApp(
    "issue145-integration-",
    script.stream,
    (f) => run(f.app, script, f),
    { model },
  );
}
// #127 adds 2,242 UTF-8 bytes to Main. Moving only these fixtures from
// 73,728 to 77,662 restores 2,242.2 units at 60% after the 5% safety margin.
export const maintenanceModel = { ...fixtureModel, contextWindow: 77_662 };
export const maintenanceFixture = (run: Parameters<typeof fixture>[0]) =>
  fixture(run, maintenanceModel);
export function assertBelowMaintenance(app: App) {
  const budget = requestBudget(app.host.model, app.host.previewContext());
  assert.equal(budget.effective_context_window, maintenanceModel.contextWindow);
  assert(budget.occupancy < budgetConfig().normal, JSON.stringify(budget));
}
export const signal = () => {
  let open!: () => void;
  const wait = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { open, wait };
};
