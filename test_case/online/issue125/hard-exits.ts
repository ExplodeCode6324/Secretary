// Rebuild the writer's immutable projection view on the sealed journal. No
// Store.open, mutable application records, external index or service fallback.
import assert from "node:assert/strict";
import type {
  CommandReceipt,
  Consciousness,
  Context,
  Session,
} from "../../../src/pi_secretary/src/contracts.ts";
import { Store } from "../../../src/pi_secretary/src/store.ts";
import { atPublication } from "../../../src/pi_secretary/src/crop-boundary.ts";
import { projectContext } from "../../../src/pi_secretary/src/context-projection.ts";
import {
  validTrimAudit,
  type ForcedGroup,
} from "../../../src/pi_secretary/src/crop-audit.ts";
import type { HardInput } from "../../../src/pi_secretary/src/crop-originals.ts";
import type { journal } from "./report.ts";

type Journal = ReturnType<typeof journal>;
export type HardLimit = {
  frame: number;
  session: string;
  inputs: HardInput[];
  forced_groups: ForcedGroup[];
};

function readView(j: Journal) {
  const first = new Map<string, number>(),
    tx = new Map<string, string>();
  const accepted = new Map<string, string[]>(),
    receipts = new Map<string, CommandReceipt>();
  for (const f of j.frames) {
    for (const m of f.mutations) {
      const key = m.object_type + ":" + m.object_id;
      if (!first.has(key)) first.set(key, f.sequence);
    }
    for (const e of f.log_records) {
      assert(!tx.has(e.event_id), "DUPLICATE_EVENT");
      tx.set(e.event_id, f.txn_id);
      if (e.event_type === "input.accepted") {
        const { id } = j.get(e.payload);
        accepted.set(id, [...(accepted.get(id) ?? []), e.event_id]);
      }
    }
    for (const r of f.receipts) {
      assert(
        !receipts.has(r.request_id) &&
          r.journal_seq === f.sequence &&
          r.status === "ACCEPTED",
        "UNBOUND_COMMAND_RECEIPT",
      );
      receipts.set(r.request_id, r);
    }
  }
  // Only the pure CAS decoder and historical frame readers need a receiver.
  // atPublication exposes a closed, read-only interface over this data.
  const view: Partial<Store> = {
    sequence: j.frames.length,
    projectionFrames: j.frames,
    bytes: j.bytes,
    read: Store.prototype.read,
    journalDigestAt: Store.prototype.journalDigestAt,
    recordsAt: Store.prototype.recordsAt,
    firstSequence: (type, id) => first.get(type + ":" + id) ?? 0,
    inputAcceptedEventIDs: (id) => accepted.get(id) ?? [],
    transactionForEvent(id) {
      const value = tx.get(id);
      assert(value, "MISSING_EVENT_TRANSACTION");
      return value;
    },
    receiptSequence: (key) => receipts.get(key)?.journal_seq ?? Infinity,
    receipt<T>(key: string, hash: string, legacy: string[] = []) {
      const r = receipts.get(key);
      if (r && r.request_hash !== hash && !legacy.includes(r.request_hash))
        throw Error("REQUEST_CONFLICT");
      return r?.object_id as T | undefined;
    },
  };
  return atPublication(view as Store, j.frames.length);
}

// Audit jobs independently of the outcome list, including legacy reads.
export function requireCropAudits(j: Journal) {
  const audits = j.events.filter(
    (e) =>
      e.event_type === "context.compacted" ||
      e.event_type === "context.hard_limit",
  );
  // Even zero-trim decisions have a frame. Do not let a missing indexed
  // event turn an incomplete hard-limit history into evidence of exit.
  assert.deepEqual(
    audits,
    j.frames.flatMap((f) =>
      f.log_records
        .filter(
          (e) =>
            e.event_type === "context.compacted" ||
            e.event_type === "context.hard_limit",
        )
        .map((e) => ({ ...e, frame: f.sequence })),
    ),
    "MISSING_CROP_AUDIT",
  );
  for (const job of j
    .changes("CompactionJob")
    .filter((c) => c.mode === "CONTEXT_COMPACTION")) {
    const audit = j.frames[job.frame - 1].log_records.filter(
      (e) =>
        e.event_type === "context.compacted" ||
        e.event_type === "context.hard_limit",
    );
    assert(
      audit.length === 1 && j.get(audit[0].payload).job_id === job.id,
      "MISSING_CROP_AUDIT",
    );
  }
}

export function hardEvidence(j: Journal) {
  requireCropAudits(j);
  const events = j.events.filter((e) => e.event_type === "context.hard_limit");
  const sessions = new Set(events.map((e) => e.scope.session_id));
  for (const cs of j.history)
    if (cs.record_type === "Consciousness" && cs.context_compaction)
      sessions.add(cs.session_id);
  if (!sessions.size) return [];
  const view = readView(j);
  for (const sessionID of sessions) {
    assert(sessionID, "MISSING_CROP_SESSION");
    const session = view.get<Session>("Session", sessionID);
    assert(session.last_context_id);
    const checkpoint = view.get<Context>("Context", session.last_context_id);
    // The projection reader walks every committed publication at its original
    // watermark, including intent, exact identities, job, mapping and ancestry.
    projectContext({
      store: view,
      sessionID,
      consciousness: view.get<Consciousness>(
        "Consciousness",
        session.consciousness_id,
      ),
      messages: view.read(checkpoint.raw_context),
    });
  }
  return events.map((e) => {
    const supplied = j.frames[e.frame - 1].log_records.find(
      (x) => x.event_id === e.event_id,
    );
    assert(
      supplied && supplied.event_type === "context.hard_limit",
      "MISSING_CROP_AUDIT",
    );
    assert.deepEqual(supplied.payload, e.payload);
    const h = j.get(e.payload);
    assert(validTrimAudit(h), "INVALID_TRIM_AUDIT");
    const inputs: HardInput[] = h.hard_inputs;
    const forced_groups: ForcedGroup[] = h.forced_groups;
    for (const b of [h.before, h.after]) {
      assert.equal(b.role, "main");
      assert.equal(b.occupancy, b.estimated_tokens / b.usable_input_tokens);
      assert(
        Number.isSafeInteger(b.estimated_tokens) &&
          b.estimated_tokens > 0 &&
          Number.isSafeInteger(b.usable_input_tokens) &&
          b.usable_input_tokens > 0,
      );
    }
    assert.equal(h.target_reached, h.after.occupancy <= 0.3);
    assert.equal(h.session_id, e.scope.session_id);
    assert.equal(h.considered_journal_sequence, e.frame - 1);
    return {
      frame: e.frame,
      session: h.session_id,
      event: e.event_id,
      job: h.job_id,
      intent: h.intent_event_id,
      considered: h.considered_journal_sequence,
      indexed: h.indexed_sequence,
      basis: h.basis,
      over_30_tokens: h.over_30_tokens,
      over_35_tokens: h.over_35_tokens,
      trimmed_tokens: h.trimmed_tokens,
      forced_groups,
      before: h.before,
      after: h.after,
      cap_tokens: h.cap_tokens,
      target_reached: h.target_reached,
      hard_limit_reached: h.hard_limit_reached,
      result: h.result,
      reasons: h.reasons,
      inputs,
      replies: h.reply_event_ids,
      continuations: h.continuation_event_ids,
    };
  });
}

// Compare at the right Main payload, not just at the ordinary crop. An
// intervening partial hard removal also vetoes later claims for that source.
export function hardRemoved(
  hard: HardLimit[],
  session: string,
  id: string,
  through: number,
) {
  return hard.some(
    (h) =>
      h.session === session &&
      h.frame <= through &&
      (!Array.isArray(h.inputs) ||
        h.inputs.some((i) => i.input_id === id) ||
        !Array.isArray(h.forced_groups) ||
        h.forced_groups.some(
          (g) =>
            g?.unattributed !== false ||
            !Array.isArray(g.input_ids) ||
            g.input_ids.includes(id),
        )),
  );
}
