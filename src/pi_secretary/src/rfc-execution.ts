import { isDeepStrictEqual } from "node:util";
import type {
  Execution,
  Operation,
  TaskPlan,
  TaskProposal,
} from "./contracts.ts";
import { scopeOf, stableID } from "./execution-utils.ts";
import { guidanceFor } from "./guidance.ts";
import {
  proposalRfcQuery,
  rfcRead,
  rfcSearch,
  type RfcReadArgs,
  type RfcRequest,
} from "./rfc-request.ts";
import {
  rfcSuccess,
  rfcToolResult,
  saveRfcReceipt,
  type RfcReceipt,
} from "./rfc-receipt.ts";
import { fetchRfc } from "./rfc-transport.ts";
import type { SchedulerContext } from "./scheduler-context.ts";
import { hash, type Store } from "./store.ts";
import { TaskEvidence } from "./task-evidence.ts";

type RfcContext = Pick<
  SchedulerContext,
  "auth" | "store" | "conditions" | "running" | "rfcTransport" | "setState"
>;

export function isRfcAction(action: string) {
  return action === "rfc.search" || action === "rfc.read";
}

// Reconstruct the action even on an approval resume. A rule or approval
// authorizes an existing capability; it cannot supply a URL or a query.
export function boundRfcRequest(store: Store, op: Operation) {
  const e = store.get<Execution>("Execution", op.scope.execution_id!);
  const plan = store.get<TaskPlan>("TaskPlan", e.task_id);
  const proposal = store.read<TaskProposal>(
    e.proposal_ref ?? store.taskPlanAt(e.task_id, e.plan_revision).proposal_ref,
  );
  const query = proposalRfcQuery(proposal);
  if (
    !query ||
    plan.state !== "ACTIVE" ||
    !isDeepStrictEqual(op.scope, scopeOf(e)) ||
    (plan.scope_id ?? null) !== (e.scope_id ?? null) ||
    (proposal.scope_id ?? null) !== (e.scope_id ?? null) ||
    !e.attempt_id ||
    e.attempt_id !== op.attempt_id ||
    e.cancel_requested ||
    e.retention_state === "RETIRED" ||
    (proposal.deadline && Date.parse(proposal.deadline) <= Date.now())
  )
    throw Error("RFC_EXECUTION_MISMATCH");
  const { action, resource, parameters_ref, parameters_hash } = op.action;
  const params = store.read<{ hit_id: string }>(parameters_ref);
  const request =
    action === "rfc.search" ? rfcSearch(query) : rfcRead(query, params.hit_id);
  if (
    request.action !== action ||
    request.resource !== resource ||
    parameters_ref.media_type !== "application/json" ||
    parameters_hash !== hash(JSON.stringify(request.parameters)) ||
    parameters_hash !== parameters_ref.sha256 ||
    !isDeepStrictEqual(params, request.parameters)
  )
    throw Error("INVALID_RFC_REQUEST");
  return request;
}

function searchLink(store: Store, e: Execution, request: RfcRequest) {
  if (request.action === "rfc.search") return;
  const { query, hit_id } = request.parameters;
  const { operation, search } = new TaskEvidence(store, e).rfcSearch(query);
  const hit = search.hits.find((h) => h.hit_id === hit_id);
  if (!hit) throw Error("RFC_HIT_NOT_FOUND");
  return { operation_id: operation.id, hit };
}

// Enforce on both preparation and dispatch, including approval recovery.
// Count the durable dispatch, even after a NOT_APPLIED resolution.
export function freshRfcRequest(store: Store, op: Operation) {
  const request = boundRfcRequest(store, op);
  const eid = op.scope.execution_id!;
  for (const event of store.executionEvents(eid)) {
    if (event.event_type !== "operation.dispatched") continue;
    const prior = store.read<Operation>(event.payload);
    if (
      prior.action.action === request.action &&
      prior.action.resource === request.resource
    )
      throw Error("RFC_ALREADY_DISPATCHED");
  }
  searchLink(store, store.get<Execution>("Execution", eid), request);
}

function wait(ctx: RfcContext, op: Operation) {
  ctx.setState(op.scope.execution_id!, "WAIT_AUTH", {
    waiting_request_ids: [op.authorization_id!],
  });
  return op;
}

export async function applyRfc(
  ctx: RfcContext,
  op: Operation,
  signal?: AbortSignal,
) {
  const { store, auth } = ctx;
  const eid = op.scope.execution_id!;
  const e = store.get<Execution>("Execution", eid);
  const entry = ctx.running.get(eid);
  if (
    !entry ||
    entry.rfc ||
    !["DISPATCHING", "RUNNING"].includes(e.state) ||
    e.owner_epoch !== store.epoch ||
    op.owner_epoch !== store.epoch ||
    ctx.conditions(e).some((c) => c.status !== "MET")
  )
    throw Error("RFC_DISPATCH_BLOCKED");
  const guidance = guidanceFor(store);
  guidance.retire(eid);
  const current = store.get<Operation>("Operation", op.id);
  if (guidance.isRetired(current)) return current;
  if (
    guidance
      .list(eid)
      .some((g) => !g.closed_reason && g.disposition !== "ADOPTED")
  )
    throw Error("GUIDANCE_PENDING");
  const request = boundRfcRequest(store, current);
  const link = searchLink(store, e, request);
  const controller = new AbortController();
  const stop = signal
    ? AbortSignal.any([signal, controller.signal])
    : controller.signal;
  stop.throwIfAborted();
  try {
    auth.dispatch(op.id);
  } catch (error) {
    if (error instanceof Error && error.message === "TASK_MODE_CHANGED")
      return wait(ctx, store.get<Operation>("Operation", op.id));
    throw error;
  }

  entry.rfc = controller;
  try {
    const response = await fetchRfc(request, stop, ctx.rfcTransport);
    const latest = store.get<Execution>("Execution", eid);
    const dispatched = store.get<Operation>("Operation", op.id);
    if (
      !store.writable ||
      dispatched.state !== "DISPATCHED" ||
      dispatched.owner_epoch !== store.epoch ||
      latest.owner_epoch !== store.epoch ||
      latest.attempt_id !== op.attempt_id ||
      ctx.running.get(eid) !== entry
    )
      throw Error("RFC_OWNER_CHANGED");
    // No response bytes or page references survive a cancellation race.
    if (latest.cancel_requested || stop.aborted) {
      response.raw = Buffer.alloc(0);
      response.error = "ABORTED";
    }
    const receipt = saveRfcReceipt(store, request, response, link);
    return auth.finish(
      op.id,
      receipt,
      rfcSuccess(receipt) ? "APPLIED" : "NOT_APPLIED",
    );
  } catch (error) {
    // A tool exception can be caught by Pi. Block further calls even then.
    if (!store.writable || store.epoch !== op.owner_epoch) throw error;
    if (store.get<Operation>("Operation", op.id).state === "DISPATCHED")
      auth.finish(
        op.id,
        { source: "EXTERNAL", error: "RFC_RECEIPT_UNCONFIRMED" },
        "UNKNOWN",
      );
    ctx.setState(eid, "RESULT_UNKNOWN");
    return store.get<Operation>("Operation", op.id);
  } finally {
    delete entry.rfc;
  }
}

export async function executeRfc(
  ctx: RfcContext,
  execution: Execution,
  query: string,
  args?: RfcReadArgs,
  signal?: AbortSignal,
) {
  const { store } = ctx;
  const e = store.get<Execution>("Execution", execution.id);
  if (
    e.state !== "RUNNING" ||
    e.cancel_requested ||
    execution.attempt_id !== e.attempt_id ||
    execution.owner_epoch !== store.epoch
  )
    throw Error("STALE_RFC_ATTEMPT");
  const request = args ? rfcRead(query, args.hit_id) : rfcSearch(query);
  const { action, resource, parameters } = request;
  const ops = store.indexed<Operation>("Operation", "scope.execution_id", [
    e.id,
  ]);
  if (ops.some((o) => o.state === "RESULT_UNKNOWN")) {
    ctx.setState(e.id, "RESULT_UNKNOWN");
    return { state: "RESULT_UNKNOWN" };
  }
  if (ops.some((o) => o.state === "DISPATCHED"))
    throw Error("UNRESOLVED_OPERATION");
  // A new model call ID, a new attempt and different local paging arguments
  // must all reuse the original dispatch. Only never-sent, superseded
  // requests may be replaced after the executor has processed new guidance.
  const prior = ops.filter(
    (o) => o.action.action === action && o.action.resource === resource,
  );
  const candidates = prior.filter((o) => !guidanceFor(store).isRetired(o));
  if (candidates.length > 1) throw Error("AMBIGUOUS_OPERATION");
  let op = candidates[0];
  if (!op) {
    op = ctx.auth.prepare(
      scopeOf(e),
      action,
      resource,
      parameters,
      stableID([e.id, action, resource, prior.length].join(":")),
    );
  }
  if (op.state === "WAIT_AUTH") wait(ctx, op);
  else if (op.state === "AUTHORIZED") op = await applyRfc(ctx, op, signal);
  if (op.state === "SUCCEEDED") {
    const evidence = new TaskEvidence(store, e);
    if (args) {
      const { receipt, event_id, page } = evidence.rfcPage(query, op.id);
      return rfcToolResult(receipt, op.id, event_id, { args, page });
    }
    const { receipt, event_id } = evidence.rfcSearch(query);
    return rfcToolResult(receipt, op.id, event_id);
  }
  if (op.state === "FAILED" && op.receipt) {
    const receipt = store.read<RfcReceipt>(op.receipt);
    const event = store
      .executionEvents(e.id)
      .find(
        (ev) =>
          ev.event_type === "operation.result" &&
          ev.actor === "HOST" &&
          ev.payload.sha256 === hash(JSON.stringify(op)),
      );
    if (
      event &&
      receipt.source === "EXTERNAL" &&
      receipt.raw_ref &&
      !rfcSuccess(receipt)
    )
      return rfcToolResult(receipt, op.id, event.event_id);
  }
  return { operation_id: op.id, state: op.state, error: op.error };
}
