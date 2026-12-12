import test from "node:test";
import assert from "node:assert/strict";
import type { AlignmentProposal } from "../../../src/pi_secretary/src/memory-alignment-contract.ts";
import {
  summaryEdit,
  worldSummaryEdit,
} from "../../../src/pi_secretary/src/alignment-summary.ts";
import type { WorldAssertion } from "../../../src/pi_secretary/src/contracts.ts";
import {
  fieldContext,
  reversesFieldCorrection,
} from "../../../src/pi_secretary/src/memory-field-corrections.ts";
import { hash, id, revise } from "../../../src/pi_secretary/src/store.ts";
import {
  itemCandidate,
  memory,
} from "../issue147/helpers/regression-harness.ts";
import {
  fixture,
  input,
  until,
  deltas,
  findings,
  reviews,
} from "./helpers/wp4.ts";

process.env.SECRETARY_ALIGNMENT_PERIOD_SECONDS = "10";
process.env.SECRETARY_MEMORY_UPDATE_SECONDS = "3600";

const old = "封面用纸为每平方米 240 克",
  keep = "另留两套签样";
const before = old + "，" + keep + "。";
const scope = "待通知后印制。" + before;
const quote = "画册封面用纸每平方米 190 克";
const patches = {
  constraints: {
    field: "constraints",
    index: 0,
    preimage: old,
    value: old.replace("240", "190"),
  },
  summary: {
    field: "summary",
    preimage: before,
    value: before.replace("240", "190"),
    replace: { from: "240", to: "190" },
  },
} as const;

test("only a linked, exact one-token substitution can witness a nonliteral numbered constraint", () => {
  const linked = worldSummaryEdit("Station North", "Station South")!;
  const quote = "Station South";
  const patch = {
    field: "constraints",
    index: 0,
    preimage: "Collect at North before noon",
    value: "Collect at South before noon",
  } as const;
  assert.deepEqual(summaryEdit({ patch, quote }, linked), linked);
  assert.equal(summaryEdit({ patch, quote }), undefined);
  for (const bad of [
    { ...patch, field: "decisions" as const },
    { ...patch, index: undefined },
    { ...patch, index: -1 },
    { ...patch, value: "Station South" },
    { ...patch, preimage: "Northeast", value: "Southeast" },
    { ...patch, preimage: "North North", value: "South North" },
    { ...patch, replace: { from: "North before noon", to: "South" } },
    { ...patch, value: patch.value + " and dispatch" },
  ])
    assert.equal(summaryEdit({ patch: bad, quote }, linked), undefined);
});

for (const first of ["summary", "constraints", "conflict"] as const)
  test(
    "linked World repair keeps separate field proofs and receipts: " + first,
    () =>
      fixture(async (initial, s, f) => {
        let app = initial;
        const origin = await input(app, before);
        const event = app.store.eventById(origin)!;
        const item = itemCandidate({
          item_id: id(),
          summary: before,
          constraints: [old, keep],
          obligation_scope: scope,
          revision: 1,
          state: "OPEN",
          progress: "WAITING",
          residual_scope: "待通知",
          source_event_ids: [origin],
          source_refs: [event.payload],
          last_activity_at: event.occurred_at,
          last_source_sequence: event.sequence,
        });
        app.store.commit([revise(memory(app), { items: [item] })]);
        const sid = app.host.sessionID;
        const owner = { session_id: sid, task_id: null, execution_id: null };
        const common = { subject: "role:master", predicate: "entity.note" };
        app.world!.ownerChange(
          {
            version: 1,
            batch_id: id(),
            changes: [
              {
                ...common,
                intent: "ASSERT",
                value: quote.replace("190", "240"),
              },
            ],
          },
          owner,
        );
        const prior = app.store.all<WorldAssertion>("WorldAssertion")[0];
        app.world!.ownerChange(
          {
            version: 1,
            batch_id: id(),
            changes: [
              {
                ...common,
                intent: "CORRECT",
                value: quote,
                target_fact_id: prior.id,
              },
            ],
          },
          owner,
        );
        const source = app.store
          .all<WorldAssertion>("WorldAssertion")
          .find((x) => x.status === "LIVE")!;
        const row = () =>
          memory(app).items.find((i) => i.item_id === item.item_id)!;
        const a =
          first === "constraints" ? patches.constraints : patches.summary;
        const b =
          first === "constraints" ? patches.summary : patches.constraints;
        const p: AlignmentProposal = {
          source_id: "",
          quote,
          reason: "correct the paper weight only",
          scope,
          target_kind: "item",
          change: "field_patch",
          target_id: item.item_id,
          target_revision: 1,
          patch: patches.constraints,
          world_change: {
            intent: "CORRECT",
            ...common,
            value: quote,
            target_fact_id: prior.id,
          },
        };
        let calls = 0;
        s.propose = (packet) => {
          const ref = packet.sources.find((r) => r.ref.id === source.id);
          if (!ref) return [];
          calls++;
          return [{ ...p, source_id: ref.key }];
        };
        await until(app, () => findings(app)[0]?.state === "UNRESOLVED");
        const [failed] = findings(app);
        assert.equal(
          app.store.read<{ reason: string }>(failed.details_ref).reason,
          "INVALID_MEMORY_CHANGE",
        );
        assert.equal(failed.forward_ref, null);
        delete p.world_change;
        p.patch = a;
        await until(app, () => deltas(app).length === 1);
        const [adopted] = findings(app);
        assert.equal(adopted.id, failed.id);
        assert.equal(
          adopted.finding_key,
          hash(
            JSON.stringify([
              adopted.domain,
              sid,
              "world",
              source.id,
              hash(quote),
              "item",
              scope.normalize("NFKC"),
            ]),
          ),
        );
        assert.equal(row().summary, a.field === "summary" ? a.value : before);
        assert.deepEqual(row().constraints, [
          a.field === "constraints" ? a.value : old,
          keep,
        ]);
        const repeat = async () => {
          const n = calls;
          await until(app, () => calls > n);
          assert.deepEqual(findings(app), [adopted]);
          assert.equal(deltas(app).length, 1);
        };
        p.target_revision = 2;
        await repeat();
        p.patch = b;
        if (first === "summary") {
          p.target_id = id();
          await repeat();
          p.target_id = item.item_id;
          p.patch = { ...b, value: b.value + "，可立即印制" };
          await repeat();
          p.patch = b;
          p.target_revision = 1;
          await repeat();
          p.target_revision = 2;
        }
        await until(app, () =>
          findings(app).some((x) => x.state === "PENDING_FORWARD_CHECK"),
        );
        const secondary = () => findings(app).find((x) => x.id !== adopted.id)!;
        const pending = secondary();
        assert.equal(pending.forward_ref, null);
        assert.equal(deltas(app).length, 1);
        if (first === "conflict") {
          s.verdict = (_, packet) => (packet.proposal ? "superseded" : "clear");
          await until(app, () => secondary().state === "SUPERSEDED");
          const n = calls;
          await until(app, () => calls > n);
          assert.equal(secondary().state, "SUPERSEDED");
          assert.equal(deltas(app).length, 1);
          assert.deepEqual(row().constraints, [old, keep]);
          return;
        }
        app = await f.restart();
        await until(app, () => deltas(app).length === 2);
        assert.deepEqual(
          findings(app).find((x) => x.id === adopted.id),
          adopted,
        );
        assert.equal(secondary().id, pending.id);
        assert.equal(secondary().state, "ADOPTED");
        assert.notEqual(
          secondary().forward_ref!.sha256,
          adopted.forward_ref!.sha256,
        );
        for (const finding of findings(app)) {
          const proof = app.store.read<{
            finding_key: string;
            disposition: string;
          }>(finding.forward_ref!);
          assert.equal(proof.disposition, "CONFIRMED");
          assert.equal(proof.finding_key, finding.finding_key);
          const receipt = deltas(app).find(
            (v) => v.id === finding.mutation_receipt_id,
          )!;
          assert.equal(receipt.alignment_finding_id, finding.id);
          assert.equal(
            app.store.read<{ replaced_world: { id: string } }>(
              receipt.payload_ref!,
            ).replaced_world.id,
            prior.id,
          );
        }
        assert.equal(row().summary, patches.summary.value);
        assert.deepEqual(row().constraints, [patches.constraints.value, keep]);
        assert.equal(row().revision, 3);
        for (const k of [
          "obligation_scope",
          "last_activity_at",
          "progress",
          "residual_scope",
          "source_event_ids",
        ] as const)
          assert.deepEqual(row()[k], item[k]);
        const corrections = fieldContext(app.store, sid, [
          row(),
        ]).field_corrections;
        assert(corrections && "rows" in corrections);
        assert.equal(corrections.rows.length, 2);
        for (const patch of [a, b]) {
          assert.equal(
            reversesFieldCorrection(
              app.store,
              sid,
              row(),
              { ...patch, preimage: patch.value, value: patch.preimage },
              event.sequence,
            ),
            true,
          );
          p.target_revision = 3;
          p.patch = patch;
          const n = calls;
          await until(app, () => calls > n);
          assert.equal(deltas(app).length, 2);
          assert.equal(findings(app).length, 2);
          assert.equal(secondary().state, "ADOPTED");
        }
        const request = reviews(app).find(
          (j) => j.id === failed.job_id,
        )!.request_ref!;
        assert.match(
          app.store.read<{ messages: { content: string }[] }>(request)
            .messages[0].content,
          /omit world_change/i,
        );
      }),
  );
