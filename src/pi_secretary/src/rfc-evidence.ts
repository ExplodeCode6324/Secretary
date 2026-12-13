import { isDeepStrictEqual as same } from "node:util";
import type {
  AuthorizationRequest,
  AuthorizationRule,
  Execution,
  ObjectRef,
  Operation,
  TaskPlan,
} from "./contracts.ts";
import { scopeOf } from "./execution-utils.ts";
import { replayRfcReceipt, type RfcReceipt } from "./rfc-receipt.ts";
import { rfcRead, rfcSearch, type RfcRequest } from "./rfc-request.ts";
import { hash, type Store } from "./store.ts";
import { effectiveTaskMode } from "./task-mode.ts";

export class RfcUnavailable extends Error {}
function requireEvidence(valid: unknown, reason: string): asserts valid {
  if (!valid) throw new RfcUnavailable(reason);
}

type Frame = Store["projectionFrames"][number];
type History = Execution | TaskPlan | AuthorizationRule | AuthorizationRequest;

// One execution and observation only. Both the executor's local reuse path and
// Main's verifier must authenticate the same bytes before consuming a page.
export class RfcEvidence {
  constructor(
    private store: Store,
    private execution: Execution,
    private json: <T>(ref: ObjectRef) => T,
    private bytes: (ref: ObjectRef, media: string) => Buffer,
  ) {}

  // Recover the policy at dispatch. A later mode change, rule edit or new
  // model attempt must not retroactively change the authority of a receipt.
  private at<T extends History>(
    frame: Frame,
    type: T["record_type"],
    id: string,
  ) {
    for (let i = frame.sequence - 1; i >= 0; i--) {
      const mutation = this.store.projectionFrames[i].mutations.find(
        (m) => m.object_type === type && m.object_id === id,
      );
      if (mutation) return this.json<T>(mutation.snapshot);
    }
    throw new RfcUnavailable("OPERATION_HISTORY_MISMATCH");
  }

  private authorized(op: Operation, dispatch: Frame, time: string) {
    const e = this.at<Execution>(dispatch, "Execution", this.execution.id);
    const plan = this.at<TaskPlan>(dispatch, "TaskPlan", e.task_id);
    requireEvidence(
      plan.state === "ACTIVE" &&
        (plan.scope_id ?? null) === (e.scope_id ?? null) &&
        ["RUNNING", "DISPATCHING"].includes(e.state) &&
        op.attempt_id &&
        e.attempt_id === op.attempt_id &&
        !e.cancel_requested &&
        e.task_id === this.execution.task_id &&
        e.scope_id === this.execution.scope_id &&
        same(e.proposal_ref, this.execution.proposal_ref),
      "OPERATION_BINDING_INVALID",
    );
    if (op.authorization_id) {
      const grant = this.at<AuthorizationRequest>(
        dispatch,
        "AuthorizationRequest",
        op.authorization_id,
      );
      return (
        op.rule_id === null &&
        op.rule_revision === null &&
        grant.state === "CONSUMED" &&
        grant.consumed_at &&
        grant.decided_by === "MASTER_UI" &&
        grant.operation_id === op.id &&
        grant.display_hash === grant.display_ref.sha256 &&
        same(this.json(grant.display_ref), {
          scope: op.scope,
          action: op.action,
          parameters: this.json(op.action.parameters_ref),
        }) &&
        same(grant.action, op.action) &&
        same(grant.scope, op.scope) &&
        (!grant.expires_at ||
          Date.parse(grant.consumed_at) < Date.parse(grant.expires_at)) &&
        same(
          grant,
          this.store.find<AuthorizationRequest>(
            "AuthorizationRequest",
            grant.id,
          ),
        )
      );
    }
    if (!op.rule_id || !op.rule_revision) return false;
    if (op.rule_id.startsWith("builtin:")) {
      return (
        op.rule_id === "builtin:task-default-rfc" &&
        op.rule_revision === 1 &&
        effectiveTaskMode(plan, e).task_mode === "default"
      );
    }
    const rule = this.at<AuthorizationRule>(
      dispatch,
      "AuthorizationRule",
      op.rule_id,
    );
    return (
      rule.revision === op.rule_revision &&
      rule.state === "ENABLED" &&
      rule.actions.includes(op.action.action) &&
      rule.resource_prefixes.includes(op.action.resource) &&
      Date.parse(rule.valid_from) <= Date.parse(time) &&
      (!rule.expires_at || Date.parse(time) < Date.parse(rule.expires_at)) &&
      same(this.json(rule.parameter_constraints), {
        parameter_hash: op.action.parameters_hash,
      })
    );
  }

  private history(op: Operation) {
    const frames: Frame[] = [];
    for (
      let i = this.store.firstSequence("Operation", op.id) - 1;
      i < this.store.sequence && frames.length < op.revision;
      i++
    ) {
      const frame = this.store.projectionFrames[i];
      if (
        frame?.mutations.some(
          (m) => m.object_type === "Operation" && m.object_id === op.id,
        )
      )
        frames.push(frame);
    }
    const snapshot = (frame: Frame | undefined, kind: string) => {
      const ref = frame?.mutations.find(
        (m) => m.object_type === "Operation" && m.object_id === op.id,
      )?.snapshot;
      const events = frame?.log_records.filter(
        (e) =>
          e.event_type === kind &&
          e.stream === "TASK" &&
          e.actor === "HOST" &&
          same(e.scope, op.scope) &&
          same(e.payload, ref),
      );
      requireEvidence(events?.length === 1, "OPERATION_HISTORY_MISMATCH");
      return events[0];
    };
    const dispatch = frames.at(-2)!;
    const start = snapshot(dispatch, "operation.dispatched");
    const end = snapshot(frames.at(-1), "operation.result");
    const dispatched = this.json<Operation>(start.payload);
    requireEvidence(
      dispatched.state === "DISPATCHED" &&
        dispatched.effect === "NOT_STARTED" &&
        dispatched.receipt === null &&
        same(this.json(end.payload), op) &&
        same(
          {
            ...dispatched,
            revision: dispatched.revision + 1,
            updated_at: op.updated_at,
            receipt: op.receipt,
            state: "SUCCEEDED",
            effect: "APPLIED",
          },
          op,
        ),
      "OPERATION_HISTORY_MISMATCH",
    );
    requireEvidence(
      this.authorized(op, dispatch, start.occurred_at),
      "AUTHORIZATION_INVALID",
    );
    return {
      event_id: end.event_id,
      dispatched_at: start.occurred_at,
      recorded_at: end.occurred_at,
      dispatch_sequence: start.sequence,
      result_sequence: end.sequence,
    };
  }

  private operations(action: string) {
    requireEvidence(
      this.execution.retention_state !== "RETIRED",
      "EXECUTION_RETIRED",
    );
    return this.store
      .indexed<Operation>("Operation", "scope.execution_id", [
        this.execution.id,
      ])
      .filter(
        (op) =>
          op.action.action === action &&
          same(op.scope, scopeOf(this.execution)) &&
          !(op.state === "CANCELLED" && op.effect === "NOT_STARTED"),
      );
  }

  private load(op: Operation, request: RfcRequest) {
    const action = op.action;
    requireEvidence(
      action.action === request.action &&
        action.resource === request.resource &&
        action.expected_resource_revision === null &&
        action.parameters_hash === action.parameters_ref.sha256 &&
        action.parameters_hash === hash(JSON.stringify(request.parameters)) &&
        same(this.json(action.parameters_ref), request.parameters),
      "OPERATION_BINDING_INVALID",
    );
    requireEvidence(
      op.state === "SUCCEEDED" &&
        op.effect === "APPLIED" &&
        op.receipt &&
        !op.error &&
        !op.process,
      op.state === "RESULT_UNKNOWN"
        ? "RESULT_UNKNOWN"
        : "OPERATION_NOT_APPLIED",
    );
    const history = this.history(op);
    const receipt = this.json<RfcReceipt>(op.receipt);
    requireEvidence(
      receipt.started_at >= history.dispatched_at &&
        receipt.finished_at <= history.recorded_at,
      "INVALID_RFC_RECEIPT",
    );
    return { operation: op, ...history, receipt };
  }

  search(query: string) {
    const request = rfcSearch(query);
    const matches = this.operations(request.action);
    requireEvidence(matches.length, "RFC_SEARCH_NOT_DELIVERED");
    requireEvidence(matches.length === 1, "AMBIGUOUS_OPERATION");
    const record = this.load(matches[0], request);
    const { search } = replayRfcReceipt(request, record.receipt, this.bytes);
    requireEvidence(search, "INVALID_RFC_RECEIPT");
    return { ...record, search };
  }

  page(query: string, operationID: string) {
    const search = this.search(query);
    requireEvidence(search.search.hits.length, "RFC_NO_HITS");
    const reads = this.operations("rfc.read");
    requireEvidence(reads.length, "RFC_READ_NOT_DELIVERED");
    const op = reads.find((o) => o.id === operationID);
    requireEvidence(op, "OPERATION_POINTER_CONFLICT");
    const hit = search.search.hits.find(
      (h) => rfcRead(query, h.hit_id).resource === op.action.resource,
    );
    requireEvidence(hit, "RFC_HIT_NOT_FOUND");
    const request = rfcRead(query, hit.hit_id);
    requireEvidence(
      reads.filter((o) => o.action.resource === request.resource).length === 1,
      "AMBIGUOUS_OPERATION",
    );
    const record = this.load(op, request);
    const receipt = record.receipt;
    const link = { operation_id: search.operation.id, hit };
    requireEvidence(
      search.result_sequence < record.dispatch_sequence &&
        "text_ref" in receipt &&
        receipt.search_operation_id === link.operation_id,
      "INVALID_RFC_LINK",
    );
    const { page } = replayRfcReceipt(request, receipt, this.bytes, link);
    requireEvidence(page, "INVALID_RFC_RECEIPT");
    return {
      ...record,
      receipt: { ...receipt, search_operation_id: link.operation_id },
      page,
    };
  }
}
