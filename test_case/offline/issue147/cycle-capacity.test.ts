import test from "node:test";
import assert from "node:assert/strict";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import { maintenanceControl } from "../../../src/pi_secretary/src/maintenance-control.ts";
import {
  MEMORY_LIMITS,
  memoryItems,
  queryMemoryState,
} from "../../../src/pi_secretary/src/memory-state.ts";
import type {
  CoreIdentity,
  WorkItem,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  withApp,
  countStream,
  cycles,
  memory,
  summaryReply,
  textReply,
} from "./helpers/regression-harness.ts";

test("terminal authority still consumes aggregate admission capacity; failed owner adoption is atomic and remains pending", async () => {
  const source =
    "New still-wanted obligation beyond the full authority ledger.";
  const script = countStream({
    main: () => textReply("noted"),
    summary: () =>
      summaryReply([
        {
          tier: "ACTIVE",
          summary: source,
          constraints: [],
          goals: [],
          decisions: [],
          open_questions: [],
          unfulfilled_commitments: [],
          task_refs: [],
          pending_owner: "MAIN",
        },
      ]),
  });
  await withApp("issue147-authority-capacity-", script.stream, async (f) => {
    const full: WorkItem[] = Array.from(
      { length: MEMORY_LIMITS.targets },
      (_, n) => ({
        item_id: id(),
        revision: 1,
        state: n % 2 ? "CANCELLED" : "COMPLETED",
        tier: "QUIET",
        summary: `old closed ${n}`,
        constraints: [],
        goals: [],
        decisions: [],
        open_questions: [],
        unfulfilled_commitments: [],
        task_refs: [],
        source_refs: [f.app.store.put(`original closed source ${n}`)],
        last_activity_at: null,
        pending_owner: null,
      }),
    );
    f.app.store.commit([
      revise(memory(f.app), {
        items: [],
        legacy_items_ref: f.app.store.put(full),
      }),
    ]);
    f.app.host.accept(source);
    await f.app.host.drain();
    await f.app.host.compact();
    const cycle = cycles(f.app).find((c) => c.state !== "COMPLETE")!;
    assert(cycle, "unadmitted source remains pending");
    const listing = queryMemoryState(f.app.store, f.app.host.sessionID, {
      view: "proposals",
    }) as {
      results: { cycle_id: string; proposal_id: string; kind: string }[];
    };
    const proposal = listing.results.find(
      (p) => p.cycle_id === cycle.id && p.kind === "item",
    )!;
    assert(
      proposal,
      JSON.stringify({
        cycle,
        listing,
        jobs: f.app.store
          .all("CompactionJob")
          .map((j: any) => ({
            state: j.state,
            error: j.error,
            validation_errors: j.validation_errors,
          })),
      }),
    );
    const command = {
      cycle_id: cycle.id,
      expected_cycle_revision: cycle.revision,
      expected_memory_revision: memory(f.app).revision,
      action: "adopt_into_authority" as const,
      authority_action: "create_item" as const,
      proposal_id: proposal.proposal_id,
      target_revision: 0,
      source_quote: source,
      note: "Master explicitly attempts adoption, without withdrawing the source",
    };
    const principal = {
      kind: "local-owner" as const,
      owner_id: f.app.store.all<CoreIdentity>("CoreIdentity")[0].owner_id,
    };
    const before = f.app.store.sequence,
      digest = f.app.store.digest;
    for (let repeat = 0; repeat < 2; repeat++) {
      assert.throws(
        () =>
          maintenanceControl(
            f.app.store,
            f.app.host.model,
            f.app.host.sessionID,
            principal,
            "capacity-blocked-owner",
            command,
          ),
        /MEMORY_CAPACITY/,
      );
      assert.equal(
        f.app.store.sequence,
        before,
        "failed admission commits no decision or authority frame",
      );
      assert.equal(f.app.store.digest, digest);
    }
    assert.deepEqual(
      memoryItems(f.app.store, memory(f.app)),
      full,
      "terminal records are neither evicted nor reopened",
    );
    assert.equal(cycles(f.app).find((c) => c.id === cycle.id)!.proof_ref, null);
    await f.restart(script.stream);
    assert.equal(
      memoryItems(f.app.store, memory(f.app)).length,
      MEMORY_LIMITS.targets,
    );
    assert.equal(
      cycles(f.app).find((c) => c.id === cycle.id)!.proof_ref,
      null,
      "restart does not grant capacity credit or proof",
    );
  });
});
