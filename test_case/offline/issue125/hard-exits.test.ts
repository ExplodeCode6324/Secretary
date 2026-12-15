import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
  fixtureDir,
  openApp,
  countStream,
  textReply,
} from "../issue147/helpers/regression-harness.ts";
import { setEnv } from "../issue189/a/helpers.ts";
import { journal, projections } from "../../online/issue125/report.ts";
import { hardEvidence, hardRemoved } from "../../online/issue125/hard-exits.ts";
import { scanCrops } from "../../online/issue125/continuation.ts";
import { index, model, result, mainRequests } from "./hard-cap-support.ts";
import {
  ordinary,
  publish,
  stream,
  model as ordinaryModel,
} from "./hard-cap-ordinary.ts";
import { apply } from "../issue28/helpers.ts";

type Row = Record<string, any>;
function sample(
  session: string,
  sequence: number,
  originals: Record<string, string>,
) {
  const messages = Object.values(originals).map((content) => ({
    role: "user",
    content,
  }));
  const ids = Object.keys(originals);
  return {
    q: {
      session,
      sequence,
      call: { id: "m" + sequence },
      body: JSON.stringify({ messages }),
      index: { status: "ready", indexed_journal_sequence: sequence },
    },
    payload: { resident_input_ids: ids },
    header: { inputPositions: ids.map((id, index) => ({ id, index })) },
    body: { messages },
    r: {},
  };
}

for (const mode of ["safe", "forced"] as const)
  test(
    "P13 exit evidence vetoes " +
      mode +
      " trim before deduplication while preserving a neighbor",
    async (t) => {
      setEnv(t, { SECRETARY_MAIN_REQUEST_OUTPUT_TOKENS: "8192" });
      const script = countStream({
        main: (_c, n) =>
          textReply(
            n === 1
              ? "r".repeat(102000)
              : n === 2
                ? "two" + "r".repeat(16000)
                : "done",
          ),
        summary: () => textReply("invalid"),
      });
      const dir = await fixtureDir("e13-mixed-");
      const app = await openApp(dir + "/core", script.stream, {
        ...model(),
        contextWindow: 500000,
      });
      t.after(async () => {
        try {
          await app.close();
        } finally {
          fs.rmSync(dir, { recursive: true, force: true });
        }
      });
      index(app, mode === "safe" ? "ready" : "unavailable");
      const { host, store } = app;
      const a = "first " + "a".repeat(64000),
        b = "second " + "b".repeat(17200);
      const old = host.accept(a);
      await host.drain();
      const other = host.accept(b);
      await host.drain();
      assert.equal(host.session.state, "IDLE");
      const from = sample(host.sessionID, store.sequence, {
        [old.id]: a,
        [other.id]: b,
      });
      // Both originals occur together in a real prior Main request. The next
      // preparation uses a tighter fixture policy and still fits after losing A.
      const priorBytes = JSON.stringify(
        store.read(mainRequests(app)[1].raw_context),
      );
      assert(priorBytes.includes(a) && priorBytes.includes(b));
      host.model.contextWindow = 232000;
      host.accept("continue");
      await host.drain();
      assert.equal(
        host.session.state,
        "IDLE",
        host.session.recovery_error ?? "",
      );
      const hard = result(app);
      assert.deepEqual(
        hard.hard_inputs.map((h) => h.input_id),
        mode === "safe" ? [old.id] : [],
      );
      assert.deepEqual(
        hard.forced_groups.flatMap((g) => g.input_ids),
        mode === "forced" ? [old.id] : [],
      );
      const retained = JSON.stringify(
        store.read(mainRequests(app)[2].raw_context),
      );
      assert(!retained.includes(a) && retained.includes(b));
      assert.equal(hard.result, "REACHED");
      const hardOnly = projections(journal(dir), [from], true, 128000, []);
      assert.equal(hardOnly.crops?.length, 0);
      assert.equal(hardOnly.exits.length, 0);
      assert.equal(hardOnly.hardLimits?.length, 1);
      const [audit] = hardEvidence(journal(dir));
      assert.equal(audit.basis, "MAIN_REQUEST");
      assert.deepEqual(audit.forced_groups, hard.forced_groups);
      assert.equal(audit.over_30_tokens, hard.over_30_tokens);
      assert.equal(audit.over_35_tokens, hard.over_35_tokens);
      assert.equal(audit.trimmed_tokens, hard.trimmed_tokens);
      assert.equal(
        hardRemoved([audit], host.sessionID, old.id, audit.frame - 1),
        false,
      );
      assert.equal(
        hardRemoved([audit], host.sessionID, old.id, audit.frame),
        true,
      );
      assert.equal(
        hardRemoved([audit], host.sessionID, other.id, audit.frame),
        false,
      );
      if (mode === "forced") {
        const hidden = {
          ...audit,
          forced_groups: [
            { ...audit.forced_groups[0], input_ids: [], unattributed: true },
          ],
        };
        assert.equal(
          hardRemoved([hidden], host.sessionID, other.id, audit.frame - 1),
          false,
        );
        assert.equal(
          hardRemoved([hidden], host.sessionID, other.id, audit.frame),
          true,
        );
        assert.equal(
          hardRemoved([hidden], "other session", other.id, audit.frame),
          false,
        );
        const detached = journal(dir);
        const event = detached.frames[audit.frame - 1].log_records.find(
          (e) => e.event_id === audit.event,
        )!;
        const shadow = detached.events.find((e) => e.event_id === audit.event)!;
        const data = detached.get(event.payload);
        for (const groups of [
          [],
          undefined,
          hidden.forced_groups,
          [
            { ...audit.forced_groups[0], input_ids: [other.id] },
            ...audit.forced_groups.slice(1),
          ],
          [
            { ...audit.forced_groups[0], sha256: "a".repeat(64) },
            ...audit.forced_groups.slice(1),
          ],
        ]) {
          event.payload = shadow.payload = store.put({
            ...data,
            forced_groups: groups,
          });
          assert.throws(() => hardEvidence(detached));
        }
      }
      index(app, "ready");
      script.script.summary = undefined;
      await host.compact();
      assert.equal(host.memoryStatus().state, "COMMITTED");
      ordinary(app, 128000);
      const j = journal(dir);
      const to = sample(host.sessionID, store.sequence + 1, {});
      const observations: Row[] = [];
      const proof = projections(j, [from, to], true, 128000, observations);
      assert.equal(proof.crops?.length, 1);
      assert.deepEqual(
        proof.exits.map((x) => x.id),
        [other.id],
      );
      const excluded = observations.find((row) => row.id === old.id);
      assert.equal(excluded?.status, "HARD_LIMIT");
      assert.equal(excluded?.rawExit, true);
      assert.equal(
        observations.find((row) => row.id === other.id)?.status,
        "EXIT",
      );
      assert(proof.hardLimits![0].frame < proof.cycles[0].frame);

      if (mode === "forced") return;
      // Another hard crop carries the prior ordinary receipt. Its new job must
      // not mint an exit for a previously covered source without a prior Main.
      const ref = j.changes("Consciousness").at(-1)!.input_projection_ref;
      script.script.summary = () => textReply("invalid");
      script.script.main = (_c, n) =>
        textReply(n === 4 ? "r".repeat(105000) : "done");
      const third = host.accept("third " + "x".repeat(79000));
      await host.drain();
      const prior = sample(host.sessionID, store.sequence, {
        [third.id]: "third " + "x".repeat(79000),
      });
      host.accept("next");
      await host.drain();
      assert.equal(
        host.session.state,
        "IDLE",
        host.session.recovery_error ?? "",
      );
      const later = journal(dir);
      const latest = later.changes("Consciousness").at(-1)!;
      assert.equal(
        later.events.filter((e) => e.event_type === "context.hard_limit")
          .length,
        2,
      );
      assert.deepEqual(latest.input_projection_ref, ref);
      const calls = [prior, sample(host.sessionID, store.sequence + 1, {})];
      const noPrior = projections(later, calls, true, 128000);
      const last = noPrior.hardLimits!.at(-1)!;
      // Finishing the fitting Main turn publishes another consciousness
      // revision. Verify the exact crop frame and the subsequent carry-forward.
      const publication = later
        .changes("Consciousness")
        .find((c) => c.frame === last.frame)!;
      assert.equal(publication.context_compaction.job_id, last.job);
      assert.deepEqual(publication.input_projection_ref, ref);
      assert(last.frame < latest.frame);
      assert.deepEqual(
        last.inputs.map((i) => i.input_id),
        [third.id],
      );
      assert.deepEqual(scanCrops(later, calls, [last], []), []);
      const duplicate = {
        ...latest,
        frame: latest.frame + 2,
        context_compaction: { job_id: "duplicate" },
      };
      later.history.push(duplicate);
      const reused = scanCrops(
        later,
        calls,
        [{ frame: duplicate.frame, job: "duplicate" }],
        [],
      );
      assert.equal(reused[0].status, "REUSED");
      assert.equal(noPrior.exits.length, 0);
    },
  );

test("P13 exit evidence records a fitting partial trim and rejects missing or inconsistent publication", async (t) => {
  const script = countStream({
    main: () => textReply("reply"),
    summary: () => textReply("invalid"),
  });
  const dir = await fixtureDir("e13-partial-");
  const app = await openApp(dir + "/core", script.stream, model());
  t.after(async () => {
    try {
      await app.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
  index(app, "ready");
  const first = app.host.accept("old " + "h".repeat(50000));
  await app.host.drain();
  app.host.accept("current " + "c".repeat(110000));
  await app.host.drain();
  const j = journal(dir);
  const [row] = hardEvidence(j);
  assert.equal(row.result, "UNATTAINED");
  assert.equal(app.host.session.state, "IDLE");
  assert.equal(script.counts.main, 2);
  assert.deepEqual(mainRequests(app)[1].request_budget, row.after);
  assert.equal(row.inputs[0].input_id, first.id);
  assert(row.job && row.after.estimated_tokens < row.before.estimated_tokens);
  const frame = j.frames[row.frame - 1];
  const event = frame.log_records.find((e) => e.event_id === row.event)!;
  const data = j.get(event.payload);
  for (const change of [
    { basis: "HISTORY" },
    { over_30_tokens: data.over_30_tokens + 1 },
    { over_35_tokens: data.over_35_tokens - 1 },
    { trimmed_tokens: 0 },
    { sent: false },
    { settings_capacity_blocked: false },
    { forced_groups: null },
    { hard_inputs: [] },
    { hard_inputs: [...data.hard_inputs, ...data.hard_inputs] },
    ...["message_event_id", "accepted_event_id", "body_hash", "input_id"].map(
      (field) => ({ hard_inputs: [{ ...row.inputs[0], [field]: "other" }] }),
    ),
    { session_id: "other" },
    { intent_event_id: "other" },
    { indexed_sequence: 0 },
    { job_id: "other" },
    { journal_digest: "other" },
  ]) {
    const altered = app.store.put({ ...data, ...change });
    const ref = event.payload;
    const shadow = j.events.find((e) => e.event_id === event.event_id)!;
    event.payload = shadow.payload = altered;
    assert.throws(() => hardEvidence(j));
    event.payload = shadow.payload = ref;
  }
  // Remove the only audit from the event index, then from the committing
  // frame too. Neither a different structural window nor direct scans may
  // infer ordinary exits from a journal with a missing publication.
  j.events.splice(
    j.events.findIndex((e) => e.event_id === row.event),
    1,
  );
  assert.throws(() => scanCrops(j, [], [], []), /MISSING_CROP_AUDIT/);
  frame.log_records = frame.log_records.filter((e) => e.event_id !== row.event);
  for (const window of [128000, 300000, undefined])
    assert.throws(() => projections(j, [], true, window), /MISSING_CROP_AUDIT/);
  assert.throws(() => scanCrops(j, [], [], []), /MISSING_CROP_AUDIT/);
  assert.throws(() => hardEvidence(j), /MISSING_CROP_AUDIT/);
});

test("P13 Settings reset cannot also publish a hard outcome", async (t) => {
  const dir = await fixtureDir("e13-reset-");
  const app = await openApp(dir + "/core", stream, { ...ordinaryModel });
  t.after(async () => {
    try {
      await app.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
  await publish(app, false);
  await apply(app);
  const j = journal(dir);
  assert.deepEqual(hardEvidence(j), []);
  const frame = j.frames.find((f) =>
    f.log_records.some((e) => e.event_type === "settings.applied"),
  )!;
  const cs = j
    .changes("Consciousness")
    .find((c) => c.frame === frame.sequence)!;
  assert(!cs.context_compaction);
  // Change only the detached replay. A forged no-job event on the clearing
  // frame must fail even when its numeric fields look consistent.
  const session_id = app.host.sessionID;
  const budget = {
    role: "main",
    estimated_tokens: 40,
    usable_input_tokens: 100,
    occupancy: 0.4,
  };
  const event = app.store.event(
    "context.hard_limit",
    {
      version: 1,
      mode: "HARD_CAP",
      session_id,
      considered_journal_sequence: frame.sequence - 1,
      before: budget,
      after: budget,
      basis: "HISTORY",
      over_30_tokens: 10,
      over_35_tokens: 5,
      trimmed_tokens: 0,
      forced_groups: [],
      cap_tokens: 35,
      target_reached: false,
      hard_limit_reached: false,
      result: "UNATTAINED",
      job_id: null,
      hard_inputs: [],
      reply_event_ids: [],
      continuation_event_ids: [],
    },
    { session_id, task_id: null, execution_id: null },
  );
  frame.log_records.push(event);
  j.events.push({ ...event, frame: frame.sequence });
  assert.throws(() => hardEvidence(j), /CONTEXT_CROP_PROOF_MISMATCH/);
  assert.deepEqual(hardEvidence(journal(dir)), []);
});
