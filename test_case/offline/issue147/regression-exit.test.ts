// Approved issue147 exit semantics: proof-bound exits, ancestry, corruption and protocol groups.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fixtureModel } from "../../../src/pi_secretary/src/model.ts";
import { revise, hash } from "../../../src/pi_secretary/src/store.ts";
import {
  applyInputProjection,
  selectInputProjection,
  type CoverageSnapshot,
  type InputProjectionReceipt,
} from "../../../src/pi_secretary/src/input-projection.ts";
import { proofSources } from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import type {
  Consciousness,
  Input,
  MemoryExtractionJob,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  advanceRetryClock,
  countStream,
  cycles,
  extractionReply,
  memory,
  textReply,
  withApp,
} from "./helpers/regression-harness.ts";

test("a completed source exits while an earlier terminal hole stays resident", async () => {
  let failExtraction = true;
  const stream = countStream({
    main: () => textReply("noted"),
    extraction: () => (failExtraction ? [{ type: "text", text: "invalid" }] : extractionReply([])),
  });
  await withApp("issue147-exit-", stream.stream, async (f) => {
    f.app.host.accept("HOLE-EARLIER source");
    await f.app.host.drain();
    await f.app.host.compact();
    failExtraction = true;
    for (const offset of [600, 2400, 8000, 20000]) {
      await advanceRetryClock(f.app, offset);
      await f.app.host.extractPending();
    }
    const holeJob = f.app.store.all<MemoryExtractionJob>("MemoryExtractionJob").at(-1)!;
    assert.equal(holeJob.state, "FAILED");
    assert.equal(holeJob.next_attempt_at, null, "explicit null next_attempt_at is terminal");

    failExtraction = false;
    f.app.host.accept("COMPLETE-LATER source");
    await f.app.host.drain();
    await f.app.host.compact();
    const list = cycles(f.app);
    assert.equal(list.length, 2);
    assert.equal(list[0].state === "COMPLETE", false, "the earlier cycle has a required-stage hole");
    assert.equal(list[1].state, "COMPLETE", list[1].reason ?? "");

    const messages = f.app.host.previewContext();
    const cs = memory(f.app);
    const first = selectInputProjection({
      store: f.app.store,
      consciousness: cs,
      messages: messages.filter((m) => !String((m as { content?: unknown }).content).includes("COMPLETE-LATER source")),
      model: fixtureModel,
      protectedFromIndex: 0,
      searchReady: true,
    });
    assert(first.receiptRef, "a real projection publishes a receipt once cycles exist");
    f.app.store.commit([
      revise(memory(f.app), {
        input_projection_ref: first.receiptRef!,
      }),
    ]);
    const afterFirst = applyInputProjection(f.app.store, memory(f.app), messages);
    const texts = afterFirst
      .filter((m) => m.role === "user")
      .map((m) => String((m as { content?: unknown }).content));
    assert(texts.some((t) => t.includes("HOLE-EARLIER source")), "unprocessed hole remains an anchor");
    assert(!texts.some((t) => t.includes("COMPLETE-LATER source")), "completed source may exit");

    await f.restart(stream.stream);
    const afterRestart = applyInputProjection(f.app.store, memory(f.app), f.app.host.previewContext())
      .filter((m) => m.role === "user")
      .map((m) => String((m as { content?: unknown }).content));
    assert(afterRestart.some((t) => t.includes("HOLE-EARLIER source")), "hole is not resolved by restart");
    assert(!afterRestart.some((t) => t.includes("COMPLETE-LATER source")), "exited source is not resurrected");
  });
});

test("source corruption blocks proof reads instead of silently exiting", async () => {
  const stream = countStream({ main: () => textReply("ok") });
  await withApp("issue147-corrupt-", stream.stream, async (f) => {
    f.app.host.accept("corruption source");
    await f.app.host.drain();
    await f.app.host.compact();
    const cycle = cycles(f.app)[0];
    assert.equal(cycle.state, "COMPLETE", cycle.reason ?? "");
    const manifestPath = path.join(f.dir, cycle.source_manifest_ref.path);
    assert(fs.existsSync(manifestPath), "manifest object exists");
    fs.writeFileSync(manifestPath, '{"tampered":true}');
    assert.throws(
      () => proofSources(f.app.store, cycle.proof_ref!, cycle.session_id, f.app.store.sequence),
      /MAINTENANCE_|INTEGRITY|CORRUPT|hash|digest/i,
      "a corrupted immutable source cannot yield an exit proof",
    );
  });
});

test("v1 receipt ancestry carries exits into v2 and survives restart", async () => {
  const stream = countStream({ main: () => textReply("ok") });
  await withApp("issue147-v1-", stream.stream, async (f) => {
    f.app.host.accept("LEGACY-EXIT source");
    await f.app.host.drain();
    await f.app.host.compact();
    const cycle = cycles(f.app)[0];
    assert.equal(cycle.state, "COMPLETE", cycle.reason ?? "");
    const cs = memory(f.app);
    const user = f.app.host
      .previewContext()
      .find(
        (m) => m.role === "user" && String((m as { content?: unknown }).content).includes("LEGACY-EXIT source"),
      )!;
    const input = f.app.store.all<Input>("Input").find((i) => i.state === "HANDLED")!;

    // A v1 receipt fixture: ownership snapshot covers the handled input at the frozen boundary.
    const snapshot: CoverageSnapshot = {
      version: 1,
      session_id: cs.session_id,
      journal_sequence: f.app.store.sequence,
      journal_digest: f.app.store.digest,
    };
    const legacy: InputProjectionReceipt = {
      version: 1,
      session_id: cs.session_id,
      policy_id: hash("legacy-v1-fixture"),
      considered_journal_sequence: f.app.store.sequence,
      coverage_ref: f.app.store.put(snapshot),
      window_input_ids: [],
    };
    const legacyRef = f.app.store.put(legacy);
    f.app.store.commit([revise(memory(f.app), { input_projection_ref: legacyRef })]);
    const applied = applyInputProjection(f.app.store, memory(f.app), [user]);
    assert.equal(applied.length, 0, "v1 ownership evidence lets the completed source exit");
    assert.equal(input.state, "HANDLED");

    // v2 receipt links the verified v1 ancestor; the exit is inherited, not recomputed.
    const v2: InputProjectionReceipt = {
      version: 2,
      session_id: cs.session_id,
      policy_id: hash("v2-fixture"),
      considered_journal_sequence: f.app.store.sequence,
      coverage_ref: f.app.store.put({
        ...snapshot,
        version: 2,
        cycle_proof_refs: [cycle.proof_ref!],
      }),
      window_input_ids: [],
      previous_receipt_ref: legacyRef,
    };
    f.app.store.commit([revise(memory(f.app), { input_projection_ref: f.app.store.put(v2) })]);
    await f.restart(stream.stream);
    const afterRestart = applyInputProjection(f.app.store, memory(f.app), [user]);
    assert.equal(afterRestart.length, 0, "restart applies the same inherited exit");
  });
});

test("whole tool call/result group is kept by the projection entry used for crop", async () => {
  const stream = countStream({ main: () => textReply("ok") });
  await withApp("issue147-tools-", stream.stream, async (f) => {
    f.app.host.accept("tool group source");
    await f.app.host.drain();
    await f.app.host.compact();
    const cs = memory(f.app);
    const system = f.app.host.previewContext().filter((m) => m.role === "system");
    const assistant = {
      role: "assistant",
      content: [{ type: "toolCall", id: "call-1", name: "memory_state", arguments: {} }],
      api: "fixture",
      provider: "fixture",
      model: "fixture",
      usage: {
        input: 0,
        output: 0,
        cacheRead: 0,
        cacheWrite: 0,
        totalTokens: 0,
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
      },
      stopReason: "toolUse",
      timestamp: 0,
    };
    const result = {
      role: "toolResult",
      toolCallId: "call-1",
      toolName: "memory_state",
      content: [{ type: "text", text: "read" }],
      isError: false,
      timestamp: 0,
    };
    const selection = selectInputProjection({
      store: f.app.store,
      consciousness: cs,
      messages: [...system, assistant as never, result as never],
      model: fixtureModel,
      protectedFromIndex: 0,
      searchReady: false,
    });
    const view = selection.messages as unknown as {
      role: string;
      content?: { type?: string }[];
      toolCallId?: string;
    }[];
    const hasCall = view.some(
      (m) => m.role === "assistant" && m.content?.some((p) => p.type === "toolCall"),
    );
    const hasResult = view.some(
      (m) => m.role === "toolResult" && m.toolCallId === "call-1",
    );
    assert.equal(hasCall, true, "tool call remains");
    assert.equal(hasResult, true, "tool result remains with its call");
  });
});
