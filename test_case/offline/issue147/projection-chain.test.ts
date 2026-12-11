import test from "node:test";
import assert from "node:assert/strict";
import { hash, revise } from "../../../src/pi_secretary/src/store.ts";
import type {
  Input,
  ObjectRef,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  applyInputProjection,
  inputMessage,
  type InputProjectionReceipt,
} from "../../../src/pi_secretary/src/input-projection.ts";
import {
  countStream,
  cycles,
  memory,
  withApp,
} from "./helpers/regression-harness.ts";

test("320 published receipts rebuild exits once, then reuse ancestry across projections and new heads", async () => {
  const stream = countStream();
  await withApp("issue147-chain-", stream.stream, async (f) => {
    for (const text of ["early exited input", "resident input"]) {
      f.app.host.accept(text);
      await f.app.host.drain();
    }
    await f.app.host.compact();
    const cycle = cycles(f.app)[0];
    assert.equal(cycle.state, "COMPLETE");
    const inputs = f.app.store
      .all<Input>("Input")
      .filter((i) => i.producer === "MASTER");
    assert.equal(inputs.length, 2);
    const coverageRefs = new Set<string>();
    const receiptRefs = new Set<string>();
    let previous: ObjectRef | null = null;
    function append(n: number) {
      const store = f.app.store;
      const cs = memory(f.app);
      const coverage = store.put({
        version: 2,
        session_id: cs.session_id,
        journal_sequence: store.sequence,
        journal_digest: store.digest,
        cycle_proof_refs: [cycle.proof_ref!],
      });
      coverageRefs.add(coverage.sha256);
      const receipt: InputProjectionReceipt = {
        version: 2,
        session_id: cs.session_id,
        policy_id: hash(`chain-${n}`),
        considered_journal_sequence: store.sequence,
        coverage_ref: coverage,
        // Only the first ancestor exits input 0; later heads must inherit that exit.
        window_input_ids: n === 0 ? [inputs[1].id] : inputs.map((i) => i.id),
        previous_receipt_ref: previous,
      };
      previous = store.put(receipt);
      receiptRefs.add(previous.sha256);
      store.commit([revise(cs, { input_projection_ref: previous })]);
    }
    for (let n = 0; n < 320; n++) append(n);
    async function checkPhase(addHead: boolean) {
      const store = f.app.store;
      const read = store.read.bind(store);
      let coverageReads = 0,
        ancestryReads = 0;
      store.read = <T>(ref: ObjectRef): T => {
        if (coverageRefs.has(ref.sha256)) coverageReads++;
        if (receiptRefs.has(ref.sha256)) ancestryReads++;
        return read<T>(ref);
      };
      const project = () => {
        coverageReads = ancestryReads = 0;
        const result = applyInputProjection(
          store,
          memory(f.app),
          inputs.map((i) => inputMessage(store, i)),
        );
        assert.deepEqual(
          result,
          [inputMessage(store, inputs[1])],
          "old exit persists even when later windows include it",
        );
        return { coverageReads, ancestryReads };
      };
      try {
        const cold = project();
        assert.equal(
          cold.coverageReads,
          addHead ? 320 : 321,
          "one cold traversal after opening the Store",
        );
        for (let i = 0; i < 5; i++) {
          const warm = project();
          assert.equal(
            warm.coverageReads,
            0,
            "warm projections do not recompute old proof coverage",
          );
          assert.equal(
            warm.ancestryReads,
            1,
            "only the current receipt is read, not its 320 ancestors",
          );
        }
        if (addHead) {
          append(320);
          const incremental = project();
          assert.equal(
            incremental.coverageReads,
            1,
            "only new head coverage is materialized",
          );
          assert.equal(
            incremental.ancestryReads,
            2,
            "new head plus cached parent, independent of chain length",
          );
          assert.equal(project().coverageReads, 0);
        }
      } finally {
        store.read = read;
      }
    }
    await checkPhase(true);
    await f.restart(stream.stream);
    await checkPhase(false);
  });
});
