import test from "node:test";
import assert from "node:assert/strict";
import type { AlignmentProposal } from "../../../src/pi_secretary/src/memory-alignment-contract.ts";
import type {
  MemoryItemState,
  UserInstructions,
  WorldAssertion,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  summaryEdit,
  worldSummaryEdit,
} from "../../../src/pi_secretary/src/alignment-summary.ts";
import {
  budgetConfig,
  requestBudget,
} from "../../../src/pi_secretary/src/budget.ts";
import { fixtureModel } from "../../../src/pi_secretary/src/model.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import {
  canonicalHeader,
  WORKING_MEMORY_PREFIX,
} from "../../../src/pi_secretary/src/context-projection.ts";
import {
  itemCandidate,
  memory,
} from "../issue147/helpers/regression-harness.ts";
import {
  fixture,
  maintenanceModel,
  input,
  until,
  deltas,
  findings,
} from "./helpers/wp4.ts";
process.env.SECRETARY_ALIGNMENT_PERIOD_SECONDS = "10";
process.env.SECRETARY_MEMORY_UPDATE_SECONDS = "3600";

const oldText = "Station 782",
  replacement = "Station 679",
  extra = "keep the manifest on file.";
const before = "🚆 Route via " + oldText + ", " + extra;
const after = "🚆 Route via " + replacement + ", " + extra;
const edit = { from: oldText, to: replacement };
type Patch = NonNullable<AlignmentProposal["patch"]>;
const patch: Patch = {
  field: "summary",
  preimage: before,
  value: after,
  replace: edit,
};

test("verified summary substitution requires a unique span, exact full after-image, quoted replacement and no other field", () => {
  const proposal = (patch: Patch): AlignmentProposal => ({
    target_kind: "item",
    change: "field_patch",
    quote: replacement,
    scope: "shipping",
    reason: "new route",
    source_id: "s1",
    patch,
  });
  assert.deepEqual(summaryEdit(proposal(patch)), edit);
  const linked = worldSummaryEdit(oldText, replacement)!;
  assert.deepEqual(linked, { from: "782", to: "679" });
  assert.deepEqual(
    summaryEdit(proposal({ ...patch, replace: undefined }), linked),
    linked,
  );
  assert.equal(worldSummaryEdit("old starting place", "new end"), undefined);
  for (const bad of [
    { ...patch, field: "constraints" as const, index: 0 },
    { ...patch, index: 0 },
    { ...patch, replace: undefined },
    { ...patch, preimage: before + oldText, value: after + oldText },
    { ...patch, value: after + " Also dispatch." },
    { ...patch, value: after.replace(extra, "") },
    {
      ...patch,
      replace: { from: oldText, to: "Station 846" },
      value: before.replace(oldText, "Station 846"),
    },
    { ...patch, replace: { from: "", to: replacement } },
    { ...patch, replace: { from: oldText, to: "" } },
  ])
    assert.equal(summaryEdit(proposal(bad)), undefined);
  assert.equal(
    summaryEdit(
      proposal({
        ...patch,
        replace: undefined,
        preimage: "1782",
        value: "1679",
      }),
      linked,
    ),
    undefined,
  );
  assert.equal(
    summaryEdit(
      proposal({
        ...patch,
        replace: { from: before, to: replacement },
        value: replacement,
      }),
      linked,
    ),
    undefined,
  );
});

for (const mode of ["world", "log"] as const) {
  const base = mode === "log" ? maintenanceModel : fixtureModel;
  // Restore each scenario's pre-summary margin at the 60% threshold.
  // The published header includes the correction and WAITING guidance.
  const headerCost = mode === "log" ? 3_153 : 3_146;
  const model = {
    ...base,
    contextWindow: base.contextWindow + Math.ceil(headerCost / (0.95 * 0.6)),
  };
  const run = (work: Parameters<typeof fixture>[0]) => fixture(work, model);
  test(
    "full forward proof and exact scoped summary substitution from " + mode,
    () =>
      run(async (app, s, f) => {
        const assertBelowMaintenance = () => {
          const budget = requestBudget(
            f.app.host.model,
            f.app.host.previewContext(),
          );
          assert.equal(budget.effective_context_window, model.contextWindow);
          assert(
            budget.occupancy < budgetConfig().normal,
            JSON.stringify(budget),
          );
          assert.equal(f.app.store.all("MaintenanceCycle").length, 0);
        };
        const { store, host } = app;
        const origin = await input(app, before);
        let source = "",
          sourceTime = "",
          priorID = "";
        if (mode === "world") {
          const scope = {
            session_id: host.sessionID,
            task_id: null,
            execution_id: null,
          };
          const field = { subject: "role:master", predicate: "entity.note" };
          app.world!.ownerChange(
            {
              version: 1,
              batch_id: id(),
              changes: [{ ...field, intent: "ASSERT", value: oldText }],
            },
            scope,
          );
          priorID = store.all<WorldAssertion>("WorldAssertion")[0].id;
          app.world!.ownerChange(
            {
              version: 1,
              batch_id: id(),
              changes: [
                {
                  ...field,
                  intent: "CORRECT",
                  value: replacement,
                  target_fact_id: priorID,
                },
              ],
            },
            scope,
          );
          const live = store
            .all<WorldAssertion>("WorldAssertion")
            .find((v) => v.status === "LIVE")!;
          source = live.id;
          sourceTime = live.observed_at;
        } else {
          source = await input(app, "Change route to " + replacement);
          sourceTime = store.eventById(source)!.occurred_at;
        }
        const recent = await input(app, "Awaiting dispatch. Do not start.");
        const activity = store.eventById(recent)!.occurred_at;
        const item = itemCandidate({
          item_id: id(),
          summary: before,
          constraints: [],
          state: "OPEN",
          revision: 1,
          obligation_scope: before,
          residual_scope: "Await dispatch",
          progress: "WAITING",
          source_event_ids: [recent],
          source_refs: [store.eventById(origin)!.payload],
          semantic_at: activity,
          last_activity_at: activity,
          last_source_sequence: store.eventById(recent)!.sequence,
        });
        store.commit([
          revise(memory(app), { items: [item], memory_updated_at: activity }),
        ]);
        let current: Patch =
          mode === "world"
            ? { ...patch, replace: undefined }
            : {
                field: "constraints",
                index: 0,
                preimage: oldText,
                value: replacement,
              };
        s.propose = (p) =>
          p.sources
            .filter((a) => a.ref.id === source)
            .map((a) => ({
              target_kind: "item",
              change: "field_patch",
              source_id: a.key,
              quote: replacement,
              scope: before,
              reason: "change the route only",
              target_id: item.item_id,
              target_revision: 1,
              patch: current,
            }));
        assertBelowMaintenance();
        let firstProof;
        if (mode === "log") {
          await until(app, () => findings(app)[0]?.state === "UNRESOLVED");
          const rejected = findings(app)[0];
          assert.equal(
            store.read<{ reason: string }>(rejected.details_ref).reason,
            "MEMORY_FIELD_PREIMAGE_MISMATCH",
          );
          firstProof = rejected.forward_ref!.sha256;
          assert.equal(deltas(app).length, 0);
          assert.deepEqual(memory(app).items, [item]);
          current = patch;
        }
        await until(
          app,
          () => findings(app)[0]?.state === "PENDING_FORWARD_CHECK",
        );
        assert.equal(deltas(app).length, 0);
        assert.equal(findings(app)[0].forward_ref, null);
        await until(app, () => findings(app)[0]?.state === "ADOPTED");
        assert.equal(findings(app).length, 1);
        assert.notEqual(findings(app)[0].forward_ref!.sha256, firstProof);
        assert.equal(deltas(app).length, 1);
        const receipt = deltas(app)[0];
        assert.equal(receipt.actor, "HOST");
        assert.equal(receipt.origin, "ALIGNMENT");
        assert.equal(receipt.semantic_at, sourceTime);
        const payload = store.read<{
          patch: Patch;
          replaced_world?: { id: string };
        }>(receipt.payload_ref!);
        const verified = mode === "world" ? { from: "782", to: "679" } : edit;
        assert.deepEqual(payload.patch, { ...patch, replace: verified });
        assert.equal(payload.replaced_world?.id, priorID || undefined);
        const [updated] = memory(app).items;
        assert.deepEqual(updated, {
          ...item,
          summary: after,
          revision: 2,
          source_refs: updated.source_refs,
          last_operation_id: updated.last_operation_id,
          last_receipt_id: receipt.id,
        });
        assert.equal(memory(app).memory_updated_at, activity);
        const view = JSON.parse(
          canonicalHeader(memory(app), store).slice(
            WORKING_MEMORY_PREFIX.length,
          ),
        );
        assert.equal(view.field_corrections.rows[0].superseded, verified.from);
        assert.equal(view.field_corrections.rows[0].replacement, verified.to);
        assert(
          s.packets.some(
            (p) =>
              p.proposal?.patch?.field === "summary" &&
              p.sources.some((v) => v.ref.id === recent),
          ),
        );
        // Simulate a republish that changes only a sibling field. The real
        // pump must keep the receipt and full header across a new observation,
        // including a World summary with its linked predecessor.
        const record = store.get<MemoryItemState>(
          "MemoryItemState",
          item.item_id,
        );
        const republished = {
          ...updated,
          revision: 3,
          goals: ["Confirm delivery"],
        };
        store.commit([
          revise(record, { item: republished }),
          revise(memory(app), { items: [republished] }),
        ]);
        const adopted = findings(app)[0];
        const header = canonicalHeader(memory(app), store);
        assertBelowMaintenance();
        let seen = false;
        const propose = s.propose;
        s.propose = (p) =>
          p.sources
            .filter((a) => a.ref.id === source)
            .map((a) => {
              seen = true;
              return {
                target_kind: "item",
                change: "conflict",
                source_id: a.key,
                quote: replacement,
                scope: before,
                reason: "Repeated observation",
                target_id: item.item_id,
                target_revision: 3,
              };
            });
        await until(app, () => seen);
        assert.deepEqual(findings(app), [adopted]);
        assert.equal(canonicalHeader(memory(app), store), header);
        assert.equal(deltas(app).length, 1);

        // Recheck on a changed instruction via the real queue. The old field
        // is already present, so the recheck has no write authority.
        store.commit([
          revise(store.all<UserInstructions>("UserInstructions")[0], {
            content: "Keep replies concise.",
            updated_by: "MASTER_UI",
          }),
        ]);
        s.propose = (p) =>
          propose(p).map((v) => ({ ...v, target_revision: 3 }));
        await until(
          app,
          () => findings(app)[0].state === "PENDING_FORWARD_CHECK",
        );
        assert.equal(canonicalHeader(memory(app), store), header);
        const reopened = await f.restart();
        assert.equal(canonicalHeader(memory(reopened), reopened.store), header);
        await until(reopened, () => findings(reopened)[0].state === "ADOPTED");
        const renewed = findings(reopened)[0];
        assert.equal(renewed.mutation_receipt_id, receipt.id);
        assert.notEqual(
          renewed.forward_ref!.sha256,
          adopted.forward_ref!.sha256,
        );
        assert.equal(canonicalHeader(memory(reopened), reopened.store), header);
        assert.equal(deltas(reopened).length, 1);
        assertBelowMaintenance();
      }),
  );
}
