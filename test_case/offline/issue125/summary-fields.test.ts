import assert from "node:assert/strict";
import test from "node:test";
import { contentText } from "@earendil-works/pi-ai";
import {
  fixtureModel,
  type AgentMessage,
} from "../../../src/pi_secretary/src/model.ts";
import { id } from "../../../src/pi_secretary/src/store.ts";
import { summaryAuthorities } from "../../../src/pi_secretary/src/summary-authority.ts";
import { OUTPUT_SHAPES_V5 } from "../../../src/pi_secretary/src/summary-output.ts";
import {
  assertSummaryCheckpoint,
  createSummaryPlan,
  runSummary,
  summarySegmentRequest,
  type SummaryCandidate,
} from "../../../src/pi_secretary/src/summary.ts";
import { input } from "../issue145/helpers/wp4.ts";
import {
  countStream,
  itemCandidate,
  textReply,
  withApp,
} from "../issue147/helpers/regression-harness.ts";

const model = { ...fixtureModel, contextWindow: 200000, maxTokens: 16384 };
const addition = "SUMMARY_INVALID_CONSTRAINT_ADDITION";
const target = "SUMMARY_INVALID_ITEM_ID " + addition;
const unauthorized = "SUMMARY_UNAUTHORIZED_NEW_CONSTRAINT";
const placed = "SUMMARY_CONSTRAINT_PLACEMENT";

// The expected numbers independently lock the persisted bit assignments.
// Very different failures share native errors, including the two-code pair.
test("field feedback distinguishes row format, target and evidence at the original throw", () => {
  const calls = countStream();
  return withApp(
    "summary-fields-",
    calls.stream,
    async (f) => {
      const rule = "Keep the paint sealed.";
      const source_ref = await input(f.app, rule);
      const refs = [f.app.store.eventById(source_ref)!.payload];
      const old = itemCandidate({
        item_id: id(),
        summary: "Cabinet",
        constraints: ["Prior rule"],
      });
      const { item_id, ...fresh } = { ...old, constraints: [rule] };
      const good = {
        item_id,
        constraint: rule,
        source_quote: rule,
        source_ref,
      };
      const invalid = { ...good, source_quote: "No such quote" };
      const alias = "Seal the paint.";
      const newItem = { ...fresh, constraints: [alias] };
      const citation = { constraint: alias, source_quote: rule, source_ref };
      const seen: {
        ref: ReturnType<typeof f.app.store.put>;
        retry: ReturnType<typeof summarySegmentRequest>;
      }[] = [];
      const failed = async (
        reply: object,
        mask: number,
        native: string,
        empty = false,
        mirror?: true,
      ) => {
        const items = empty ? [] : [old];
        const loopID = id();
        const plan = createSummaryPlan({
          model,
          refs,
          items,
          ordinary: true,
          commitments: [],
          sources: [{ id: source_ref, text: rule }],
          authorities: summaryAuthorities(f.app.store, items, [source_ref]),
          extra: {
            previous_items: ["untrusted"],
            output_contract: { spoof: true },
            extra: "kept",
          },
        });
        calls.script.summary = () => textReply(JSON.stringify(reply));
        let candidate: SummaryCandidate = { items, completed: 0 };
        const before = calls.counts.summary;
        await assert.rejects(
          runSummary({
            model,
            refs,
            plan,
            candidate,
            loopID,
            ordinary: true,
            commitments: [],
            store: f.app.store,
            stream: calls.stream,
            sessionID: f.app.host.sessionID,
            consciousnessRevision: 1,
            checkpoint: (c) => {
              candidate = c;
            },
          }),
          { message: "Error: " + native },
        );
        assert.equal(calls.counts.summary, before + 1);
        assert.equal(candidate.previous_error, "Error: " + native);
        assert.equal(candidate.missing_addition_mirror, mirror);
        assert.equal(candidate.completed, 0);
        assert.deepEqual(candidate.items, items);
        assert.equal(assertSummaryCheckpoint(plan, candidate, loopID), mask);
        const sent = calls.calls.at(-1)!;
        assert.equal(sent.system, plan.system);
        const user = (sent.messages as AgentMessage[])[1];
        assert.equal(user.role, "user");
        const actual = JSON.parse(contentText(user.content));
        assert.equal(actual.extra, "kept");
        assert.deepEqual(actual.previous_items, items);
        assert.equal(Object.keys(actual).at(-1), "output_contract");
        assert.deepEqual(
          actual.output_contract,
          empty ? OUTPUT_SHAPES_V5.newOnly : OUTPUT_SHAPES_V5.mixed,
        );
        const retry = summarySegmentRequest(
          plan,
          candidate,
          [],
          loopID,
          0,
          1,
          true,
        );
        const hint: string = JSON.parse(retry.text).previous_error;
        assert.equal(
          retry.text,
          JSON.stringify({
            ...actual,
            previous_error: hint,
            candidate_byte_limit: Math.floor(actual.candidate_byte_limit * 0.8),
          }),
        );
        assert.ok(Buffer.byteLength(hint) <= 512);
        for (const value of [
          rule,
          source_ref,
          item_id,
          alias,
          invalid.source_quote,
          native,
        ])
          assert.ok(!hint.includes(value));
        seen.push({ ref: f.app.store.put({ plan, candidate, loopID }), retry });
        return hint;
      };
      const add = (...rows: unknown[]) => ({
        items: [{ ...old, constraints: [rule] }],
        constraint_additions: rows,
      });
      for (const row of [
        rule,
        null,
        {},
        { item_id: 3 },
        { item_id: "" },
        { item_id: "  " },
      ]) {
        const hint = await failed(add(row), 0x42000, target);
        assert.match(hint, /constraint_additions\[\].*source_quote/);
        assert.doesNotMatch(hint, /target|item_id|identity/i);
      }
      const badID = { item_id: "missing" };
      const bad = await failed(add(badID), 0x44000, target);
      assert.match(bad, /item_id.*returned prior/);
      assert.doesNotMatch(bad, /source_quote/);
      await failed(add(rule, badID), 0x46000, target);
      await failed(
        { items: [fresh], constraint_additions: [good] },
        0x44000,
        target,
      );
      await failed({ items: [old, old] }, 0x41000, "SUMMARY_DUPLICATE_ITEM_ID");
      await failed(
        { items: [{ ...old, item_id: "missing" }] },
        0x41000,
        "SUMMARY_INVALID_ITEM_ID",
      );
      const absent = await failed(
        {
          items: [fresh],
          constraint_additions: [{ ...good, item_id: "missing" }],
        },
        0x44000,
        target,
        true,
      );
      assert.match(absent, /constraint_additions\[\].*No prior target/);
      assert.doesNotMatch(absent, /item_id|citation failed|lacked a matching/i);
      assert.match(
        absent,
        /Bind paraphrases.*constraint_sources.*source_quote/,
      );
      const madeUp = await failed(
        { items: [{ ...fresh, item_id: "guessed" }] },
        0x41000,
        "SUMMARY_INVALID_ITEM_ID",
        true,
      );
      assert.match(madeUp, /Omit items\[\]\.item_id/);
      assert.doesNotMatch(madeUp, /use each prior/i);
      const bare = await failed(
        { items: [fresh], constraint_additions: [rule] },
        0x42000,
        target,
        true,
      );
      assert.match(bare, /Leave the array empty/);
      assert.doesNotMatch(
        bare,
        /array of objects|use each prior|returned prior/i,
      );
      const both = await failed(
        { items: [newItem], constraint_additions: [rule] },
        0x42200,
        target,
        true,
      );
      assert.equal(both.split("constraint_sources").length, 2);
      assert.match(both, /constraint_additions/);
      const uncited = await failed(
        { items: [newItem] },
        0x10200,
        unauthorized,
        true,
      );
      assert.match(uncited, /failed literal authorization/);
      assert.equal(uncited.split("constraint_sources").length, 2);
      const explicit = await failed(
        {
          items: [
            {
              ...newItem,
              constraint_sources: [
                citation,
                { ...citation, source_quote: "forged" },
              ],
            },
          ],
        },
        0x20000,
        unauthorized,
        true,
      );
      assert.match(explicit, /citation failed authorization/);
      assert.doesNotMatch(explicit, /lacked|invented/);
      // A single matching citation can fail even with no competing entry.
      const denied = await failed(
        {
          items: [
            {
              ...newItem,
              constraint_sources: [{ ...citation, source_ref: id() }],
            },
          ],
        },
        0x20000,
        unauthorized,
        true,
      );
      assert.equal(denied, explicit);
      const binding = await failed(
        {
          items: [
            {
              ...newItem,
              constraint_sources: [{ ...citation, constraint: "wrong" }],
            },
          ],
        },
        0x50200,
        "SUMMARY_INVALID_NEW_CONSTRAINT_SOURCE",
        true,
      );
      assert.match(binding, /same item/);
      assert.equal(binding.split("constraint_sources").length, 2);
      await failed(add(invalid), 0x48000, addition);
      await failed(
        { items: [old], constraint_retractions: [good] },
        0x48000,
        "SUMMARY_INVALID_CONSTRAINT_RETRACTION",
      );
      const mirror = await failed(
        { items: [old], constraint_additions: [good, invalid] },
        0x48000,
        addition + " SUMMARY_INVALID_CONSTRAINT_EVIDENCE",
        false,
        true,
      );
      assert.match(mirror, /Mirror/);
      assert.match(mirror, /source_quote/);
      const misplaced = await failed(
        { items: [{ ...old, constraint_additions: [rule] }] },
        0x40000,
        placed + " " + target,
      );
      assert.match(misplaced, /Root only/);
      assert.doesNotMatch(misplaced, /prior item|item_id|target|identity/i);
      await failed(
        { items: [{ ...old, constraint_sources: [] }] },
        0x40000,
        placed,
      );
      await failed(
        {
          items: [old],
          constraint_retractions: [{ ...good, constraint: old.constraints[0] }],
        },
        0x40000,
        "SUMMARY_CONFLICTING_CONSTRAINT",
      );
      // Binding advice must not invite a citation on the old item.
      const misplacedBinding = await failed(
        { items: [{ ...old, constraint_sources: [citation] }] },
        0x50000,
        placed + " SUMMARY_INVALID_NEW_CONSTRAINT_SOURCE",
      );
      assert.equal(misplacedBinding.split("constraint_sources").length, 2);
      assert.match(misplacedBinding, /only new items|new items only/i);
      const count = calls.counts.summary;
      await f.restart();
      for (const { ref, retry } of seen) {
        const state = f.app.store.read<{
          plan: ReturnType<typeof createSummaryPlan>;
          candidate: SummaryCandidate;
          loopID: string;
        }>(ref);
        assert.deepEqual(
          summarySegmentRequest(
            state.plan,
            state.candidate,
            [],
            state.loopID,
            0,
            1,
            true,
          ),
          retry,
        );
      }
      assert.equal(calls.counts.summary, count);
    },
    { model },
  );
});
