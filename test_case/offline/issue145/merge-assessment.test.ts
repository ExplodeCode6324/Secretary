import assert from "node:assert/strict";
import test from "node:test";
import { contentText } from "@earendil-works/pi-ai";
import {
  classify,
  retryTranscript,
  type Request,
} from "../../../src/pi_secretary/src/alignment-judgment.ts";
import { requestBudget } from "../../../src/pi_secretary/src/budget.ts";
import type { SourceRead } from "../../../src/pi_secretary/src/memory-sources.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { withApp } from "../issue147/helpers/regression-harness.ts";
import {
  input,
  reviews,
  schedule,
  tick,
  deltas,
  type Packet,
} from "./helpers/wp4.ts";

process.env.SECRETARY_ALIGNMENT_PERIOD_SECONDS = "10";
process.env.SECRETARY_MEMORY_UPDATE_SECONDS = "3600";

test("multi-source discovery requires every visible key and both arrays on first attempt and after two rejected replies across restart", async () => {
  const systems: string[] = [];
  const users: string[] = [];
  const stream: StreamFn = (model, context, options) => {
    const system = contentText(context.messages[0].content);
    if (!system.startsWith("ALIGNMENT_V1."))
      return fixtureStream(model, context, options);
    systems.push(system);
    const user = contentText(context.messages.at(-1)!.content);
    users.push(user);
    const packet: Packet = JSON.parse(user);
    const rows = packet.sources.map(({ key }) => ({
      id: key,
      verdict: "uncertain",
      reason: "untrusted reply marker",
    }));
    const assessments = systems.length === 1 ? rows.slice(0, 1) : rows;
    const proposals = systems.length === 2 ? undefined : [];
    return replyStream(
      [{ type: "text", text: JSON.stringify({ assessments, proposals }) }],
      model,
    );
  };
  await withApp("issue145-assessment-", stream, async (f) => {
    await input(f.app, "First record.");
    await input(f.app, "Second record.");
    await tick(f.app);
    const first = reviews(f.app)[0];
    assert.match(first.first_error!, /JUDGMENT_INVALID:ASSESSMENT$/);
    assert.equal(schedule(f.app).sweep_id, null);
    await tick(await f.restart());
    const second = reviews(f.app)[1];
    assert.match(second.first_error!, /JUDGMENT_INVALID:JSON$/);
    assert.equal(schedule(f.app).sweep_id, null);
    for (const job of [first, second]) {
      assert(job.result_ref && !job.candidate_ref && !job.publication_ref);
      assert.equal(job.state, "STALE");
    }
    await tick(await f.restart());
    const third = reviews(f.app)[2];
    assert.equal(third.state, "NO_CHANGE", third.last_error ?? "");
    assert.deepEqual(
      reviews(f.app).map((j) => j.no_progress_count),
      [1, 2, 0],
    );
    assert.equal(deltas(f.app).length, 0);
    const ids = (JSON.parse(users[0]) as Packet).sources.map((s) => s.key);
    assert(ids.length > 1);
    const packet = f.app.store.read<{ reads: SourceRead[] }>(third.read_ref!);
    assert(packet.reads.length > ids.length);
    for (const job of [second, third]) {
      assert.deepEqual(job.due, first.due);
      assert.deepEqual(job.selection_ref, first.selection_ref);
      assert.deepEqual(job.read_ref, first.read_ref);
      assert.deepEqual(job.dependencies_ref, first.dependencies_ref);
    }
    assert.equal(new Set(users).size, 1);
    assert.equal(systems.length, 3);
    for (const [index, system] of systems.entries()) {
      assert.doesNotMatch(
        system,
        /untrusted reply marker|"assessments":\[\{"id":"s1"/,
      );
      const format = index
        ? system.split("Previous format invalid. ")[1]
        : system;
      assert(format.includes("exactly " + ids.length + " entries"));
      assert(format.includes(JSON.stringify(ids)));
      assert(format.includes('"proposals"'));
      assert(format.includes('"verdict" ("clear" or "uncertain")'));
    }
  });
});

const reads: SourceRead[] = (["ready", "derived", "sliced"] as const).map(
  (status, i) => ({
    status,
    source: "log",
    original_event_ids: [],
    truncated: status === "sliced",
    ref: {
      source: "log",
      version: 1,
      id: "original-" + i,
      domain: "test",
      genesis: "test",
      payload_hash: "test",
      revision: 1,
      journal_sequence: i + 1,
    },
  }),
);

test("duplicate short or canonical IDs, unknown IDs, bad verdicts and empty reasons cannot substitute for a missing assessment", async () => {
  const first = { id: "s1", verdict: "clear", reason: "checked" };
  const second = { ...first, id: "s2" };
  for (const bad of [
    first,
    { ...second, id: "original-0" },
    { ...second, id: "s3" },
    { ...second, verdict: "unknown" },
    { ...second, reason: " " },
  ]) {
    const response = await replyStream([
      {
        type: "text",
        text: JSON.stringify({ assessments: [first, bad], proposals: [] }),
      },
    ]).result();
    assert.throws(
      () => classify(reads, [], false, response),
      /JUDGMENT_INVALID:ASSESSMENT$/,
    );
  }
});

test("legacy frozen packet gains a lane-specific correction only when the whole hint fits", () => {
  const messages: Request = [
    {
      role: "system",
      content: 'ALIGNMENT_V1. {"assessments":[{"id":"s1"}],"proposals":[]}',
      timestamp: 0,
    },
    {
      role: "user",
      content: '{"sources":[{"key":"s1"},{"key":"s2"}]}',
      timestamp: 0,
    },
  ];
  const ctx = { model: fixtureModel };
  const hint = () =>
    retryTranscript(
      ctx,
      messages,
      4096,
      "Error: ALIGNMENT_JUDGMENT_INVALID:JSON",
      reads,
      true,
    );
  const retry = hint();
  assert.equal(retry[1], messages[1]);
  const system = contentText(retry[0].content);
  assert.match(
    system,
    /Previous format invalid.*\["s1","s2"\].*"superseded".*"proposals":\[\]/,
  );
  const budget = requestBudget(fixtureModel, messages, {
    role: "alignment",
    maxTokens: 4096,
  });
  const previous = process.env.SECRETARY_ALIGNMENT_INPUT_TOKENS;
  try {
    process.env.SECRETARY_ALIGNMENT_INPUT_TOKENS = String(
      budget.estimated_tokens + budget.safety_margin_tokens + 256,
    );
    assert.equal(hint(), messages);
  } finally {
    if (previous === undefined)
      delete process.env.SECRETARY_ALIGNMENT_INPUT_TOKENS;
    else process.env.SECRETARY_ALIGNMENT_INPUT_TOKENS = previous;
  }
});
