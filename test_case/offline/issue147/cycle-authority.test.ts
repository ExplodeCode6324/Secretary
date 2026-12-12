import test from "node:test";
import assert from "node:assert/strict";
import {
  countStream,
  withApp,
  memory,
  cycles,
  summaryReply,
  textReply,
  type Fixture,
} from "./helpers/regression-harness.ts";
import {
  queryMemoryState,
  memoryItems,
} from "../../../src/pi_secretary/src/memory-state.ts";
import { maintenanceControl } from "../../../src/pi_secretary/src/maintenance-control.ts";
import { base, id, revise } from "../../../src/pi_secretary/src/store.ts";
import type {
  CoreIdentity,
  MemoryItemState,
  WorkItem,
} from "../../../src/pi_secretary/src/contracts.ts";

async function setup(
  f: Fixture,
  script: ReturnType<typeof countStream>,
  count: number,
) {
  const cs = memory(f.app);
  // Contract-valid legacy authority fixture. Existing records may exceed the
  // 16-string model output limit; the approved guard explicitly preserves them.
  const item: WorkItem = {
    item_id: id(),
    revision: 1,
    state: "OPEN",
    tier: "ACTIVE",
    summary: "Existing constraint authority",
    goals: [],
    constraints: Array.from({ length: count }, (_, n) => `rule-${n}`),
    decisions: [],
    open_questions: [],
    unfulfilled_commitments: [],
    task_refs: [],
    source_refs: [f.app.store.put("Retained legacy constraint authority")],
    last_activity_at: new Date().toISOString(),
    pending_owner: "MAIN",
  };
  const record: MemoryItemState = {
    schema_version: 1,
    record_type: "MemoryItemState",
    ...base(item.item_id),
    session_id: cs.session_id,
    state: "OPEN",
    item,
  };
  f.app.store.commit([record, revise(cs, { items: [item] })]);
  script.script.main = () => textReply("ok");
  // A small valid candidate can propose one new constraint without copying the
  // entire old 20-entry authority through a <=16-string model response.
  script.script.summary = () =>
    summaryReply([
      {
        item_id: item.item_id,
        tier: "ACTIVE",
        summary: item.summary,
        goals: [],
        constraints: ["rule-0", "replacement"],
        decisions: [],
        open_questions: [],
        unfulfilled_commitments: [],
        task_refs: [],
        pending_owner: "MAIN",
      },
    ]);
  f.app.host.accept("Master explicitly replaces rule-0 with replacement.");
  await f.app.host.drain();
  await f.app.host.compact();
  const cycle = cycles(f.app).find(
    (c) => c.reason === "PROPOSAL_DISPOSITION_REQUIRED",
  )!;
  assert(cycle, "source-grounded proposal remains pending");
  const retained = memoryItems(f.app.store, memory(f.app)).find(
    (i) => i.item_id === item.item_id,
  )!;
  assert.deepEqual(
    retained.constraints,
    item.constraints,
    "all legacy constraints survive; an unapproved replacement is not authority",
  );
  assert(
    !cycles(f.app).some((c) => c.reason === "SUMMARY_REPAIR_REQUIRED"),
    "host-retained constraints must not fail the model-output field bound",
  );
  const listing = queryMemoryState(f.app.store, cs.session_id, {
    view: "proposals",
  }) as { results: { cycle_id: string; proposal_id: string }[] };
  const proposal = listing.results.find((r) => r.cycle_id === cycle.id)!;
  assert(proposal);
  return {
    item,
    cycle,
    proposal,
    principal: {
      kind: "local-owner" as const,
      owner_id: f.app.store.all<CoreIdentity>("CoreIdentity")[0].owner_id,
    },
  };
}
for (const count of [16, 20])
  test(`atomic owner replacement preserves the pre-operation ${count}-constraint cap`, async () => {
    const script = countStream();
    await withApp(`issue147-cap-${count}-`, script.stream, async (f) => {
      const ctx = await setup(f, script, count);
      const current = () =>
        memoryItems(f.app.store, memory(f.app)).find(
          (i) => i.item_id === ctx.item.item_id,
        )!;
      const before = current();
      if (count === 20) {
        await f.restart(script.stream);
        assert.deepEqual(current().constraints, before.constraints);
        assert.equal(
          cycles(f.app).find((c) => c.id === ctx.cycle.id)!.reason,
          "PROPOSAL_DISPOSITION_REQUIRED",
          "restart retains pending owner disposition without promoting the proposal",
        );
      }
      const command = {
        cycle_id: ctx.cycle.id,
        expected_cycle_revision: ctx.cycle.revision,
        expected_memory_revision: memory(f.app).revision,
        action: "adopt_into_authority" as const,
        proposal_id: ctx.proposal.proposal_id,
        target_id: before.item_id,
        target_revision: before.revision,
        authority_action: "replace_constraint" as const,
        value: "replacement",
        old_constraint: "rule-0",
        source_quote: "Master explicitly replaces rule-0 with replacement.",
        note: "Explicit atomic replacement",
      };
      if (count === 16) {
        const sequence = f.app.store.sequence;
        const denied = (change: Partial<typeof command>, pattern: RegExp) => {
          assert.throws(
            () =>
              maintenanceControl(
                f.app.store,
                f.app.host.model,
                f.app.host.sessionID,
                ctx.principal,
                id(),
                { ...command, ...change },
              ),
            pattern,
          );
          assert.equal(
            f.app.store.sequence,
            sequence,
            "invalid replacement cannot partially retract or journal a decision",
          );
          assert.deepEqual(current().constraints, before.constraints);
        };
        denied(
          { old_constraint: "unrelated" },
          /MEMORY_INVALID_RETRACTION/,
        );
        denied(
          { source_quote: "fabricated replacement permission" },
          /MAINTENANCE_ORIGINAL_SOURCE_REQUIRED/,
        );
        denied(
          { value: "fabricated-new-value" },
          /MEMORY_INVALID_SOURCE_QUOTE/,
        );
        denied({ target_id: id() }, /MAINTENANCE_TARGET_MISMATCH/);
        denied(
          { target_revision: (before.revision ?? 1) + 1 },
          /MEMORY_TARGET_CONFLICT/,
        );
        denied(
          { expected_cycle_revision: ctx.cycle.revision + 1 },
          /MAINTENANCE_REVISION_CONFLICT/,
        );
        assert.throws(
          () =>
            maintenanceControl(
              f.app.store,
              f.app.host.model,
              f.app.host.sessionID,
              { kind: "local-owner", owner_id: id() },
              id(),
              command,
            ),
          /MAINTENANCE_OWNER_REQUIRED/,
        );
        assert.throws(
          () =>
            maintenanceControl(
              f.app.store,
              f.app.host.model,
              f.app.host.sessionID,
              { kind: "main", loop_id: id() },
              id(),
              {
                ...command,
                authorization_event_ids: [id()],
                authorization_quote: `${command.proposal_id} adopt_into_authority`,
              },
            ),
          /MAINTENANCE_CURRENT_MASTER_REQUIRED/,
        );
        assert.equal(f.app.store.sequence, sequence);
      }
      const op = id();
      const result = maintenanceControl(
        f.app.store,
        f.app.host.model,
        f.app.host.sessionID,
        ctx.principal,
        op,
        command,
      );
      const after = current();
      assert.equal(after.constraints.length, count);
      assert.deepEqual(after.constraints, [
        ...before.constraints.slice(1),
        "replacement",
      ]);
      assert.deepEqual(
        maintenanceControl(
          f.app.store,
          f.app.host.model,
          f.app.host.sessionID,
          ctx.principal,
          op,
          command,
        ),
        result,
      );
      assert.equal(current().revision, after.revision);
      assert.throws(
        () =>
          maintenanceControl(
            f.app.store,
            f.app.host.model,
            f.app.host.sessionID,
            ctx.principal,
            op,
            { ...command, value: "conflicting-intent" },
          ),
        /MAINTENANCE_REQUEST_CONFLICT/,
      );
      if (count === 16) {
        // Simulate a caller losing the committed result, then repeating its exact
        // request after reopening the durable store: no half replacement or new effect.
        await f.restart(script.stream);
        const sequence = f.app.store.sequence;
        assert.deepEqual(
          maintenanceControl(
            f.app.store,
            f.app.host.model,
            f.app.host.sessionID,
            ctx.principal,
            op,
            command,
          ),
          result,
        );
        assert.equal(f.app.store.sequence, sequence);
        assert.deepEqual(current().constraints, after.constraints);
      }
      assert.equal(
        cycles(f.app).find((c) => c.id === ctx.cycle.id)!.state,
        "COMPLETE",
        "the named retraction and replacement jointly resolve this proposal",
      );
    });
  });
test("standalone 20-to-19 retraction does not authorize a later twentieth constraint", async () => {
  const script = countStream();
  await withApp("issue147-retract20-", script.stream, async (f) => {
    const ctx = await setup(f, script, 20);
    let item = memoryItems(f.app.store, memory(f.app)).find(
      (i) => i.item_id === ctx.item.item_id,
    )!;
    maintenanceControl(
      f.app.store,
      f.app.host.model,
      f.app.host.sessionID,
      ctx.principal,
      id(),
      {
        cycle_id: ctx.cycle.id,
        expected_cycle_revision: ctx.cycle.revision,
        expected_memory_revision: memory(f.app).revision,
        action: "adopt_into_authority",
        proposal_id: ctx.proposal.proposal_id,
        target_id: item.item_id,
        target_revision: item.revision,
        authority_action: "retract_constraint",
        old_constraint: "rule-0",
        source_quote: "Master explicitly replaces rule-0 with replacement.",
        note: "Explicit separate retraction",
      },
    );
    item = memoryItems(f.app.store, memory(f.app)).find(
      (i) => i.item_id === ctx.item.item_id,
    )!;
    assert.equal(item.constraints.length, 19);
    const sequence = f.app.store.sequence;
    assert.throws(
      () =>
        maintenanceControl(
          f.app.store,
          f.app.host.model,
          f.app.host.sessionID,
          ctx.principal,
          id(),
          {
            cycle_id: ctx.cycle.id,
            expected_cycle_revision: cycles(f.app).find(
              (c) => c.id === ctx.cycle.id,
            )!.revision,
            expected_memory_revision: memory(f.app).revision,
            action: "adopt_into_authority",
            proposal_id: ctx.proposal.proposal_id,
            target_id: item.item_id,
            target_revision: item.revision,
            authority_action: "adopt_constraint",
            value: "replacement",
            source_quote: "Master explicitly replaces rule-0 with replacement.",
            note: "Separate add must respect new cap",
          },
        ),
      /MEMORY_CONSTRAINT_CAPACITY/,
    );
    assert.equal(f.app.store.sequence, sequence);
    assert.deepEqual(
      memoryItems(f.app.store, memory(f.app)).find(
        (i) => i.item_id === ctx.item.item_id,
      )!.constraints,
      item.constraints,
    );
  });
});
