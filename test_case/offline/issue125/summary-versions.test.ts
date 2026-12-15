import assert from "node:assert/strict";
import test from "node:test";
import { contentText } from "@earendil-works/pi-ai";
import type { ModelCall } from "../../../src/pi_secretary/src/contracts.ts";
import {
  fixtureModel,
  type AgentMessage,
} from "../../../src/pi_secretary/src/model.ts";
import { hash, id } from "../../../src/pi_secretary/src/store.ts";
import {
  OUTPUT_INSTRUCTIONS,
  OUTPUT_INSTRUCTIONS_V4,
  outputContract,
  outputFeedback,
} from "../../../src/pi_secretary/src/summary-output.ts";
import {
  assertSummaryCheckpoint,
  createSummaryPlan,
  ORDINARY_SUMMARY_SYSTEM,
  SUMMARY_SYSTEM,
  runSummary,
  summarySegmentRequest,
  withOrdinaryOutputContract,
  type SummaryCandidate,
  type SummaryPlan,
} from "../../../src/pi_secretary/src/summary.ts";
import {
  countStream,
  itemCandidate,
  summaryReply,
  textReply,
  withApp,
} from "../issue147/helpers/regression-harness.ts";
import { legacyPlan } from "./summary-legacy.ts";

process.env.SECRETARY_SUMMARY_REQUEST_OUTPUT_TOKENS = "8192";
process.env.SECRETARY_SUMMARY_RETRY_REQUEST_OUTPUT_TOKENS = "16384";
const model = { ...fixtureModel, contextWindow: 200000, maxTokens: 16384 };
const options = {
  model,
  items: [],
  commitments: [],
  ordinary: true,
  sources: [{ id: "record", text: "Bridge notes" }],
};
const row = {
  tier: "ACTIVE",
  summary: "Notes",
  goals: [],
  constraints: [],
  decisions: [],
  open_questions: [],
  unfulfilled_commitments: [],
  task_refs: [],
  pending_owner: null,
};
const loop = "00000000-0000-4000-8000-000000000001";
const v3 = "ordinary-summary-output-v3";
const v4 = "ordinary-summary-output-v4";
const summary = "Error: MEMORY_SUMMARY_LIMIT";
const aggregate =
  "Error: SUMMARY_AGGREGATE_LIMIT: items_bytes=5881, candidate_byte_limit=4096; shorten items while preserving effective constraints";
const generic =
  "Check JSON, required fields and limits. Return complete JSON preserving facts and conflicts.";
const mismatch = /SUMMARY_OUTPUT_CONTRACT_MISMATCH/;

test("length contracts reject crossed, missing and duplicate markers even with matching digests", () => {
  const settings = createSummaryPlan({ ...options, ordinary: false, refs: [] });
  const plan = withOrdinaryOutputContract(settings);
  const old = legacyPlan(plan);
  const custom = withOrdinaryOutputContract({
    ...settings,
    system: "Independent instructions.",
  });
  assert.equal(
    custom.system,
    "Independent instructions.\n" + OUTPUT_INSTRUCTIONS_V4,
  );
  assert.ok(
    !OUTPUT_INSTRUCTIONS.includes(OUTPUT_INSTRUCTIONS_V4) &&
      !OUTPUT_INSTRUCTIONS_V4.includes(OUTPUT_INSTRUCTIONS),
  );
  assert.equal(plan.version, "bounded-summary-v5");
  assert.equal(plan.ordinary_output!.version, v4);
  assert.equal(
    plan.ordinary_output!.hash,
    "b77a0d61058347c8af1d75592bd88c48af5d9c066ddf71d2a8f17e68666654ae",
  );
  assert.match(plan.system, /1800 UTF-16/);
  assert.match(
    plan.system,
    /JSON\.stringify\(parsed\.items\) <= candidate_byte_limit UTF-8/,
  );
  assert.doesNotMatch(plan.system, /1800 characters/);
  const request = (p: SummaryPlan) =>
    summarySegmentRequest(
      p,
      {
        items: [],
        completed: 0,
        ordinary_output_hash: p.ordinary_output?.hash,
      },
      [],
      loop,
      0,
      0,
      true,
    );
  request(settings);
  request(custom);
  for (const p of [plan, old]) {
    request(p);
    for (const system of [
      p.system,
      p.system + OUTPUT_INSTRUCTIONS,
      p.system + OUTPUT_INSTRUCTIONS_V4,
    ]) {
      assert.throws(
        () => withOrdinaryOutputContract({ ...settings, system }),
        /SUMMARY_OUTPUT_ALREADY_FROZEN/,
      );
    }
    assert.throws(
      () => withOrdinaryOutputContract({ ...p, system: settings.system }),
      /SUMMARY_OUTPUT_ALREADY_FROZEN/,
    );
    assert.throws(
      () => request({ ...p, ordinary_output: undefined }),
      mismatch,
    );
    const c = p.ordinary_output!;
    for (const variant of [
      { ...c, version: "unknown" },
      { ...c, hash: "0".repeat(64) },
      { ...c, item_semantic_at: { event: "2001-03-21T01:23:45.000Z" } },
      { ...c, item_semantic_at: undefined },
      { ...c, item_semantic_at: [] },
      { ...c, item_semantic_at: { event: 1 } },
    ])
      assert.throws(
        () => request({ ...p, ordinary_output: variant } as SummaryPlan),
        mismatch,
      );
    for (const system of [
      settings.system,
      p === plan ? old.system : plan.system,
      p.system + OUTPUT_INSTRUCTIONS,
      p.system + OUTPUT_INSTRUCTIONS_V4,
    ]) {
      const ordinary_output = outputContract(system, c.version, {});
      assert.throws(
        () =>
          request({ ...p, system, system_hash: hash(system), ordinary_output }),
        mismatch,
      );
    }
  }
  for (const v of [
    "ordinary-summary-output-v1",
    "ordinary-summary-output-v2",
  ]) {
    const ordinary_output = outputContract(
      plan.system,
      v,
      v.endsWith("1") ? undefined : {},
    );
    assert.throws(() => request({ ...plan, ordinary_output }), mismatch);
  }
});

// Independently bind a *valid* digest to an invalid combination. A random
// checksum mismatch cannot prove that the version's mask grammar is enforced.
function checkpoint(
  p: SummaryPlan,
  mask: number,
  error: string,
  mirror?: true,
  owner = loop,
): SummaryCandidate {
  const digest = p.ordinary_output!.hash;
  const binding = [
    digest,
    owner,
    p.source_hash,
    0,
    p.chunks[0],
    [],
    error,
    !!mirror,
    mask,
  ];
  return {
    ordinary_output_hash: digest,
    items: [],
    completed: 0,
    previous_error: error,
    missing_addition_mirror: mirror,
    feedback:
      mask.toString(16).padStart(3, "0") + hash(JSON.stringify(binding)),
  };
}
test("length contracts enforce each mask grammar, native error and owner binding", () => {
  const plan = createSummaryPlan({ ...options, refs: [] });
  const old = legacyPlan(plan);
  const invalid = (p: SummaryPlan, c: SummaryCandidate, owner = loop) =>
    assert.throws(
      () => assertSummaryCheckpoint(p, c, owner),
      /SUMMARY_OUTPUT_CHECKPOINT_MISMATCH/,
    );
  for (const [bit, error] of [
    [0x400, summary],
    [0x800, aggregate],
  ] as const) {
    const valid = checkpoint(plan, bit, error);
    assert.equal(assertSummaryCheckpoint(plan, valid, loop), bit);
    invalid(old, checkpoint(old, bit, error));
    invalid(plan, checkpoint(plan, bit, error, true));
    invalid(plan, checkpoint(plan, bit, bit === 0x400 ? aggregate : summary));
    for (const spoof of [
      error + "\n",
      error + "!",
      error + " ".repeat(512),
      "note " + error,
      error.slice(0, -1),
    ])
      invalid(plan, checkpoint(plan, bit, spoof));
    invalid(plan, valid, id());
    invalid({ ...plan, source_hash: hash("foreign") }, valid);
    invalid({ ...plan, chunks: ["[]"] }, valid);
    invalid(
      { ...plan, chunks: [...plan.chunks, plan.chunks[0]] },
      { ...valid, completed: 1 },
    );
    invalid(plan, {
      ...valid,
      items: [itemCandidate({ summary: "Other prior" })],
    });
    invalid(plan, { ...valid, previous_error: null });
    invalid(plan, { ...valid, feedback: undefined });
    invalid(plan, {
      ...valid,
      ordinary_output_hash: old.ordinary_output!.hash,
    });
  }
  for (const mask of [0x801, 0xa00, 0xbff, 0xc00, 0xfff])
    invalid(plan, checkpoint(plan, mask, aggregate));
  for (const value of ["", "-1", "1.0", "+1", "abc"])
    invalid(plan, checkpoint(plan, 0x800, aggregate.replace("5881", value)));
  for (const p of [plan, old]) {
    const zero = checkpoint(p, 0, summary);
    assert.equal(assertSummaryCheckpoint(p, zero, loop), 0);
    invalid(p, { ...zero, previous_error: aggregate });
    assert.equal(
      assertSummaryCheckpoint(p, checkpoint(p, 1023, summary), loop),
      1023,
    );
  }
});

test("length contracts render every legal mask within the old double-escape reserve", () => {
  const all =
    "SUMMARY_CONSTRAINT_PLACEMENT SUMMARY_TERMINAL_CONSTRAINT SUMMARY_INVALID_ITEM_ID SUMMARY_INVALID_CONSTRAINT_ADDITION SUMMARY_CONFLICTING_CONSTRAINT secret";
  const escaped = (s: string) =>
    Buffer.byteLength(JSON.stringify(JSON.stringify(s)));
  const maxima = [
    [0, 0],
    [0, 0],
    [0, 0],
  ];
  const check = (hint: string, group: number) => {
    maxima[group][0] = Math.max(maxima[group][0], hint.length);
    maxima[group][1] = Math.max(maxima[group][1], escaped(hint));
    assert.ok(hint.length <= 512);
    assert.ok(escaped(hint) <= escaped("\u0001".repeat(512)));
    assert.doesNotMatch(hint, /secret|5881|4096|items_bytes/);
    assert.ok(hint.endsWith("facts and conflicts."));
  };
  for (let low = 0; low <= 1023; low++) {
    const prior = outputFeedback(all, true, low, v3)!;
    assert.equal(outputFeedback(all, true, low, v4), prior);
    check(prior, 0);
    const hint = outputFeedback(summary, undefined, 0x400 | low, v4)!;
    check(hint, 1);
    assert.match(hint, /summary exceeded/);
    if (low)
      assert.ok(hint.endsWith(outputFeedback(summary, undefined, low, v3)!));
  }
  const whole = outputFeedback(aggregate, undefined, 0x800, v4)!;
  check(whole, 2);
  // UTF-16 units and bytes after two serializations for the low bits,
  // summary plus all low bits (0x7ff), and aggregate alone (0x800).
  assert.deepEqual(maxima, [
    [508, 514],
    [511, 517],
    [244, 250],
  ]);
  assert.equal(escaped("\u0001".repeat(512)), 3590);
  assert.equal(outputFeedback(summary, undefined, 0x7ff, v4)!.length, 511);
  assert.match(whole, /items array exceeded/);
  assert.doesNotMatch(whole, /summary exceeded/);
});

test("length contracts never infer a rejection from a provider, store or parse lookalike", () => {
  const calls = countStream();
  return withApp(
    "limits-lookalike-",
    calls.stream,
    async ({ app }) => {
      const refs = [app.store.put("Bridge notes")];
      const plan = createSummaryPlan({ ...options, refs });
      const original = app.store.eventById.bind(app.store);
      for (const origin of ["provider", "store", "invalid JSON"]) {
        for (const error of [
          summary,
          aggregate,
          aggregate + " secret",
          summary + "\nsecret",
          "Error: unrelated",
        ]) {
          const fail = (): never => {
            throw Error(error.slice("Error: ".length));
          };
          const owner = id();
          let current: SummaryCandidate = { items: [], completed: 0 };
          calls.script.summary = () =>
            origin === "provider"
              ? fail()
              : origin === "invalid JSON"
                ? textReply(error)
                : summaryReply([row]);
          app.store.eventById = (key) =>
            origin === "store" && key === "record" ? fail() : original(key);
          await assert.rejects(
            runSummary({
              ...options,
              plan,
              refs,
              candidate: current,
              loopID: owner,
              store: app.store,
              sessionID: app.host.sessionID,
              stream: calls.stream,
              consciousnessRevision: 1,
              checkpoint: (c) => {
                current = c;
              },
            }),
          );
          if (origin === "store") assert.equal(current.previous_error, error);
          if (origin === "provider")
            assert.ok(current.previous_error!.includes(error));
          if (origin === "invalid JSON")
            assert.match(current.previous_error!, /SyntaxError/);
          assert.equal(assertSummaryCheckpoint(plan, current, owner), 0);
          const request = summarySegmentRequest(
            plan,
            current,
            [],
            owner,
            0,
            1,
            true,
          );
          assert.equal(JSON.parse(request.text).previous_error, generic);
        }
      }
      app.store.eventById = original;
      assert.equal(calls.counts.summary, 15);
    },
    { model },
  );
});

test("length contracts retain simultaneous citation advice and skip it after aggregate-first failure", () => {
  const calls = countStream();
  return withApp(
    "limits-combined-",
    calls.stream,
    async ({ app }) => {
      const refs = [app.store.put("Bridge notes")];
      const plan = createSummaryPlan({ ...options, refs });
      for (const [symbol, mask] of [
        ["v", 0x600],
        ["報", 0x800],
      ] as const) {
        let current: SummaryCandidate = { items: [], completed: 0 };
        const owner = id();
        calls.script.summary = () =>
          summaryReply([
            { ...row, summary: symbol.repeat(1801), constraints: ["INJECTED"] },
          ]);
        await assert.rejects(
          runSummary({
            ...options,
            plan,
            refs,
            candidate: current,
            loopID: owner,
            store: app.store,
            sessionID: app.host.sessionID,
            stream: calls.stream,
            consciousnessRevision: 1,
            checkpoint: (c) => {
              current = c;
            },
          }),
          mask === 0x600 ? /MEMORY_SUMMARY_LIMIT/ : /SUMMARY_AGGREGATE_LIMIT/,
        );
        assert.equal(assertSummaryCheckpoint(plan, current, owner), mask);
        const hint = JSON.parse(
          summarySegmentRequest(plan, current, [], owner, 0, 1, true).text,
        ).previous_error;
        assert.equal(hint.includes("constraint_sources"), mask === 0x600);
        assert.equal(hint.includes("summary exceeded"), mask === 0x600);
        assert.equal(hint.includes("items array exceeded"), mask === 0x800);
        assert.match(hint, /1800 UTF-16/);
        assert.match(hint, /candidate_byte_limit/);
        assert.doesNotMatch(hint, /INJECTED|items_bytes/);
      }
    },
    { model },
  );
});

test("length contracts isolate v3 replay from a v4 retry sharing the exact request key", () => {
  const calls = countStream({
    summary: (_, n) =>
      summaryReply([
        {
          ...row,
          summary:
            n === 1 ? "q".repeat(1801) : n === 2 ? "Old reply" : "Fresh reply",
        },
      ]),
  });
  return withApp(
    "limits-replay-",
    calls.stream,
    async (f) => {
      const refs = [f.app.store.put("Bridge notes")];
      const modern = createSummaryPlan({ ...options, refs });
      const old = legacyPlan(modern);
      const saved = () => f.app.store.all<ModelCall>("ModelCall");
      const run = (
        plan: SummaryPlan,
        loopID: string,
        round: number,
        candidate: SummaryCandidate,
        checkpoint: (c: SummaryCandidate) => void = () => {},
      ) =>
        runSummary({
          ...options,
          plan,
          refs,
          candidate,
          round,
          loopID,
          store: f.app.store,
          sessionID: f.app.host.sessionID,
          stream: calls.stream,
          consciousnessRevision: 1,
          checkpoint,
        });
      let pending: SummaryCandidate = { items: [], completed: 0 };
      await assert.rejects(
        run(old, loop, 0, pending, (c) => {
          pending = c;
        }),
        /MEMORY_SUMMARY_LIMIT/,
      );
      // Golden bytes from the archived 2c2cd44 same-segment failure.
      assert.equal(
        pending.feedback,
        "000f1bb0ae0199bc233ce18b5fb964f934f5ef09d1deb9661d1701b3696932d9392",
      );
      const retry = summarySegmentRequest(old, pending, [], loop, 0, 1, true);
      assert.equal(
        hash(retry.text),
        "45d63c30a9d58e525f7bb0e0d5045d02af9ddd8f2c76b47788c203ab78e2a1ee",
      );
      assert.equal(JSON.parse(retry.text).previous_error, generic);
      const current = checkpoint(modern, 0x400, summary);
      const changed = summarySegmentRequest(
        modern,
        current,
        [],
        loop,
        0,
        1,
        true,
      );
      assert.equal(changed.requestKey, retry.requestKey);
      assert.notEqual(changed.text, retry.text);
      const progress = f.app.store.put({ old, pending });
      await f.restart();
      const restored = f.app.store.read<{
        old: SummaryPlan;
        pending: SummaryCandidate;
      }>(progress);
      assert.deepEqual(
        summarySegmentRequest(
          restored.old,
          restored.pending,
          [],
          loop,
          0,
          1,
          true,
        ),
        retry,
      );
      const prior = await run(restored.old, loop, 1, restored.pending);
      const existing = saved().at(-1)!;
      assert.equal(prior.items[0].summary, "Old reply");
      const message = (calls.calls[1].messages as AgentMessage[]).at(-1)!;
      assert.equal(message.role, "user");
      assert.equal(contentText(message.content), retry.text);
      assert.equal(calls.calls[1].system, old.system);
      assert.equal(calls.counts.summary, 2);
      await f.restart();
      await assert.rejects(
        run(modern, loop, 1, current),
        /BUDGET_MODEL_RECOVERY_IDENTITY_MISMATCH/,
      );
      assert.equal(calls.counts.summary, 2);
      assert.deepEqual(await run(old, loop, 1, pending), prior);
      assert.deepEqual(saved().at(-1), existing);
      assert.equal(calls.counts.summary, 2);
      const different = id();
      const fresh = checkpoint(modern, 0x400, summary, undefined, different);
      assert.deepEqual(
        summarySegmentRequest(modern, fresh, [], different, 0, 1, true),
        changed,
      );
      const result = await run(modern, different, 1, fresh);
      assert.equal(result.items[0].summary, "Fresh reply");
      assert.equal(calls.counts.summary, 3);
      const sent = (calls.calls[2].messages as AgentMessage[]).at(-1)!;
      assert.equal(sent.role, "user");
      assert.equal(contentText(sent.content), changed.text);
      assert.equal(calls.calls[2].system, modern.system);
      assert.notEqual(
        saved().at(-1)!.request_slot_id,
        existing.request_slot_id,
      );
    },
    { model },
  );
});

test("citation guidance preserves frozen v4 systems and their retry checkpoints", () => {
  for (const [base, digest, oldHash, priorDigest, priorHash, newHash] of [
    [
      SUMMARY_SYSTEM,
      "889de7b2cb0a5df9cd183687f655933f1f420884e2d330685ddae8441b761f48",
      "3dafc1c8a297b2088b8a9670b855a7411e8787a16f8e1ebf4c9a4a347633e210",
      "afe39255b919156a7b74ff63905dbe791b7b942e5bf02544ea71dd342f3349f3",
      "6a78f301344721a12aafa6848c009d163e7669187123b7b6bbe745ed9a65c8fa",
      "b77a0d61058347c8af1d75592bd88c48af5d9c066ddf71d2a8f17e68666654ae",
    ],
    [
      ORDINARY_SUMMARY_SYSTEM,
      "dd5bff8d0255d4da3d39d017882714613d7c652c1bf5867009c2f2c434fca600",
      "c04e158e6765ed6921af96d57e1efd704957d2e96cae1d38ed04782a07318651",
      "b46a2fa1214c0decc670cac67f79b899394bffaecbb1c86e44f9680ed90640c5",
      "d3cfdf14397c363f2c68741935dc35ce2bd059fd9b5dd286f2f2bb687da8c0a8",
      "61f493f72873bfe4cc09a674e685f9b93ae86a018133122963158f276b581706",
    ],
  ]) {
    const current = createSummaryPlan({ ...options, refs: [], system: base });
    assert.equal(current.ordinary_output!.hash, newHash);
    assert.equal(current.system.split(OUTPUT_INSTRUCTIONS_V4).length, 2);
    assert.match(
      current.system,
      /Root constraint_additions and constraint_retractions require \[\{item_id,constraint,source_quote,source_ref\}\], never strings\. Target a returned prior item\./,
    );
    assert.match(
      current.system,
      /Only source_authority entries authorize constraint edits\. Use their IDs only as source_ref, never item_id\./,
    );
    assert.match(current.system, /Quote the rule or explicit change verbatim/);
    // Reconstitute d078c18 from the unchanged Settings template, without
    // calling today's ordinary constructor to obtain the historical prompt.
    const system = base
      .replace(
        "At most 12 topics, summary <=1800 characters, each list",
        "Each list",
      )
      .replace(
        "candidate_byte_limit bounds the UTF-8 bytes of JSON.stringify(items), including field names, punctuation and escaped strings.",
        "Rewrite to leave margin under both limits for this request. Avoid appending or repeating across fields. Keep facts, evidence and effective constraints.",
      )
      .replace(
        /To explicitly replace[^\n]+(?=\nSupplemental_context)/,
        OUTPUT_INSTRUCTIONS_V4,
      );
    // Rebuild the 8180b37 system from the historical template, independently
    // of the current constructor. Pin both ordinary and World prompt bytes.
    const prior = base
      .replace(
        "At most 12 topics, summary <=1800 characters, each list",
        "Each list",
      )
      .replace(
        /candidate_byte_limit bounds [^\n]+?(?= For an existing topic)/,
        "Leave margin under both limits. Deduplicate without losing facts, evidence or effective constraints.",
      )
      .replace(
        /For an existing topic [^\n]+?(?= To explicitly replace)/,
        "Keep each existing topic's exact item_id from previous_items. Never repurpose IDs or revive a terminal topic. Omit item_id for new topics. The host assigns IDs. Never emit host-owned source_refs or last_activity_at. Checks and paraphrases create no activity.",
      )
      .replace(
        /Only source_authority entries can [^\n]+?(?= Supplemental sources require)/,
        "Only source_authority entries authorize constraint edits. Use their IDs only as source_ref, never item_id. Give a verbatim source_quote for the rule or explicit change. A current raw MASTER_ORIGINAL quote can support a faithful paraphrase, correction or retraction. A raw correction may replace a value in constraints without a separate addition.",
      )
      .replace(
        /For new topics with [^\n]+?(?= MASTER_WORLD may)/,
        "If previous_items is empty for this segment, omit all item_id fields and return constraint_additions and constraint_retractions as []. For new items without standing rules use constraints=[] and omit constraint_sources. Prefer complete authorized literals. Cite each new item's paraphrased constraints in its constraint_sources [{constraint,source_quote,source_ref}] without item_id. Copy constraint exactly from constraints. Quote current authorized raw text verbatim. Never drop real rules. New items with unauthorized constraints block publication. New items inherit no supplemental scope.",
      )
      .replace(
        /To explicitly replace[^\n]+(?=\nSupplemental_context)/,
        OUTPUT_INSTRUCTIONS_V4,
      );
    for (const [bytes, frozenDigest, frozenHash] of [
      [system, digest, oldHash],
      [prior, priorDigest, priorHash],
    ]) {
      assert.equal(hash(bytes), frozenDigest);
      const frozen = {
        ...current,
        system: bytes,
        system_hash: frozenDigest,
        ordinary_output: {
          version: v4,
          hash: frozenHash,
          item_semantic_at: {},
        },
      };
      const error = "Error: SUMMARY_UNAUTHORIZED_NEW_CONSTRAINT";
      const pending = checkpoint(frozen, 0x200, error);
      const retry = (p: SummaryPlan, c: SummaryCandidate) =>
        summarySegmentRequest(p, c, [], loop, 0, 1, true);
      const original = retry(frozen, pending);
      assert.match(
        JSON.parse(original.text).previous_error,
        /constraint_sources/,
      );
      assert.deepEqual(
        retry(current, checkpoint(current, 0x200, error)),
        original,
      );
      assert.throws(
        () => retry(current, pending),
        /SUMMARY_OUTPUT_CHECKPOINT_MISMATCH/,
      );
      assert.throws(
        () => retry({ ...frozen, system: current.system }, pending),
        mismatch,
      );
    }
  }
});
