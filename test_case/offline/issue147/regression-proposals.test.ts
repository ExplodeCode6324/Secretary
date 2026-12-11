// Approved issue147 proposal/disposition semantics through Main and authenticated owner.
import test from "node:test";
import assert from "node:assert/strict";
import { maintenanceControl } from "../../../src/pi_secretary/src/maintenance-control.ts";
import { queryMemoryState } from "../../../src/pi_secretary/src/memory-state.ts";
import type {
  CoreIdentity,
  MaintenanceCycle,
  Operation,
  WorkItem,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  countStream,
  cycles,
  memory,
  summaryReply,
  textReply,
  withApp,
  type Fixture,
} from "./helpers/regression-harness.ts";
import { id } from "../../../src/pi_secretary/src/store.ts";

type Ctx = {
  fixture: Fixture;
  cycle: MaintenanceCycle;
  proposalID: string;
  item: WorkItem;
};

const itemFor = (itemID: string | undefined, constraints: string[]) => ({
  ...(itemID ? { item_id: itemID } : {}),
  tier: "ACTIVE" as const,
  summary: "Constraint topic",
  goals: [],
  constraints,
  decisions: [],
  open_questions: [],
  unfulfilled_commitments: [],
  task_refs: [],
  pending_owner: "MAIN" as const,
});

/** Two ordinary cycles: first seeds authority, second leaves an unresolved proposal. */
async function propose(
  f: Fixture,
  script: ReturnType<typeof countStream>,
  seed: string[],
  next: string[],
  secondSource: string,
): Promise<Ctx> {
  script.script.main = () => textReply("ok");
  script.script.summary = () => summaryReply([itemFor(undefined, seed)]);
  f.app.host.accept("seed source for " + seed.join(","));
  await f.app.host.drain();
  await f.app.host.compact();
  const itemID = memory(f.app).items[0].item_id;
  script.script.summary = () => summaryReply([itemFor(itemID, next)]);
  f.app.host.accept(secondSource);
  await f.app.host.drain();
  await f.app.host.compact();
  const cycle = cycles(f.app).find(
    (c) => c.reason === "PROPOSAL_DISPOSITION_REQUIRED",
  )!;
  assert(cycle, "proposal blocks cycle completion");
  const listed = queryMemoryState(f.app.store, f.app.host.sessionID, {
    view: "proposals",
  }) as { results: { proposal_id: string; cycle_id: string }[] };
  const row = listed.results.find((r) => r.cycle_id === cycle.id)!;
  assert(row, "memory_state exposes the proposal");
  const item = memory(f.app).items.find((i) => i.item_id === itemID)!;
  return { fixture: f, cycle, proposalID: row.proposal_id, item };
}

const principal = (f: Fixture) => ({
  kind: "local-owner" as const,
  owner_id: f.app.store.all<CoreIdentity>("CoreIdentity")[0].owner_id,
});

test("owner adopts a sourced constraint while Main capacity is blocked, exactly once", async () => {
  const f0 = await withApp(
    "issue147-proposal-owner-",
    countStream().stream,
    async (f) => {
      const script = countStream();
      await f.restart(script.stream);
      const ctx = await propose(
        f,
        script,
        ["budget <= 300"],
        ["budget <= 300", "budget <= 450"],
        "explicit budget <= 300 replaced by budget <= 450",
      );
      process.env.SECRETARY_MAIN_CONTEXT_WINDOW = "12000";
      try {
        f.app.host.accept("MAIN-BLOCKED-SOURCE " + "z".repeat(40000));
        await f.app.host.drain();
        assert.equal(f.app.host.session.state, "CAPACITY_BLOCKED");
        const command = {
          cycle_id: ctx.cycle.id,
          expected_cycle_revision: ctx.cycle.revision,
          expected_memory_revision: memory(f.app).revision,
          action: "adopt_into_authority" as const,
          proposal_id: ctx.proposalID,
          target_id: ctx.item.item_id,
          target_revision: ctx.item.revision,
          authority_action: "replace_constraint" as const,
          value: "budget <= 450",
          old_constraint: "budget <= 300",
          source_quote: "explicit budget <= 300 replaced by budget <= 450",
          note: "Master explicitly replaced the constraint",
        };
        const result = maintenanceControl(
          f.app.store,
          f.app.host.model,
          f.app.host.sessionID,
          principal(f),
          "owner-adopt-1",
          command,
        ) as { operation_id: string; target_revision: number };
        const item = memory(f.app).items.find(
          (i) => i.item_id === ctx.item.item_id,
        )!;
        assert.deepEqual(item.constraints, ["budget <= 450"]);
        assert.equal(
          item.constraints.length,
          1,
          "replace is atomic, not additive",
        );
        assert.equal(result.target_revision, item.revision);
        // Identical replay returns the same receipt; a different intent is rejected.
        const again = maintenanceControl(
          f.app.store,
          f.app.host.model,
          f.app.host.sessionID,
          principal(f),
          "owner-adopt-1",
          command,
        ) as { operation_id: string };
        assert.equal(again.operation_id, result.operation_id);
        assert.throws(
          () =>
            maintenanceControl(
              f.app.store,
              f.app.host.model,
              f.app.host.sessionID,
              principal(f),
              "owner-adopt-1",
              { ...command, value: "budget <= 999" },
            ),
          /MAINTENANCE_REQUEST_CONFLICT/,
        );
        assert.equal(
          f.app.store
            .all<Operation>("Operation")
            .filter((o) => o.action.action === "memory.maintenance.control")
            .length,
          1,
        );
      } finally {
        delete process.env.SECRETARY_MAIN_CONTEXT_WINDOW;
      }
    },
  );
  assert.equal(f0, undefined);
});

test("Main tool requires a claimed Master choice and defers only on the named proposal", async () => {
  await withApp("issue147-proposal-main-", countStream().stream, async (f) => {
    const script = countStream();
    await f.restart(script.stream);
    const ctx = await propose(
      f,
      script,
      ["budget <= 300"],
      ["budget <= 300", "budget <= 450"],
      "later text says budget <= 450 but not as an instruction",
    );
    // Scripted Main tool call on the next turn.
    let armed = false;
    const reply = { name: "memory_candidate_resolve" };
    const stream = countStream({
      main: () => (armed ? textReply("deferred") : textReply("noted")),
    });
    await f.restart(stream.stream);
    const request = `${ctx.proposalID} defer this candidate; quote: ${ctx.proposalID} defer`;
    const input = f.app.host.accept(request);
    const eventIDs = [
      ...f.app.store.inputAcceptedEventIDs((input as { id: string }).id),
    ];
    armed = true;
    stream.script.main = (_call, n) => {
      if (n > 1) return textReply("deferred");
      return [
        {
          type: "toolCall",
          id: id(),
          name: reply.name,
          arguments: {
            cycle_id: ctx.cycle.id,
            expected_cycle_revision: ctx.cycle.revision,
            expected_memory_revision: memory(f.app).revision,
            proposal_id: ctx.proposalID,
            action: "defer",
            source_quote: "budget <= 450",
            note: "keep pending",
            authorization_event_ids: eventIDs,
            authorization_quote: `${ctx.proposalID} defer`,
          },
        },
      ];
    };
    await f.app.host.drain();
    const listed = queryMemoryState(f.app.store, f.app.host.sessionID, {
      view: "proposals",
    }) as { results: { proposal_id: string; disposition?: string }[] };
    const row = listed.results.find((r) => r.proposal_id === ctx.proposalID);
    assert(row, "deferral keeps the proposal visible");
    assert.equal(row!.disposition, "defer");
    assert.notEqual(
      cycles(f.app).find((c) => c.id === ctx.cycle.id)!.state,
      "COMPLETE",
      "defer never grants completion",
    );
    // Absent consent: the owner path itself is guarded, and Main needs a quote.
    assert.throws(
      () =>
        maintenanceControl(
          f.app.store,
          f.app.host.model,
          f.app.host.sessionID,
          { kind: "main", loop_id: id() },
          "main-no-consent",
          {
            cycle_id: ctx.cycle.id,
            expected_cycle_revision: f.app.store.get<MaintenanceCycle>(
              "MaintenanceCycle",
              ctx.cycle.id,
            ).revision,
            expected_memory_revision: memory(f.app).revision,
            proposal_id: ctx.proposalID,
            action: "reject",
            source_quote: "budget <= 450",
            note: "no evidence",
          },
        ),
      /MAINTENANCE_CURRENT_MASTER_REQUIRED/,
    );
  });
});

test("wrong revision, wrong source and re-disposal are denied", async () => {
  await withApp("issue147-proposal-deny-", countStream().stream, async (f) => {
    const script = countStream();
    await f.restart(script.stream);
    const ctx = await propose(
      f,
      script,
      ["budget <= 300"],
      ["budget <= 300", "budget <= 450"],
      "the source mentions budget <= 450 only descriptively",
    );
    const base = {
      cycle_id: ctx.cycle.id,
      expected_cycle_revision: ctx.cycle.revision,
      expected_memory_revision: memory(f.app).revision,
      proposal_id: ctx.proposalID,
      action: "defer" as const,
      source_quote: "budget <= 450",
      note: "hold",
    };
    assert.throws(
      () =>
        maintenanceControl(
          f.app.store,
          f.app.host.model,
          f.app.host.sessionID,
          principal(f),
          "deny-1",
          {
            ...base,
            expected_cycle_revision: ctx.cycle.revision + 5,
          },
        ),
      /MAINTENANCE_REVISION_CONFLICT/,
    );
    assert.throws(
      () =>
        maintenanceControl(
          f.app.store,
          f.app.host.model,
          f.app.host.sessionID,
          principal(f),
          "deny-2",
          {
            ...base,
            source_quote: "text that is not in the frozen source",
          },
        ),
      /MAINTENANCE_ORIGINAL_SOURCE_REQUIRED/,
    );
    assert.throws(
      () =>
        maintenanceControl(
          f.app.store,
          f.app.host.model,
          f.app.host.sessionID,
          principal(f),
          "deny-3",
          {
            ...base,
            cycle_id: id(),
          },
        ),
      /MAINTENANCE_REVISION_CONFLICT|MAINTENANCE_PROPOSAL_NOT_FOUND|NOT_FOUND/i,
    );
    maintenanceControl(
      f.app.store,
      f.app.host.model,
      f.app.host.sessionID,
      principal(f),
      "deny-4",
      {
        ...base,
        action: "reject",
        note: "explicit Master refusal of this candidate",
      },
    );
    const refreshed = f.app.store.get<MaintenanceCycle>(
      "MaintenanceCycle",
      ctx.cycle.id,
    );
    assert.throws(
      () =>
        maintenanceControl(
          f.app.store,
          f.app.host.model,
          f.app.host.sessionID,
          principal(f),
          "deny-5",
          {
            ...base,
            expected_cycle_revision: refreshed.revision,
            expected_memory_revision: memory(f.app).revision,
            action: "link_current",
            target_id: ctx.item.item_id,
            target_revision: ctx.item.revision,
          },
        ),
      /MAINTENANCE_REVISION_CONFLICT|MAINTENANCE_PROPOSAL_NOT_FOUND|MAINTENANCE_PROPOSAL_ALREADY_DISPOSED|MAINTENANCE_LINK_MISMATCH/,
    );
    const settled = cycles(f.app).find((c) => c.id === ctx.cycle.id)!;
    assert.equal(
      settled.state,
      "COMPLETE",
      settled.reason ?? "cycle must complete after disposition",
    );
  });
});
