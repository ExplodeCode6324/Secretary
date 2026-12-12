/** Structural checks shared by commit and journal replay. Semantic authority is
 * checked separately, against the live source boundary, before publication. */
import type {
  AlignmentSchedule,
  AlignmentJob,
  AlignmentSweep,
  AlignmentPublication,
  JournalTransaction,
  Context,
  ModelCall,
  ObjectRef,
} from "./contracts.ts";
import { hash, shapeDefinition, type Store, type Stored } from "./store.ts";
import {
  AlignmentStale,
  type AlignmentForwardProof,
} from "./memory-alignment-contract.ts";
import { stableID } from "./execution-utils.ts";

export const alignmentScheduleID = (sessionID: string) =>
  stableID("alignment-schedule-v1:" + sessionID);

const sameRef = (a: ObjectRef | null, b: ObjectRef | null) =>
  a?.sha256 === b?.sha256 &&
  a?.media_type === b?.media_type &&
  a?.bytes === b?.bytes &&
  a?.path === b?.path;

export function alignmentCall(store: Store, job: AlignmentJob) {
  if (!job.call_id) {
    if (job.request_ref || job.result_ref)
      throw Error("ALIGNMENT_CALL_MISSING");
    return;
  }
  const call = store.get<ModelCall>("ModelCall", job.call_id);
  const context = store.get<Context>("Context", call.context_id);
  if (
    context.loop_id !== job.id ||
    context.call_id !== call.id ||
    context.purpose !== "ALIGNMENT" ||
    context.request_budget?.role !== "alignment" ||
    context.session_id !== job.session_id ||
    call.scope.session_id !== job.session_id ||
    call.scope.execution_id ||
    call.scope.task_id ||
    !sameRef(job.request_ref, call.request) ||
    (job.result_ref &&
      (call.state !== "RESPONSE_SAVED" ||
        !sameRef(job.result_ref, call.response)))
  )
    throw Error("ALIGNMENT_CALL_MISMATCH");
  return call;
}

export function alignmentPublication(store: Store, job: AlignmentJob) {
  if (!job.publication_ref) throw Error("ALIGNMENT_PUBLICATION_MISSING");
  const proof = store.read<AlignmentPublication>(job.publication_ref);
  shapeDefinition("AlignmentPublication", proof);
  if (
    proof.job_id !== job.id ||
    proof.session_id !== job.session_id ||
    proof.sweep_id !== job.sweep_id ||
    proof.policy_id !== job.policy_id ||
    proof.domain !== job.domain ||
    proof.genesis !== job.genesis ||
    proof.state !== job.state ||
    !sameRef(proof.result_ref, job.result_ref) ||
    !sameRef(proof.selection_ref, job.selection_ref) ||
    !sameRef(proof.read_ref, job.read_ref) ||
    !sameRef(proof.candidate_ref, job.candidate_ref) ||
    !sameRef(proof.dependencies_ref, job.dependencies_ref)
  )
    throw Error("ALIGNMENT_PUBLICATION_MISMATCH");
  return proof;
}

export function validateAlignmentFrame(
  store: Store,
  txn: JournalTransaction,
  rows: Stored[],
) {
  function get<T extends Stored>(type: T["record_type"], key: string) {
    return (rows.find((r) => r.record_type === type && r.id === key) ??
      store.find(type, key)) as T | undefined;
  }
  for (const row of rows) {
    if (
      row.record_type === "MemoryDeltaReceipt" &&
      row.origin === "ALIGNMENT"
    ) {
      // Validate the *actual* journal predecessor at commit and replay. A
      // caller cannot attach a proof built before an intervening source frame.
      const finding = rows.find(
        (r) =>
          r.record_type === "AlignmentFinding" &&
          r.id === row.alignment_finding_id,
      );
      const memory = rows.find(
        (r) =>
          r.record_type === "Consciousness" && r.session_id === row.session_id,
      );
      if (
        row.actor !== "HOST" ||
        row.revision !== 1 ||
        finding?.record_type !== "AlignmentFinding" ||
        finding.session_id !== row.session_id ||
        finding.state !== "ADOPTED" ||
        finding.mutation_receipt_id !== row.id ||
        finding.target_kind !== row.target_kind ||
        finding.target_id !== row.target_id ||
        finding.target_revision !== row.actual_revision ||
        !finding.forward_ref ||
        !rows.some(
          (r) =>
            r.record_type === "AlignmentJob" &&
            r.id === finding.job_id &&
            r.state === "COMMITTED" &&
            r.lane === "forward-check",
        ) ||
        memory?.record_type !== "Consciousness" ||
        !(row.target_kind === "item"
          ? rows.some(
              (r) =>
                r.record_type === "MemoryItemState" &&
                r.session_id === row.session_id &&
                r.id === row.target_id &&
                r.item.last_receipt_id === row.id,
            )
          : memory.commitments?.some(
              (c) => c.id === row.target_id && c.last_receipt_id === row.id,
            )) ||
        !txn.log_records.some(
          (e) =>
            e.actor === "HOST" &&
            e.scope.session_id === row.session_id &&
            e.event_type === "memory.delta.committed" &&
            store.read<{ receipt_id: string }>(e.payload).receipt_id === row.id,
        )
      )
        throw Error("ALIGNMENT_DELTA_NOT_ATOMIC");
      const proof = store.read<AlignmentForwardProof>(finding.forward_ref);
      if (
        proof.version !== 1 ||
        proof.disposition !== "CONFIRMED" ||
        proof.finding_key !== finding.finding_key ||
        proof.dependencies_hash !== finding.dependencies_ref.sha256 ||
        proof.from_sequence !== finding.source_sequence ||
        proof.upper_event_sequence !== store.eventSequence ||
        proof.journal_sequence !== txn.sequence - 1 ||
        proof.journal_digest !== txn.previous_digest
      )
        throw new AlignmentStale("ALIGNMENT_FORWARD_BOUNDARY");
    }
    if (
      row.record_type !== "AlignmentJob" &&
      row.record_type !== "AlignmentSchedule" &&
      row.record_type !== "AlignmentFinding" &&
      row.record_type !== "AlignmentSweep"
    )
      continue;
    const schedule = get<AlignmentSchedule>(
      "AlignmentSchedule",
      alignmentScheduleID(row.session_id),
    );
    if (
      !schedule ||
      schedule.session_id !== row.session_id ||
      schedule.domain !== row.domain ||
      row.domain !== store.journalDigestAt(1) ||
      !store.find("Session", row.session_id)
    )
      throw Error("ALIGNMENT_DOMAIN_MISMATCH");
    const previous = store.find<typeof row>(row.record_type, row.id);
    if (
      previous &&
      (row.domain !== previous.domain ||
        row.session_id !== previous.session_id ||
        (row.record_type !== "AlignmentSchedule" &&
          row.genesis !== previous.genesis))
    )
      throw Error("ALIGNMENT_IDENTITY_IMMUTABLE");
    if (row.record_type === "AlignmentSchedule") {
      if (
        row.id !== schedule.id ||
        (row.state === "active"
          ? !row.period_seconds ||
            !row.anchor_at ||
            !row.next_due_ms ||
            (row.next_due_at &&
              BigInt(Date.parse(row.next_due_at)) !== BigInt(row.next_due_ms))
          : row.period_seconds ||
            row.anchor_at ||
            row.next_due_ms ||
            row.next_due_at)
      )
        throw Error("ALIGNMENT_SCHEDULE_INVALID");
      if (
        row.config_hash !==
          hash(JSON.stringify([row.policy_id, row.period_seconds])) ||
        (row.next_due_ms &&
          row.period_seconds &&
          row.anchor_at &&
          ((BigInt(row.next_due_ms) - BigInt(Date.parse(row.anchor_at))) %
            (1000n * BigInt(row.period_seconds)) !==
            0n ||
            BigInt(row.next_due_ms) <= BigInt(Date.parse(row.anchor_at)))) ||
        (row.pending &&
          Date.parse(row.pending.first_due_at) >
            Date.parse(row.pending.last_due_at))
      )
        throw Error("ALIGNMENT_SCHEDULE_BOUNDARY");
      if (
        previous?.record_type === "AlignmentSchedule" &&
        (previous.config_version === row.config_version
          ? previous.config_hash !== row.config_hash ||
            previous.anchor_at !== row.anchor_at ||
            previous.effective_at !== row.effective_at ||
            BigInt(previous.next_due_ms ?? 0) > BigInt(row.next_due_ms ?? 0)
          : row.config_version !== previous.config_version + 1)
      )
        throw Error("ALIGNMENT_SCHEDULE_REGRESSION");
      const owner =
        row.owner_job_id && get<AlignmentJob>("AlignmentJob", row.owner_job_id);
      if (
        row.owner_job_id &&
        (!owner ||
          owner.session_id !== row.session_id ||
          owner.publication_ref ||
          owner.state === "STALE" ||
          owner.due.id === row.pending?.id)
      )
        throw Error("ALIGNMENT_OWNER_INVALID");
      if (
        previous?.record_type === "AlignmentSchedule" &&
        previous.pending &&
        (row.pending
          ? row.pending.id !== previous.pending.id ||
            row.pending.first_due_at !== previous.pending.first_due_at ||
            row.pending.coalesced < previous.pending.coalesced
          : !owner ||
            JSON.stringify(owner.due) !== JSON.stringify(previous.pending))
      )
        throw Error("ALIGNMENT_DUE_ABANDONED");
      if (
        previous?.record_type === "AlignmentSchedule" &&
        previous.owner_job_id &&
        previous.owner_job_id !== row.owner_job_id &&
        !rows.some(
          (r) =>
            r.record_type === "AlignmentJob" &&
            r.id === previous.owner_job_id &&
            (r.publication_ref ||
              (r.replaced_by === row.owner_job_id &&
                (r.state === "STALE" || r.state === "FAILED"))),
        )
      )
        throw Error("ALIGNMENT_OWNER_ABANDONED");
      continue;
    }
    if (row.record_type === "AlignmentSweep") {
      if (
        row.journal_digest !== store.journalDigestAt(row.journal_sequence) ||
        row.upper_event_sequence > store.eventSequence ||
        (previous?.record_type === "AlignmentSweep" &&
          (previous.state === "COMPLETE" ||
            previous.generation !== row.generation ||
            previous.journal_sequence !== row.journal_sequence ||
            previous.upper_event_sequence !== row.upper_event_sequence ||
            previous.config_version !== row.config_version ||
            previous.policy_id !== row.policy_id ||
            JSON.stringify(previous.active_scope_ids) !==
              JSON.stringify(row.active_scope_ids) ||
            JSON.stringify(previous.active_task_ids) !==
              JSON.stringify(row.active_task_ids)))
      )
        throw Error("ALIGNMENT_SWEEP_BOUNDARY");
      if (
        get<AlignmentJob>("AlignmentJob", row.last_job_id)?.session_id !==
        row.session_id
      )
        throw Error("ALIGNMENT_SWEEP_OWNER");
      continue;
    }
    if (row.record_type === "AlignmentFinding") {
      if (
        get<AlignmentJob>("AlignmentJob", row.job_id)?.session_id !==
          row.session_id ||
        get<AlignmentSweep>("AlignmentSweep", row.sweep_id)?.session_id !==
          row.session_id ||
        row.source_refs.some(
          (ref) => ref.domain !== row.domain || ref.genesis !== row.genesis,
        ) ||
        (previous?.record_type === "AlignmentFinding" &&
          previous.finding_key !== row.finding_key)
      )
        throw Error("ALIGNMENT_FINDING_IDENTITY");
      continue;
    }
    if (
      row.owner_epoch !== txn.owner_epoch ||
      (previous?.record_type === "AlignmentJob" &&
        (previous.publication_ref ||
          previous.replaced_by ||
          JSON.stringify(previous.due) !== JSON.stringify(row.due) ||
          previous.policy_id !== row.policy_id ||
          previous.config_version !== row.config_version ||
          (previous.first_error && previous.first_error !== row.first_error) ||
          (previous.result_ref &&
            !sameRef(previous.result_ref, row.result_ref))))
    )
      throw Error("ALIGNMENT_JOB_IMMUTABLE");
    alignmentCall(store, row);
    if (row.state === "COMMITTED" || row.state === "NO_CHANGE") {
      const proof = alignmentPublication(store, row);
      const ids = (type: "AlignmentFinding" | "MemoryDeltaReceipt") =>
        rows.filter((r) => r.record_type === type).map((r) => r.id);
      if (
        !previous ||
        store.get<AlignmentSchedule>("AlignmentSchedule", schedule.id)
          .owner_job_id !== row.id ||
        proof.journal_sequence !== txn.sequence ||
        schedule.last_job_id !== row.id ||
        (row.sweep_id &&
          get<AlignmentSweep>("AlignmentSweep", row.sweep_id)?.session_id !==
            row.session_id) ||
        schedule.owner_job_id ||
        schedule.sweep_id !== row.sweep_id ||
        (row.call_id && !row.result_ref) ||
        JSON.stringify(proof.finding_ids) !==
          JSON.stringify(ids("AlignmentFinding")) ||
        JSON.stringify(proof.receipts) !==
          JSON.stringify(ids("MemoryDeltaReceipt")) ||
        (row.state === "NO_CHANGE" &&
          rows.some((r) =>
            ["Consciousness", "MemoryItemState", "MemoryDeltaReceipt"].includes(
              r.record_type,
            ),
          ))
      )
        throw Error("ALIGNMENT_PUBLICATION_NOT_ATOMIC");
    } else if (
      row.publication_ref ||
      (row.state === "STALE" || (row.state === "FAILED" && row.replaced_by)
        ? !row.replaced_by ||
          row.replaced_by !== schedule.owner_job_id ||
          get<AlignmentJob>("AlignmentJob", row.replaced_by)?.replaces_id !==
            row.id
        : schedule.owner_job_id !== row.id)
    )
      throw Error("ALIGNMENT_JOB_OWNER");
  }
}
