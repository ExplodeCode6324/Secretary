import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { contentText } from "@earendil-works/pi-ai";
import { App } from "../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import {
  createSummaryPlan,
  runSummary,
  SUMMARY_POLICY,
  SUMMARY_SYSTEM,
  type SummaryCandidate,
} from "../../../src/pi_secretary/src/summary.ts";
import { inputMessage } from "../../../src/pi_secretary/src/input-projection.ts";
import { summaryAuthorities } from "../../../src/pi_secretary/src/summary-authority.ts";
import { requestBudget } from "../../../src/pi_secretary/src/budget.ts";
import type { Input } from "../../../src/pi_secretary/src/contracts.ts";
import { hash, id } from "../../../src/pi_secretary/src/store.ts";
import { prompts } from "../../online/issue84-prompts.ts";
const model = { ...fixtureModel, contextWindow: 100000, maxTokens: 8192 };
const item = {
  tier: "MINIMAL",
  summary: "Completed turn-only greeting; standing amber condition remains.",
  goals: [],
  constraints: ["Always retain the amber condition."],
  decisions: [],
  open_questions: [],
  unfulfilled_commitments: [],
  task_refs: [],
  pending_owner: null,
};
async function fixture(run: (app: App) => Promise<void>) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "issue84-summary-"));
  const app = await App.open(root, { model, stream: fixtureStream });
  try {
    await run(app);
  } finally {
    await app.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
}
function sourceMessage(app: App, source: string) {
  app.host.accept(source);
  const input = app.store.read<Input>(
    app.store.events("input.accepted").at(-1)!.payload,
  );
  const message = app.store.event(
    "main.message",
    inputMessage(app.store, input),
    { session_id: app.host.sessionID, task_id: null, execution_id: null },
  );
  app.store.commit([], [message]);
  return message;
}
test("issue84 summary contract keeps new prompt provenance and rejects empty or invalid tiers", async () =>
  fixture(async (app) => {
    assert.equal(SUMMARY_POLICY, "bounded-summary-v5");
    assert(SUMMARY_SYSTEM.startsWith("CONSCIOUSNESS:"));
    assert.match(SUMMARY_SYSTEM, /1–12 items, never an empty/);
    assert.match(SUMMARY_SYSTEM, /exactly ACTIVE, QUIET or MINIMAL/);
    assert.match(
      SUMMARY_SYSTEM,
      /Turn-only instructions remain historical and fulfilled/,
    );
    assert.match(SUMMARY_SYSTEM, /preserve genuine standing instructions/);
    for (const key of ["probe", "followup", "vision"] as const)
      assert(prompts[key].includes("仅本轮"));
    const source =
      "Only this turn: say hello without tools. Always retain the amber condition.";
    const message = sourceMessage(app, source);
    const refs = [message.payload];
    const plan = createSummaryPlan({
      model,
      refs,
      items: [],
      commitments: [],
      sources: [{ id: message.event_id, text: source }],
      authorities: summaryAuthorities(app.store, [], [message.event_id]),
    });
    assert.equal(plan.version, "bounded-summary-v5");
    assert.equal(plan.authorities?.[0]?.kind, "MASTER_ORIGINAL");
    assert.equal(plan.system_hash, hash(plan.system));
    let calls = 0;
    let candidate: SummaryCandidate = { items: [], completed: 0 };
    const stream: StreamFn = (m, c) => {
      calls++;
      const system = c.messages
        .filter((x) => x.role === "system")
        .map((x) => contentText(x.content))
        .join("\n");
      assert(system.includes(plan.system));
      const body = JSON.parse(contentText(c.messages.at(-1)!.content));
      assert(body.source_chunk.includes("amber"));
      const response =
        calls === 1
          ? { items: [] }
          : calls === 2
            ? { items: [{ ...item, tier: "BACKGROUND" }] }
            : { items: [item] };
      return replyStream([{ type: "text", text: JSON.stringify(response) }], m);
    };
    const args = {
      store: app.store,
      model,
      stream,
      sessionID: app.host.sessionID,
      loopID: id(),
      consciousnessRevision: 1,
      refs,
      plan,
      commitments: [],
      checkpoint: (c: SummaryCandidate) => {
        candidate = c;
      },
    };
    await assert.rejects(
      runSummary({ ...args, candidate }),
      /EMPTY_WORKING_MEMORY/,
    );
    assert.equal(calls, 1);
    assert.equal(candidate.completed, 0);
    assert.deepEqual(candidate.items, []);
    await assert.rejects(
      runSummary({ ...args, candidate, round: 1 }),
      /INVALID_WorkItem/,
    );
    assert.equal(calls, 2);
    assert.equal(candidate.completed, 0);
    assert.deepEqual(candidate.items, []);
    const result = await runSummary({ ...args, candidate, round: 2 });
    assert.equal(calls, 3);
    assert.deepEqual(result.items[0].constraints, item.constraints);
    assert.deepEqual(result.items[0].goals, []);
    assert.equal(result.items[0].pending_owner, null);
    // These are deterministic contract fixtures, not an assertion about model semantics.
  }));
test("issue84 legacy frozen system requires explicit authority replan; a tampered new system hash sends nothing", async () =>
  fixture(async (app) => {
    const source =
      "Synthetic legacy source. Always retain the amber condition.";
    const message = sourceMessage(app, source);
    const refs = [message.payload];
    const oldSystem =
      "CONSCIOUSNESS: Frozen legacy fixture prompt; return supplied completed memory.";
    const plan = createSummaryPlan({
      model,
      refs,
      items: [],
      commitments: [],
      sources: [{ id: message.event_id, text: source }],
      system: oldSystem,
    });
    // Reproduce a pre-144 persisted plan, not merely an older prompt on v5.
    plan.version = "bounded-summary-v4" as typeof SUMMARY_POLICY;
    delete plan.authorities;
    delete plan.supplement_policy;
    delete plan.supplement_hash;
    delete plan.supplemental_context;
    delete plan.deferred_supplements;
    delete plan.system_hash;
    const original = JSON.stringify(plan);
    let calls = 0;
    const stream: StreamFn = (m, c) => {
      calls++;
      assert.equal(
        contentText(c.messages.find((x) => x.role === "system")!.content),
        oldSystem,
      );
      return replyStream(
        [{ type: "text", text: JSON.stringify({ items: [item] }) }],
        m,
      );
    };
    const args = {
      store: app.store,
      model,
      stream,
      sessionID: app.host.sessionID,
      loopID: id(),
      consciousnessRevision: 1,
      refs,
      plan,
      commitments: [],
      candidate: { items: [], completed: 0 },
      checkpoint: () => {},
    };
    await assert.rejects(
      runSummary(args),
      /SUMMARY_AUTHORITY_POLICY_REPLAN_REQUIRED/,
    );
    assert.equal(calls, 0);
    assert.equal(JSON.stringify(plan), original);
    await assert.rejects(
      runSummary({
        ...args,
        plan: { ...plan, system_hash: hash("different text") },
      }),
      /SUMMARY_SYSTEM_HASH_MISMATCH/,
    );
    assert.equal(calls, 0);
  }));
test("issue84 raw source crosses 64 fragments and resumes persisted progress with complete coverage", async () =>
  fixture(async (app) => {
    const source = "x".repeat(1_100_000) + "末尾🙂e\u0301";
    const sourcePoints = Array.from(source).length;
    const refs = [app.store.put(source, "text/plain")];
    const plan = createSummaryPlan({
      model,
      refs,
      items: [],
      commitments: [],
      sources: [{ id: "historical", text: source }],
    });
    assert(plan.chunks.length > 64);
    const frozenPlan = app.store.put(plan);
    let saved = app.store.put({ items: [], completed: 0 });
    const requested: number[] = [];
    const fragments: { offset: number; total: number; fragment: string }[] = [];
    const stream: StreamFn = (m, c) => {
      const request = JSON.parse(contentText(c.messages.at(-1)!.content));
      const budget = requestBudget(m, c.messages, {
        role: "summary",
        maxTokens: plan.outputs[0],
        tools: [],
      });
      assert(budget.estimated_tokens <= budget.usable_input_tokens);
      requested.push(request.chunk);
      assert.equal(request.batch, Math.floor((request.chunk - 1) / 64));
      assert.equal(request.total, plan.chunks.length);
      fragments.push(...JSON.parse(request.source_chunk));
      return replyStream(
        [
          {
            type: "text",
            text: JSON.stringify({
              items: request.previous_items.length
                ? request.previous_items
                : [{ ...item, constraints: [] }],
            }),
          },
        ],
        m,
      );
    };
    const args = {
      store: app.store,
      model,
      stream,
      sessionID: app.host.sessionID,
      loopID: id(),
      consciousnessRevision: 1,
      refs,
      plan,
      commitments: [],
      checkpoint: (candidate: SummaryCandidate) => {
        saved = app.store.put(candidate);
      },
    };
    await assert.rejects(
      runSummary({
        ...args,
        candidate: app.store.read<SummaryCandidate>(saved),
        validateSources: () => {
          if (requested.length === 64) throw Error("SYNTHETIC_BATCH_INTERRUPT");
        },
      }),
      /SYNTHETIC_BATCH_INTERRUPT/,
    );
    const resumed = app.store.read<SummaryCandidate>(saved);
    assert.equal(resumed.completed, 64);
    assert.equal(resumed.batch, 1);
    assert(resumed.completed < plan.chunks.length);
    const result = await runSummary({
      ...args,
      plan: app.store.read<typeof plan>(frozenPlan),
      candidate: resumed,
      generation: 1,
    });
    assert.equal(result.completed, plan.chunks.length);
    assert.equal(
      app.store.read<SummaryCandidate>(saved).completed,
      plan.chunks.length,
    );
    assert.deepEqual(
      requested,
      Array.from({ length: plan.chunks.length }, (_, n) => n + 1),
    );
    let offset = 0;
    for (const fragment of fragments) {
      assert.equal(fragment.offset, offset);
      assert.equal(fragment.total, sourcePoints);
      offset += Array.from(fragment.fragment).length;
    }
    assert.equal(fragments.map((f) => f.fragment).join(""), source);
    assert.equal(offset, sourcePoints);
  }));

test("issue84 indivisible fixed input and source metadata still block unrepresentable requests", () => {
  const args = {
    model,
    refs: [],
    items: [],
    commitments: [],
    sources: [{ id: "source", text: "A valid small fragment" }],
  };
  assert.throws(
    () => createSummaryPlan({ ...args, extra: "x".repeat(200_000) }),
    /SUMMARY_FIXED_INPUT_CAPACITY_BLOCKED/,
  );
  assert.throws(
    () =>
      createSummaryPlan({
        ...args,
        sources: [{ id: "x".repeat(20_000), text: "x" }],
      }),
    /SUMMARY_SOURCE_FRAGMENT_CAPACITY_BLOCKED/,
  );
});
