import {
  maintenanceControl,
  type OwnerMaintenanceCommand,
} from "./maintenance-control.ts";
import { diagnosticsVersion } from "./api/diagnostics-version.ts";
import { diagnosticsQuery } from "./diagnostics.ts";
import { decisionKindOf, stableID, waitingKindOf } from "./execution-utils.ts";
import { recall, worldSnapshot } from "./world-recall.ts";
import { validateWorldLabel } from "./world-catalog.ts";
import { guidanceFor } from "./guidance.ts";
import { deliveriesFor } from "./artifact-delivery.ts";
import { sessionRecovery } from "./session-recovery.ts";
import { failuresFor } from "./failure-handling.ts";
import type { FailureAction } from "./contracts.ts";
import {
  MasterAttentionProjection,
  assertMatterScope,
} from "./master-attention.ts";
import {
  TaskBrowser,
  applicableAuthorization,
  applicableDecision,
} from "./task-browser.ts";
import { visionProfile } from "./vision.ts";
import { withdrawAttachmentInput } from "./attachment-withdrawal.ts";
import {
  AttachmentImports,
  attachmentMetadata,
  attachmentLimits,
  type ImportArguments,
} from "./attachments.ts";
import { validatePushConfig } from "./push-service.ts";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { App } from "./app.ts";
import { base, id, now, revise, type Store, type Stored } from "./store.ts";
import type {
  ApiCommand,
  CoreIdentity,
  AssistantProfile,
  ClientRegistration,
  Consciousness,
  TaskPlan,
  TaskProposal,
  Execution,
  TaskResult,
  AuthorizationRequest,
  DecisionRequest,
  AuthorizationRule,
  Artifact,
  Input,
  ObjectRef,
} from "./contracts.ts";
import {
  ApiError,
  Cursors,
  fingerprint,
  project,
  revision,
  validate,
  errorOf,
} from "./api/protocol.ts";
import { commandRoute } from "./api/routes.ts";
import type { Receipt, Result } from "./api/contracts.ts";
import {
  observeResult,
  observationBudget,
  visibleProposal,
} from "./task-result-view.ts";
import { SyncService } from "./sync-service.ts";
import { Notifications } from "./notification-service.ts";
import type { PageKey } from "./api/protocol.ts";
import { timelineFor } from "./timeline.ts";
import { messageDisplaysFor } from "./message-display.ts";
import { activityHistoryFor } from "./activity-history.ts";
import {
  OperationDisplay,
  operationParts,
  type OperationPart,
} from "./operation-display.ts";
import { currentArtifactPath, canonicalArtifactPath } from "./artifact-path.ts";
import {
  assertTaskMode,
  parseTaskMode,
  taskModeApiView,
  type TaskMode,
} from "./task-mode.ts";
// Only drop whole rows. A predicate, its evidence and the verdict travel
// together. Account for the actual JSON envelope, including omission notices.
function fitResults<T extends { result: Result | null }>(
  data: T | { items: T[] },
) {
  const capacity = 256 * 1024;
  const size = () =>
    Buffer.byteLength(JSON.stringify({ api_version: "1", data }));
  let excess = size() - capacity;
  if (excess <= 0) return true;
  // A shorter page retries from the original observations. Isolate only
  // the containers mutated by trimming, keeping each criterion row shared.
  if ("items" in data && data.items.length > 1) {
    data.items = data.items.map((item) => {
      const result = item.result;
      return result?.criterion_results?.length
        ? {
            ...item,
            result: {
              ...result,
              criterion_results: result.criterion_results.slice(),
            },
          }
        : item;
    });
  }
  const items = "items" in data ? data.items : [data];
  for (const { result } of items.slice().reverse()) {
    const rows = result?.criterion_results;
    if (!result || !rows?.length) continue;
    const total = rows.length;
    while (rows.length && excess > 0) {
      excess -=
        Buffer.byteLength(JSON.stringify(rows.pop())) + (rows.length ? 1 : 0);
      result.criterion_results_unavailable_reason = "RESPONSE_BYTE_LIMIT";
      result.criterion_results_omitted = total - rows.length;
      if (excess <= 0 || !rows.length) excess = size() - capacity;
    }
    if (excess <= 0) return true;
  }
  return false;
}
export type OwnerPrincipal = Readonly<{
  kind: "local-owner";
  owner_id: string;
}>;
export { coreIdentity } from "./core-identity.ts";
import { coreIdentity, assistantProfile, PROFILE } from "./core-identity.ts";
const longRoutes = new Set([
  "task-requests/:id/cancel",
  "executions/:id/cancel",
  "session/compact",
  "session/resume",
  "operations/:id/verify-write",
  "admin/world/migrate",
]);
/** Admission and public projections only. Domain owners retain business state machines. */
export class ApplicationService {
  readonly instanceID = id();
  readonly attachmentImports: AttachmentImports;
  readonly identity: CoreIdentity;
  readonly changes: SyncService;
  readonly notifications: Notifications;
  readonly taskBrowser: TaskBrowser;
  readonly masterAttention: MasterAttentionProjection;
  private readonly operationDisplay: OperationDisplay;
  readonly principal: OwnerPrincipal;
  readonly cursors = new Cursors(randomUUID());
  private running = new Set<Promise<void>>();
  private closed = false;
  private frame = 0;
  private artifacts = new Map<
    string,
    { artifact: Artifact; task: string; execution: string; result: string }
  >();
  private artifactPaths = new Map<string, Set<string>>();
  private taskIDs = new Set<string>();
  private executionIDs = new Map<string, string[]>();
  private events = new Map<
    string,
    {
      session_id: string | null;
      task_id: string | null;
      execution_id: string | null;
    }
  >();
  constructor(
    readonly app: App,
    readonly stop?: () => void,
    options: {
      attachmentPhase?: (phase: string, requestID: string) => void;
    } = {},
  ) {
    const store = app.store;
    this.taskBrowser = new TaskBrowser(app, this.cursors);
    this.masterAttention = new MasterAttentionProjection(app, this.cursors);
    this.attachmentImports = new AttachmentImports(
      store,
      options.attachmentPhase,
    );
    const identity = coreIdentity(store);
    this.identity = identity;
    this.operationDisplay = new OperationDisplay(
      store,
      this.cursors,
      identity.owner_id,
    );
    this.changes = new SyncService(app, identity.owner_id, this.instanceID);
    this.notifications = new Notifications(store, identity.owner_id);
    this.principal = Object.freeze({
      kind: "local-owner",
      owner_id: identity.owner_id,
    });
    assistantProfile(store);
    // An interrupted dispatch is reconciled through domain resources, never replayed.
    for (const request of store.all<ApiCommand>("ApiCommand")) {
      if (request.command === "attachments/import") continue;
      if (request.state === "RUNNING") {
        store.commit([
          revise(request, {
            state: "UNKNOWN",
            error_code: "INTERRUPTED_DISPATCH",
            resource_ids: request.resource_ids,
          }),
        ]);
      } else if (request.state === "QUEUED") this.schedule(request.id);
    }
    this.attachmentImports.schedule();
    this.sync();
  }
  private authorize(principal: OwnerPrincipal) {
    if (
      principal.kind !== "local-owner" ||
      principal.owner_id !== this.identity.owner_id
    )
      throw new ApiError("FORBIDDEN", 403);
  }
  private sync() {
    messageDisplaysFor(this.app.store);
    for (; this.frame < this.app.store.projectionFrames.length; this.frame++) {
      const frame = this.app.store.projectionFrames[this.frame];
      for (const event of frame.log_records) {
        this.events.set(event.event_id, event.scope);
      }
      for (const mutation of frame.mutations) {
        if (mutation.object_type === "TaskPlan")
          this.taskIDs.add(mutation.object_id);
        if (
          mutation.object_type === "Execution" &&
          mutation.expected_revision === 0
        ) {
          const e = this.app.store.read<Execution>(mutation.snapshot);
          const ids = this.executionIDs.get(e.task_id) ?? [];
          ids.push(e.id);
          this.executionIDs.set(e.task_id, ids);
        }
      }
      for (const mutation of frame.mutations)
        if (mutation.object_type === "TaskResult") {
          const result = this.app.store.read<TaskResult>(mutation.snapshot);
          for (const artifact of result.artifacts) {
            try {
              const key = canonicalArtifactPath(
                artifact.workspace_path,
              ).normalize("NFC");
              const ids = this.artifactPaths.get(key) ?? new Set<string>();
              ids.add(artifact.artifact_id);
              this.artifactPaths.set(key, ids);
            } catch {
              /* Legacy invalid paths remain accessible by ID only. */
            }
            this.artifacts.set(artifact.artifact_id, {
              artifact,
              task: result.task_id,
              execution: result.execution_id,
              result: result.id,
            });
          }
        }
    }
  }
  receipt(requestID: string): Receipt {
    const r = this.app.store.get<ApiCommand>("ApiCommand", requestID);
    return {
      request_id: r.id,
      command: r.command,
      acceptance: "ACCEPTED",
      state: r.state,
      revision: String(r.revision),
      resource_ids: r.resource_ids,
      error_code: r.error_code,
    };
  }
  worldPreview(principal: OwnerPrincipal, body: unknown) {
    this.authorize(principal);
    validate("WorldPreviewRequest", body);
    const at = now();
    return recall(
      worldSnapshot(this.app.store, at),
      body.text as string,
      {},
      at,
    );
  }
  command(principal: OwnerPrincipal, path: string, body: unknown): Receipt {
    this.authorize(principal);
    if (this.closed) throw new ApiError("CORE_STOPPING", 503);
    const route = commandRoute(path);
    if (!route) throw new ApiError("NOT_FOUND", 404);
    if (body && typeof body === "object" && !Array.isArray(body)) {
      const candidate = body as Record<string, unknown>;
      if (route.route === "tasks/:id/mode" && "task_mode" in candidate) {
        assertTaskMode(candidate.task_mode);
      } else if (route.route === "task-requests" && "task_mode" in candidate) {
        parseTaskMode(candidate.task_mode);
      }
    }
    validate(route.schema, body);
    const requestID = body.request_id as string;
    // This new advisory field treats null as omission, including old API receipts.
    const fingerprintBody =
      route.route === "task-requests" &&
      (body.title_candidate === null || body.task_mode === null)
        ? Object.fromEntries(
            Object.entries(body).filter(
              ([key, val]) =>
                !(
                  (key === "title_candidate" || key === "task_mode") &&
                  val === null
                ),
            ),
          )
        : body;
    const digest = fingerprint({
      owner: principal.owner_id,
      path,
      body: fingerprintBody,
    });
    const store = this.app.store,
      old = store.find<ApiCommand>("ApiCommand", requestID);
    if (old) {
      if (old.request_hash !== digest || old.owner_id !== principal.owner_id)
        throw new ApiError("REQUEST_CONFLICT", 409);
      return this.receipt(requestID);
    }
    // A client cannot capture a legacy/internal request ID from the same store.
    if (store.hasRequestIdentity(requestID))
      throw new ApiError("REQUEST_CONFLICT", 409);
    if (
      route.route === "session/resume" &&
      body.expected_revision !== undefined
    ) {
      const session = this.app.host.session;
      if (
        session.state !== "RECOVERY_BLOCKED" ||
        session.revision !== revision(body.expected_revision)
      )
        throw new ApiError("SESSION_CHANGED", 409);
    }
    const wakeupCancel = route.route === "wakeups/:id/cancel";
    if (wakeupCancel) this.app.host.wakeups.get(route.target!);
    if (route.route === "push-targets" || route.route === "push-targets/:id") {
      const { request_id, expected_revision, ...config } = body;
      validatePushConfig(
        config as unknown as import("./api/contracts.ts").PushTargetConfig,
      );
    }
    const request: ApiCommand = {
      ...base(requestID),
      schema_version: 1,
      record_type: "ApiCommand",
      owner_id: principal.owner_id,
      command: path,
      request_hash: digest,
      state: longRoutes.has(route.route) ? "QUEUED" : "ACCEPTED",
      arguments_ref: store.put(body),
      resource_ids: wakeupCancel
        ? [{ type: "WakeTimer", id: route.target! }]
        : route.route.startsWith("notifications/")
          ? [{ type: "Notification", id: route.target! }]
          : [],
      error_code: null,
      result_ref: null,
    };
    if (route.route === "attachments/import") {
      this.attachmentImports.admit(request, body as unknown as ImportArguments);
      return this.receipt(requestID);
    }
    if (request.state === "QUEUED") {
      request.resource_ids = [{ type: "Session", id: this.app.host.sessionID }];
      if (route.route === "executions/:id/cancel") {
        this.execution(route.target!);
        request.resource_ids.push({ type: "Execution", id: route.target! });
      }
      if (route.route === "operations/:id/verify-write") {
        store.get("Operation", route.target!);
        request.resource_ids.push({ type: "Operation", id: route.target! });
      }
      if (route.route === "task-requests/:id/cancel") {
        const target = this.app.scheduler.requestStatus(route.target!);
        if (!target) throw new ApiError("NOT_FOUND", 404);
        this.task(target.task_id);
        request.resource_ids.push({ type: "TaskPlan", id: target.task_id });
      }
      store.commit([request]);
      this.schedule(requestID);
      return this.receipt(requestID);
    }
    // Attach acceptance to the FIRST domain mutation, in the very same journal frame.
    // Later domain progress is independently recoverable (e.g. task initialization).
    let accepted = false;
    let result: unknown;
    let preparedResult: unknown;
    try {
      store.withAdmission(
        (records) => {
          if (!wakeupCancel && !route.route.startsWith("notifications/"))
            request.resource_ids = records
              .filter((r) => !["SafetyRule", "Session"].includes(r.record_type))
              .map((r) => ({ type: r.record_type, id: r.id }));
          if (preparedResult !== undefined) {
            request.result_ref = store.put(preparedResult);
          }
          accepted = true;
          return request;
        },
        () => {
          result = this.dispatch(path, body, (res) => {
            preparedResult = res;
          });
        },
      );
    } catch (error) {
      if (!store.find("ApiCommand", requestID)) throw error;
      // Acceptance already committed; callers must reconcile the authoritative objects.
    }
    if (!accepted) {
      request.result_ref = result === undefined ? null : store.put(result);
      store.commit([request]);
    } // Durable NO_CHANGES, too.
    if (path === "core/stop") setImmediate(() => this.stop?.());
    return this.receipt(requestID);
  }
  private schedule(requestID: string) {
    const job = new Promise<void>((resolve) => setImmediate(resolve))
      .then(async () => {
        if (this.closed) return;
        const s = this.app.store,
          r = s.get<ApiCommand>("ApiCommand", requestID);
        if (r.state !== "QUEUED") return;
        s.commit([revise(r, { state: "RUNNING" })]);
        try {
          const result = await this.dispatch(
            r.command,
            s.read<Record<string, unknown>>(r.arguments_ref),
          );
          s.commit([
            revise(s.get<ApiCommand>("ApiCommand", requestID), {
              state: "COMPLETED",
              resource_ids: r.resource_ids,
              result_ref: result === undefined ? null : s.put(result),
            }),
          ]);
        } catch (error) {
          // Failure may follow a durable partial effect. Never promise safe replay.
          s.commit([
            revise(s.get<ApiCommand>("ApiCommand", requestID), {
              state: "UNKNOWN",
              error_code: errorOf(error).code,
            }),
          ]);
        }
      })
      .finally(() => this.running.delete(job));
    this.running.add(job);
  }
  private dispatch(
    path: string,
    b: Record<string, unknown>,
    onPrepared?: (res: unknown) => void,
  ): unknown {
    const { route, target } = commandRoute(path)!;
    const { host, scheduler, settings, authorization, store } = this.app;
    const requestID = b.request_id as string;
    switch (route) {
      case "executions/:id/guidance":
        return guidanceFor(store).master(
          host.sessionID,
          this.identity.owner_id,
          requestID,
          b.task_id as string,
          target!,
          b.text as string,
        );
      case "push-targets":
      case "push-targets/:id": {
        const { request_id, expected_revision, ...config } = b;
        return this.app.pushes.configure(
          config as unknown as import("./api/contracts.ts").PushTargetConfig,
          target,
          target ? revision(expected_revision) : undefined,
        );
      }
      case "wakeups/:id/cancel":
        return host.wakeups.cancel(target!);
      case "notifications/:id/presented":
        return this.notifications.presented(target!, b.client_id as string);
      case "notifications/:id/read":
        return this.notifications.read(target!);
      case "scopes":
      case "scopes/:id": {
        const values = Object.fromEntries(
          [
            "name",
            "description",
            "kind",
            "root_path",
            "notes_path",
            "default_write",
          ]
            .filter((k) => k in b)
            .map((k) => [k, b[k]]),
        );
        return scheduler.scopes.save(
          values,
          target,
          target ? revision(b.expected_revision) : undefined,
        );
      }
      case "scopes/:id/archive":
        return scheduler.scopes.archive(target!, revision(b.expected_revision));
      case "world/changes":
        return this.app.world!.ownerChange(
          {
            version: 1,
            batch_id: stableID((b.request_id as string) + ":world"),
            changes: b.changes as import("./world-accept.ts").WorldEdit[],
          },
          { session_id: host.sessionID, task_id: null, execution_id: null },
        );
      case "world/batches/:id/undo":
        if (!this.app.world) throw new ApiError("WORLD_UNAVAILABLE", 503);
        return this.app.world.undoBatch(
          target!,
          { session_id: host.sessionID, task_id: null, execution_id: null },
          {
            request_id: requestID,
            reason: (b.reason as string | null | undefined) ?? null,
            expected_revisions: b.expected_revisions as
              Record<string, number> | undefined,
            actor: "MASTER_UI",
            onPrepared,
          },
        );
      case "assistant/profile": {
        const p = store.get<AssistantProfile>("AssistantProfile", PROFILE);
        if (p.revision !== revision(b.expected_revision))
          throw new ApiError("REVISION_CONFLICT", 409);
        const name = (b.name as string).trim();
        if (name) validateWorldLabel(name);
        const anchor = store
          .all<import("./contracts.ts").WorldEntity>("WorldEntity")
          .find((e) => e.role === "SECRETARY");
        store.commit([
          revise(p, { name }),
          ...(anchor
            ? [revise(anchor, { display_name: name || "Secretary" })]
            : []),
        ]);
        return;
      }
      case "clients":
        if (b.client_id) {
          const c = store.get<ClientRegistration>(
            "ClientRegistration",
            b.client_id as string,
          );
          if (c.owner_id !== this.identity.owner_id)
            throw new ApiError("FORBIDDEN", 403);
          return { client_id: c.id, instance_id: b.instance_id ?? null };
        }
        store.commit([
          {
            ...base(),
            schema_version: 1,
            record_type: "ClientRegistration",
            name: b.name as string,
            owner_id: this.identity.owner_id,
          },
        ]);
        return;
      case "inputs/:id/withdraw":
        return withdrawAttachmentInput(
          host,
          target!,
          requestID,
          revision(b.expected_revision),
        );
      case "messages":
        return host.accept(
          b.text as string,
          requestID,
          "MASTER",
          b.attachment_ids as string[] | undefined,
          b.failure_action as FailureAction | undefined,
        );
      case "task-requests":
        return scheduler.propose(b.goal as string, requestID, host.sessionID, {
          ...(b.title_candidate != null
            ? { title_candidate: b.title_candidate as string }
            : {}),
          ...(b.task_mode !== undefined
            ? { task_mode: b.task_mode as TaskMode | null }
            : {}),
          task_mode_actor: "MASTER_UI",
          master_input_present: true,
          scopeID: b.scope_id as string | null | undefined,
          reuse: b.reuse_task_id as string | undefined,
          parent: b.parent_execution_id as string | undefined,
          programID: b.program_id as string | undefined,
          at: b.at as string | undefined,
          interval: b.interval_seconds as number | undefined,
          deadline: b.deadline as string | undefined,
          materials: b.materials as string[] | undefined,
          constraints: b.constraints as string[] | undefined,
          acceptance: b.acceptance as string[] | undefined,
          acceptance_checks:
            b.acceptance_checks as TaskProposal["acceptance_checks"],
          preconditions: b.preconditions as NonNullable<
            Parameters<typeof scheduler.propose>[3]
          >["preconditions"],
        });
      case "tasks/:id/mode": {
        this.task(target!);
        const expectedRev =
          typeof b.expected_revision === "number"
            ? b.expected_revision
            : revision(b.expected_revision);
        return scheduler.setTaskMode(
          target!,
          b.task_mode,
          expectedRev,
          (b.reason as string | null | undefined) ?? null,
          host.sessionID,
        );
      }
      case "task-requests/:id/cancel":
        return scheduler.cancelRequest(target!, host.sessionID);
      case "executions/:id/cancel":
        this.execution(target!);
        return scheduler.cancel(target!);
      case "executions/:id/viewed":
        this.execution(target!);
        return scheduler.viewed(target!);
      case "decisions/:id/answer":
        this.decision(target!);
        return scheduler.answer(target!, b.answer, requestID, "MASTER");
      case "authorizations/:id/decision":
        this.authorization(target!);
        return authorization.decide({
          schema_version: 1,
          record_type: "ApprovalCommand",
          request_id: requestID,
          authorization_id: target!,
          expected_revision: revision(b.expected_revision),
          display_hash: b.display_hash as string,
          decision: b.decision as "APPROVE" | "REJECT" | "REVOKE",
          remember:
            b.remember as import("./contracts.ts").ApprovalCommand["remember"],
        });
      case "settings/draft": {
        const payload = structuredClone(b.payload) as any;
        if (payload.instructions)
          payload.instructions.expected_revision = revision(
            payload.instructions.expected_revision,
          );
        for (const edit of payload.edits)
          if (typeof edit.expected_revision === "string")
            edit.expected_revision = revision(edit.expected_revision, true);
        return settings.save(payload, revision(b.expected_revision));
      }
      case "settings/apply":
        return settings.request(revision(b.expected_revision), requestID);
      case "settings/applications/:id/retry":
        return settings.retry(target!);
      case "settings/applications/:id/restore-draft":
        return settings.restoreDraft(target!, revision(b.expected_revision));
      case "session/compact":
        return host.compact();
      case "session/resume":
        return host.resume(
          b.expected_revision === undefined
            ? undefined
            : revision(b.expected_revision),
        );
      case "memory/commitments/:id/resolve":
        return host.resolveMemoryCommitment(
          target!,
          b.state as "COMPLETED" | "CANCELLED",
          b.note as string,
        );
      case "memory/maintenance/control": {
        const { request_id: _requestID, ...command } = b;
        return maintenanceControl(
          store,
          host.model,
          host.sessionID,
          this.principal,
          requestID,
          command as OwnerMaintenanceCommand,
        );
      }
      case "memory/extraction/retry":
        return host.retryExtractions(requestID);
      case "operations/:id/resolve": {
        const op = store.get<import("./contracts.ts").Operation>(
          "Operation",
          target!,
        );
        if (op.scope.execution_id) this.execution(op.scope.execution_id);
        const resolved = authorization.resolve(
          target!,
          revision(b.expected_revision),
          b.outcome as "APPLIED" | "NOT_APPLIED" | "PARTIAL" | "UNVERIFIED",
          b.note as string,
        );
        if (resolved.scope.execution_id)
          scheduler.settleUnknownExecution(resolved.scope.execution_id);
        return resolved.id;
      }
      case "operations/:id/verify-write": {
        const op = store.get<import("./contracts.ts").Operation>(
          "Operation",
          target!,
        );
        if (op.scope.execution_id) this.execution(op.scope.execution_id);
        return scheduler.verifyWrite(target!);
      }
      case "admin/world/migrate":
        if (!this.app.world) throw new ApiError("WORLD_UNAVAILABLE", 503);
        return this.app.world.migrate();
      case "admin/programs":
        return scheduler.registerProgram(
          b.entrypoint as string,
          b.name as string,
        );
      case "admin/authorization-rules":
        return authorization.rule(
          b.action as string,
          b.resource as string,
          b.parameters,
          b.constraints,
          (b.expires_at as string | null) ?? null,
          b.valid_from as string | undefined,
        );
      case "admin/authorization-rules/:id/disable": {
        const r = store.get<AuthorizationRule>("AuthorizationRule", target!);
        if (r.revision !== revision(b.expected_revision))
          throw new ApiError("REVISION_CONFLICT", 409);
        store.commit([revise(r, { state: "DISABLED" })]);
        return;
      }
      case "core/stop":
        return;
    }
  }
  private task(taskID: string) {
    const p = this.app.store.get<TaskPlan>("TaskPlan", taskID);
    if (
      this.app.store.read<TaskProposal>(p.proposal_ref).session_id !==
      this.app.host.sessionID
    )
      throw new ApiError("NOT_FOUND", 404);
    return p;
  }
  private execution(executionID: string) {
    const e = this.app.store.get<Execution>("Execution", executionID);
    this.task(e.task_id);
    return e;
  }
  private decision(decisionID: string) {
    const d = this.app.store.get<DecisionRequest>(
      "DecisionRequest",
      decisionID,
    );
    this.execution(d.execution_id);
    return d;
  }
  private authorization(authorizationID: string) {
    const a = this.app.store.get<AuthorizationRequest>(
      "AuthorizationRequest",
      authorizationID,
    );
    assertMatterScope(this.app.store, this.app.host.sessionID, a.scope);
    return a;
  }
  artifact(artifactID: string) {
    this.sync();
    const value = this.artifacts.get(artifactID);
    if (!value) throw new ApiError("NOT_FOUND", 404);
    this.task(value.task);
    const e = this.execution(value.execution);
    let available = false;
    try {
      const ref = value.artifact.content;
      const directory = fs.lstatSync(path.join(this.app.store.dir, "objects"));
      const file = fs.lstatSync(path.join(this.app.store.dir, ref.path));
      available =
        /^objects\/[a-f0-9]{64}$/.test(ref.path) &&
        directory.isDirectory() &&
        !directory.isSymbolicLink() &&
        file.isFile() &&
        !file.isSymbolicLink() &&
        file.size === ref.bytes;
    } catch {
      /* Metadata reports an unavailable immutable artifact. */
    }
    return {
      ...value,
      state:
        e.retention_state === "RETIRED"
          ? "archived"
          : available
            ? "available"
            : "unavailable",
    };
  }
  private artifactView(artifactID: string) {
    const a = this.artifact(artifactID);
    return {
      id: artifactID,
      name: a.artifact.name,
      task_id: a.task,
      execution_id: a.execution,
      result_id: a.result,
      description: a.artifact.description ?? null,
      description_source: "Task model explanation / NOT_VERIFIED",
      content_version: a.artifact.content.sha256,
      bytes: String(a.artifact.content.bytes),
      media_type: a.artifact.content.media_type,
      state: a.state,
      ...currentArtifactPath(a.artifact, this.execution(a.execution)),
    };
  }
  private page<T>(
    scope: string,
    values: T[],
    q: URLSearchParams,
    keyOf?: (value: any) => PageKey,
  ) {
    const types: Record<string, string> = {
      scopes: "Scope",
      tasks: "TaskPlan",
      executions: "Execution",
      decisions: "DecisionRequest",
      authorizations: "AuthorizationRequest",
      operations: "Operation",
      notifications: "Notification",
      wakeups: "WakeTimer",
      "push-targets": "PushTarget",
      "push-dispatches": "PushDispatch",
      clients: "ClientRegistration",
      "authorization-rules": "AuthorizationRule",
      "admin/authorization-rules": "AuthorizationRule",
      "admin/programs": "ProgramRegistration",
    };
    const type = scope.includes("/executions")
      ? "Execution"
      : types[scope.split(":")[0]];
    const key =
      keyOf ??
      ((value: any) => {
        const identity = typeof value === "string" ? value : value.id;
        return [
          type ? this.app.store.firstSequence(type, identity) : 0,
          identity,
        ];
      });
    return {
      ...this.cursors.page(scope, values, q, key),
      version: String(this.app.store.sequence),
    };
  }
  async query(
    principal: OwnerPrincipal,
    path: string,
    q = new URLSearchParams(),
  ): Promise<unknown> {
    this.authorize(principal);
    if (path.startsWith("diagnostics/"))
      return diagnosticsQuery(this.app, path, q);
    if (path.startsWith("sync/")) return this.changes.query(path, q);
    this.sync();
    if (path === "task-browser" || path.startsWith("task-browser/"))
      return this.taskBrowser.query(path, q);
    const { store, host, settings, scheduler } = this.app,
      sid = host.sessionID;
    const allowed = new Set([
      "cursor",
      "limit",
      ...(path === "timeline" ? ["direction", "thinking", "streaming"] : []),
      ...(path === "timeline/around"
        ? ["message_id", "event_id", "thinking", "streaming"]
        : []),
      ...(path.startsWith("messages/") ? ["thinking", "streaming"] : []),
      ...(path === "related" ? ["scope_type", "scope_id"] : []),
      ...(path === "artifacts"
        ? ["task_id", "relative_path", "execution_id"]
        : []),
      ...(path === "tasks" ? ["scope_id"] : []),
      ...(path === "attention" ? ["view"] : []),
      ...(path === "wakeups" ? ["state"] : []),
      ...(path === "push-dispatches" ? ["state", "target_id"] : []),
      ...(/^operations\/[^/]+\/content$/.test(path) ? ["part"] : []),
      ...(path.startsWith("world/")
        ? ["subject", "predicate", "topic", "fact_id", "kind", "history"]
        : []),
    ]);
    for (const key of q.keys())
      if (!allowed.has(key) || q.getAll(key).length !== 1)
        throw new ApiError("INVALID_QUERY");
    for (const key of ["thinking", "streaming", "history"])
      if (q.has(key) && !["true", "false"].includes(q.get(key)!))
        throw new ApiError("INVALID_QUERY");
    if (
      q.has("limit") &&
      (!/^[1-9][0-9]*$/.test(q.get("limit")!) ||
        Number(q.get("limit")) > (path.startsWith("timeline") ? 200 : 100))
    )
      throw new ApiError("INVALID_LIMIT");
    const parts = path.split("/"),
      target = parts[1];
    if (path === "push-targets")
      return this.page(path, project(store.all("PushTarget")), q);
    if (parts[0] === "push-targets" && parts.length === 2)
      return project(this.app.pushes.target(target));
    if (path === "push-dispatches") {
      const state = q.get("state"),
        targetID = q.get("target_id");
      if (
        state &&
        !["PENDING", "SENDING", "DISPATCHED", "FAILED", "CANCELLED"].includes(
          state,
        )
      )
        throw new ApiError("INVALID_QUERY");
      if (targetID) this.app.pushes.target(targetID);
      return this.page(
        "push-dispatches:" + JSON.stringify([state, targetID]),
        project(
          store
            .all<import("./contracts.ts").PushDispatch>("PushDispatch")
            .filter(
              (d) =>
                (!state || d.state === state) &&
                (!targetID || d.target_id === targetID),
            ),
        ),
        q,
      );
    }
    if (parts[0] === "push-dispatches" && parts.length === 2) {
      const d = store.find("PushDispatch", target);
      if (!d) throw new ApiError("NOT_FOUND", 404);
      return project(d);
    }
    if (path === "wakeups") {
      const state = q.get("state");
      if (state !== null && !["PENDING", "FIRED", "CANCELLED"].includes(state))
        throw new ApiError("INVALID_QUERY");
      return this.page(
        "wakeups:" + (state ?? "all"),
        project(
          store
            .all<import("./contracts.ts").WakeTimer>("WakeTimer")
            .filter(
              (t) =>
                t.session_id === sid && (state === null || t.state === state),
            ),
        ),
        q,
      );
    }
    if (parts[0] === "wakeups" && parts.length === 2)
      return project(host.wakeups.get(target));
    if (path === "notifications") {
      const page = this.page(path, store.all("Notification"), q);
      return {
        ...page,
        items: page.items.map((n) =>
          this.notifications.view(
            n as import("./contracts.ts").Notification,
            2048,
          ),
        ),
      };
    }
    if (parts[0] === "notifications" && parts.length === 2)
      return this.notifications.view(store.get("Notification", target), 65536);
    if (path === "core")
      return {
        api_version: "1",
        data_domain_id: this.identity.owner_id,
        owner_id: this.identity.owner_id,
        instance_id: this.instanceID,
        session_id: sid,
        state: host.session.state,
        mode: process.env.SECRETARY_MODE ?? "fixture",
        capabilities: {
          diagnostics: {
            state: "supported",
            allowed: true,
            reason: null,
            ...diagnosticsVersion,
            alignment_capability_version: 1,
          },
          ...Object.fromEntries(
            [
              "messages",
              "wakeups",
              "push-targets",
              "push-dispatches",
              "tasks",
              "scopes",
              "memory",
              "settings",
              "artifacts",
              "attention",
              "authorizations",
              "decisions",
              "assistant_profile",
              "timeline",
              "related",
              "administration",
            ].map((name) => [
              name,
              { state: "supported", allowed: true, reason: null },
            ]),
          ),
          core: { state: "supported", allowed: true, reason: null },
          world: {
            state: this.app.world?.ready
              ? "supported"
              : "temporarily_unavailable",
            allowed: !!this.app.world?.ready,
            reason: this.app.world?.ready
              ? null
              : "WORLD_LEGACY_IMPORT_PENDING",
          },
          devices: {
            state: "not_supported",
            allowed: false,
            reason: "DEVICE_API_NOT_IMPLEMENTED",
          },
          attachments: this.attachmentCapability(),
          reliable_sync: {
            state: "supported",
            allowed: true,
            reason: null,
          },
        },
      };
    if (path === "scopes")
      return this.page(
        path,
        project(
          store
            .all<import("./contracts.ts").WorkScope>("Scope")
            .map((s) => ({ ...s, default_write: s.default_write ?? "allow" })),
        ),
        q,
      );
    if (parts[0] === "attachments" && parts.length === 2)
      return attachmentMetadata(
        store,
        store.get<import("./contracts.ts").Attachment>("Attachment", target),
      );
    if (parts[0] === "scopes" && parts.length === 2)
      return project(scheduler.scopes.get(target));
    if (path === "assistant") {
      const p = store.get<AssistantProfile>("AssistantProfile", PROFILE);
      return {
        actor_id: "assistant",
        name: p.name.trim() || "Secretary",
        revision: String(p.revision),
      };
    }
    if (parts[0] === "clients" && parts.length === 2) {
      const c = store.get<ClientRegistration>("ClientRegistration", target);
      if (c.owner_id !== this.identity.owner_id)
        throw new ApiError("NOT_FOUND", 404);
      return project(c);
    }
    if (path === "session")
      return {
        id: sid,
        state: host.session.state,
        revision: String(host.session.revision),
        recovery_error: host.session.recovery_error,
        ...sessionRecovery(host.session),
      };
    if (parts[0] === "requests" && parts.length === 2)
      return {
        receipt: this.receipt(target),
        result: store.get<ApiCommand>("ApiCommand", target).result_ref
          ? project(
              store.read(
                store.get<ApiCommand>("ApiCommand", target).result_ref!,
              ),
            )
          : null,
        resources: store
          .get<ApiCommand>("ApiCommand", target)
          .resource_ids.map((r) => {
            const v = store.find(r.type as Stored["record_type"], r.id);
            return {
              type: r.type,
              id: r.id,
              state: v && "state" in v ? v.state : null,
              revision: v ? String(v.revision) : null,
            };
          }),
      };
    if (path === "settings") return project(settings.status());
    if (path === "memory") {
      const { commitments, ...status } = host.memoryStatus();
      return project(status);
    }
    if (path === "memory/summary") {
      const cs = store.get<Consciousness>(
        "Consciousness",
        host.session.consciousness_id,
      );
      return this.page(
        path,
        cs.items.map((item) =>
          project({
            item_id: item.item_id,
            tier: item.tier,
            summary: item.summary,
            goals: item.goals,
            constraints: item.constraints,
            decisions: item.decisions,
            open_questions: item.open_questions,
            task_ids: item.task_refs,
            sources: item.source_refs.map((ref) => this.sourceView(ref)),
            updated_at: item.last_activity_at,
            state: item.state ?? "OPEN",
            revision: item.revision ?? null,
            progress: item.progress ?? "NONE",
          }),
        ),
        q,
        (item) => [item.item_id],
      );
    }
    if (path === "memory/commitments") {
      const status = host.memoryStatus();
      const page = this.page(path, status.commitments, q, (item) => [item.id]);
      return {
        ...page,
        items: page.items.map((c: any) =>
          project({
            id: c.id,
            text: c.text,
            state: c.state,
            task_ids: c.task_refs,
            resolution_event_ids: c.resolution_event_ids,
            sources: c.source_refs.map((ref: ObjectRef) =>
              this.sourceView(ref),
            ),
            source_event_ids:
              c.source_event_ids ?? c.source_batch?.source_event_ids ?? [],
            revision: c.revision ?? null,
            progress: c.progress ?? "NONE",
            last_activity_at: c.last_activity_at ?? null,
          }),
        ),
      };
    }
    if (path === "tasks") {
      const scope = q.get("scope_id");
      if (
        scope !== null &&
        scope !== "none" &&
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
          scope,
        )
      )
        throw new ApiError("INVALID_QUERY");
      const ids = [...this.taskIDs].filter(
        (id) =>
          scope === null ||
          (this.task(id).scope_id ?? null) ===
            (scope === "none" ? null : scope),
      );
      const page = this.page(path, ids, q);
      return {
        ...page,
        items: page.items.map((id) => {
          const p = this.task(id as string);
          const latestID = (this.executionIDs.get(p.id) ?? []).at(-1);
          const latest = latestID ? this.execution(latestID) : null;
          return {
            id: p.id,
            title: p.title!,
            ...scheduler.scopes.label(p.scope_id),
            ...taskModeApiView(p),
            revision: String(p.revision),
            state: p.state,
            goal: store.read<TaskProposal>(p.proposal_ref).goal,
            active_execution_ids: p.active_execution_ids,
            active_executions: p.active_execution_ids.map((executionID) => {
              const execution = this.execution(executionID);
              return {
                id: execution.id,
                state: execution.state,
                execution_round: execution.execution_round!,
              };
            }),
            latest_execution_id: latest?.id ?? null,
            latest_execution_state: latest?.state ?? null,
            latest_execution_round: latest?.execution_round ?? null,
            pending_request_count: p.pending_requests?.length ?? 0,
          };
        }),
      };
    }
    if (parts[0] === "tasks" && parts.length === 2) {
      const p = this.task(target),
        ids = this.executionIDs.get(target) ?? [],
        latest = ids.at(-1),
        e = latest ? this.execution(latest) : null;
      const baseline = store.read<TaskProposal>(p.proposal_ref),
        effective = e ? visibleProposal(store, p, e) : null;
      const view = project({
        id: p.id,
        title: p.title!,
        ...scheduler.scopes.workspaceView(p, e),
        ...taskModeApiView(p),
        revision: p.revision,
        state: p.state,
        goal: baseline.goal,
        baseline: {
          goal: baseline.goal,
          constraints: baseline.constraints,
          acceptance_criteria: baseline.acceptance_criteria,
          ...(baseline.acceptance_checks
            ? { acceptance_checks: baseline.acceptance_checks }
            : {}),
          ...taskModeApiView(baseline, p),
        },
        effective_proposal: effective
          ? {
              goal: effective.goal,
              constraints: effective.constraints,
              acceptance_criteria: effective.acceptance_criteria,
              ...(effective.acceptance_checks
                ? { acceptance_checks: effective.acceptance_checks }
                : {}),
              ...taskModeApiView(effective, p),
            }
          : null,
        latest_execution_id: latest ?? null,
        latest_state: e?.state ?? null,
        latest_execution_round: e?.execution_round ?? null,
        waiting_kind: waitingKindOf(e),
        external_session: e?.external_session ?? null,
        continuation: scheduler.continuationStatus(p.id, latest, sid),
        pending_requests: (p.pending_requests ?? [])
          .slice(0, 100)
          .map((r) => ({ request_id: r.request_id, due_at: r.due_at })),
        pending_request_count: p.pending_requests?.length ?? 0,
        ...this.result(p, e),
      });
      if (!fitResults(view)) throw new ApiError("RESPONSE_TOO_LARGE", 503);
      return view;
    }
    if (parts[0] === "tasks" && parts[2] === "requests" && parts.length === 3) {
      const p = this.task(target),
        page = this.page(path, p.pending_requests ?? [], q, (r) => [
          r.request_id,
        ]);
      return {
        ...page,
        items: page.items.map((r: any) => {
          const p = store.read<TaskProposal>(r.proposal_ref);
          return {
            request_id: r.request_id,
            due_at: r.due_at,
            goal: p.goal,
            constraints: p.constraints,
            acceptance_criteria: p.acceptance_criteria,
            ...(p.acceptance_checks
              ? { acceptance_checks: p.acceptance_checks }
              : {}),
          };
        }),
      };
    }
    if (
      parts[0] === "tasks" &&
      parts[2] === "executions" &&
      parts.length === 3
    ) {
      this.task(target);
      const ids = this.executionIDs.get(target) ?? [];
      const page = this.page(path, ids, q);
      const budget = observationBudget();
      const items = page.items.map((id) =>
        this.executionView(id as string, budget),
      );
      let data = { ...page, items };
      while (!fitResults(data)) {
        if (data.items.length <= 1)
          throw new ApiError("RESPONSE_TOO_LARGE", 503);
        const limit = Math.floor(data.items.length / 2);
        const shorter = new URLSearchParams(q);
        shorter.set("limit", String(limit));
        data = {
          ...this.page(path, ids, shorter),
          items: items.slice(0, limit),
        };
      }
      return data;
    }
    if (parts[0] === "task-requests" && parts.length === 2) {
      const r = scheduler.requestStatus(target);
      if (!r) throw new ApiError("NOT_FOUND", 404);
      this.task(r.task_id);
      const proposal = store.read<TaskProposal>(r.proposal_ref);
      return project({
        ...r,
        scope_id: proposal.scope_id ?? null,
        goal: proposal.goal,
        constraints: proposal.constraints,
        acceptance_criteria: proposal.acceptance_criteria,
        ...(proposal.acceptance_checks
          ? { acceptance_checks: proposal.acceptance_checks }
          : {}),
      });
    }
    if (parts[0] === "executions" && parts.length === 2) {
      const view = this.executionView(target);
      if (!fitResults(view)) throw new ApiError("RESPONSE_TOO_LARGE", 503);
      return view;
    }
    if (path === "decisions")
      return this.page(
        path,
        store
          .all<DecisionRequest>("DecisionRequest")
          .filter((d) => {
            try {
              this.decision(d.id);
              return true;
            } catch {
              return false;
            }
          })
          .map((d) => project({ ...d, kind: decisionKindOf(d) })),
        q,
      );
    if (parts[0] === "decisions" && parts.length === 2) {
      const d = this.decision(target);
      return project({ ...d, kind: decisionKindOf(d) });
    }
    if (path === "authorizations")
      return this.page(
        path,
        store
          .all<AuthorizationRequest>("AuthorizationRequest")
          .filter((a) => {
            try {
              this.authorization(a.id);
              return true;
            } catch {
              return false;
            }
          })
          .map((a) => project(a)),
        q,
      );
    if (parts[0] === "authorizations" && parts.length === 2) {
      const a = this.authorization(target);
      return project({
        ...a,
        display: {
          ...(store.read(a.display_ref) as object),
          ...(a.action.action === "world.change"
            ? {
                world_preview: (() => {
                  try {
                    return this.app.world!.preview(
                      store.read(a.action.parameters_ref),
                      a.scope,
                    );
                  } catch (e) {
                    return { error: String(e), preview_at: now() };
                  }
                })(),
              }
            : {}),
        },
        guidance_warning:
          a.scope.execution_id &&
          guidanceFor(store).obsolete(store.get("Operation", a.operation_id))
            .length
            ? "Newer guidance is pending: approval retires the obsolete operation and replans; denial fails the execution."
            : null,
        remember_context: this.app.authorization.rememberContext(
          store.get("Operation", a.operation_id),
        ),
      });
    }
    if (parts[0] === "failures" && parts.length === 2)
      return failuresFor(store).view(
        target,
        host.sessionID,
        this.app.scheduler,
      );
    if (path === "attention") {
      if (q.has("view")) {
        if (q.get("view") !== "master") throw new ApiError("INVALID_QUERY");
        return this.masterAttention.query(q);
      }
      const asOf = now();
      const approvals = store
        .all<AuthorizationRequest>("AuthorizationRequest")
        .filter((a) => applicableAuthorization(a, asOf));
      const decisions = store
        .all<DecisionRequest>("DecisionRequest")
        .filter((d) =>
          applicableDecision(d, () => this.execution(d.execution_id), asOf),
        );
      const deadlines = [
        ...approvals.map((a) => a.expires_at),
        ...decisions.map((d) => d.deadline),
      ]
        .filter((d): d is string => !!d)
        .sort();
      const items = [
        ...approvals.map((a) => ({
          type: "authorization",
          id: a.id,
          revision: String(a.revision),
          expires_at: a.expires_at,
        })),
        ...decisions.map((d) => ({
          type: "decision",
          id: d.id,
          revision: String(d.revision),
          expires_at: d.deadline,
        })),
      ];
      return {
        ...this.page(path, items, q, (item) => [item.type, item.id]),
        version: fingerprint(items),
        counts: {
          authorizations: approvals.length,
          decisions: decisions.length,
        },
        as_of: asOf,
        valid_until: deadlines[0] ?? null,
        session_id: sid,
      };
    }
    if (path === "artifacts") {
      const task = q.get("task_id"),
        execution = q.get("execution_id"),
        relative = q.get("relative_path");
      if (task) this.task(task);
      if (execution) this.execution(execution);
      let key: string | null = null;
      try {
        if (relative !== null)
          key = canonicalArtifactPath(relative).normalize("NFC");
      } catch {
        throw new ApiError("INVALID_ARTIFACT_PATH");
      }
      const ids = [
        ...(key !== null
          ? (this.artifactPaths.get(key) ?? [])
          : this.artifacts.keys()),
      ].filter((id) => {
        const a = this.artifacts.get(id)!;
        if (
          (task && a.task !== task) ||
          (execution && a.execution !== execution)
        )
          return false;
        try {
          this.task(a.task);
          return true;
        } catch {
          return false;
        }
      });
      // Filter and page metadata before any CAS/current-file observations.
      const page = this.page(
        `${path}:${JSON.stringify([sid, task, execution, key])}`,
        ids,
        q,
        (id) => [id],
      );
      return { ...page, items: page.items.map((id) => this.artifactView(id)) };
    }
    if (
      parts[0] === "messages" &&
      parts[2] === "artifacts" &&
      parts.length === 3
    ) {
      timelineFor(this.app).messageRevision(sid, target); // ownership / visible-message check
      const event = messageDisplaysFor(store).eventFor(target);
      const entries = deliveriesFor(store).forEvent(event)?.artifacts ?? [];
      const scope = `delivery:${sid}:${target}`;
      let start = q.has("cursor")
        ? this.cursors.decode<number>(scope, q.get("cursor")!)
        : 0;
      if (!Number.isSafeInteger(start) || start < 0 || start > entries.length)
        throw new ApiError("CURSOR_EXPIRED", 409);
      const limit = Number(q.get("limit") ?? 20);
      if (limit > 20) throw new ApiError("INVALID_LIMIT");
      const items: ReturnType<ApplicationService["artifactView"]>[] = [];
      let bytes = 4096;
      for (; start < entries.length && items.length < limit; start++) {
        const ref = entries[start],
          a = this.artifactView(ref.artifact_id);
        if (
          a.task_id !== ref.task_id ||
          a.execution_id !== ref.execution_id ||
          a.result_id !== ref.result_id
        )
          throw Error("DELIVERY_REFERENCE_MISMATCH");
        const n = Buffer.byteLength(JSON.stringify(a)) + 1;
        if (bytes + n > 128 * 1024) {
          if (!items.length)
            throw new ApiError("ARTIFACT_METADATA_TOO_LARGE", 413);
          break;
        }
        items.push(a);
        bytes += n;
      }
      return {
        items,
        total: entries.length,
        next_cursor:
          start < entries.length ? this.cursors.encode(scope, start) : null,
        version: String(store.sequence),
      };
    }
    if (parts[0] === "guidance" && parts.length === 2) {
      const g = store.get<import("./contracts.ts").Guidance>(
        "Guidance",
        target,
      );
      this.execution(g.execution_id);
      return project(guidanceFor(store).view(g));
    }
    if (
      parts[0] === "executions" &&
      parts[2] === "guidance" &&
      parts.length === 3
    ) {
      this.execution(target);
      const scope = "guidance:" + target;
      const after = q.get("cursor")
        ? this.cursors.decode<number>(scope, q.get("cursor")!)
        : 0;
      const limit = Number(q.get("limit") ?? 20);
      if (!Number.isInteger(limit) || limit < 1 || limit > 100)
        throw new ApiError("INVALID_LIMIT");
      const all = guidanceFor(store)
        .list(target)
        .filter((g) => g.sequence > after);
      const selected = all.slice(0, limit);
      return {
        items: selected.map((g) => project(guidanceFor(store).view(g))),
        next_cursor:
          all.length > selected.length
            ? this.cursors.encode(scope, selected.at(-1)!.sequence)
            : null,
        version: String(store.sequence),
      };
    }
    if (parts[0] === "artifacts" && parts.length === 2)
      return this.artifactView(target);
    if (path === "related") {
      const scope = q.get("scope_type") ?? "session",
        value = q.get("scope_id") ?? sid;
      let tasks: string[] = [];
      if (scope === "session" && value === sid)
        tasks = [...this.taskIDs].filter((id) => {
          try {
            this.task(id);
            return true;
          } catch {
            return false;
          }
        });
      else if (scope === "task") {
        this.task(value);
        tasks = [value];
      } else if (scope === "event" || scope === "message") {
        const event = this.events.get(
          messageDisplaysFor(this.app.store).eventFor(value) ?? value,
        );
        if (!event) throw new ApiError("NOT_FOUND", 404);
        if (event.session_id !== sid && !event.task_id)
          throw new ApiError("NOT_FOUND", 404);
        if (event.task_id) {
          this.task(event.task_id);
          tasks = [event.task_id];
        }
      } else throw new ApiError("INVALID_SCOPE");
      return this.page(
        path + ":" + scope + ":" + value,
        [
          ...tasks.map((id) => ({ type: "task", id, basis: "recorded_scope" })),
          ...[...this.artifacts]
            .filter(([, a]) => tasks.includes(a.task))
            .map(([id]) => ({ type: "artifact", id, basis: "task_result" })),
        ],
        q,
        (item) => [item.type, item.id],
      );
    }
    if (path === "timeline" || path === "timeline/around")
      return this.timeline(path, q);
    if (parts[0] === "messages" && parts[2] === "content" && parts.length === 3)
      return this.fragment(target, q);
    if (parts[0] === "activities" && parts.length === 2) {
      const history = activityHistoryFor(store);
      const a =
        history
          .live(this.app.activitySnapshot())
          .find((a) => a.id === target && history.sessionFor(a) === sid) ??
        history.selected(sid, [target])[0];
      if (!a) throw new ApiError("NOT_FOUND", 404);
      return project(a);
    }
    if (parts[0] === "world") {
      const world = this.app.world;
      if (!world) throw new ApiError("WORLD_UNAVAILABLE", 503);
      if (path === "world/pending")
        return this.page(path, world.allPendingBatches(), q, (item) => [
          item.batch_id,
        ]);
      if (path === "world/batches")
        return this.page(path, world.listBatches(), q, (item) => [
          item.created_at,
          item.batch_id,
        ]);
      if (parts[1] === "batches" && parts.length === 3)
        return this.app.world!.batch(parts[2], sid);
      if (path === "world/catalog") {
        const kind = q.get("kind") ?? "entities",
          scope = path + ":" + kind;
        const page = await world.catalogPage(
          kind,
          q.get("cursor")
            ? this.cursors.decode<string>(scope, q.get("cursor")!)
            : undefined,
          Number(q.get("limit") ?? 30),
        );
        return {
          ...project(page),
          next_cursor: page.next_cursor
            ? this.cursors.encode(scope, page.next_cursor)
            : null,
        };
      }
      if (path === "world/facts") {
        const scope =
          path +
          ":" +
          fingerprint([
            q.get("subject"),
            q.get("predicate"),
            q.get("history"),
            q.get("topic"),
            q.get("fact_id"),
          ]);
        const page = await world.browse({
          subject: q.get("subject") ?? undefined,
          predicate: q.get("predicate") ?? undefined,
          topic: q.get("topic") ?? undefined,
          fact_id: q.get("fact_id") ?? undefined,
          history: q.get("history") === "true",
          cursor: q.get("cursor")
            ? this.cursors.decode<string>(scope, q.get("cursor")!)
            : undefined,
          limit: Number(q.get("limit") ?? 30),
        });
        return {
          items: project(page.rows),
          next_cursor: page.next_cursor
            ? this.cursors.encode(scope, page.next_cursor)
            : null,
        };
      }
    }
    if (path === "operations") {
      const values = store
        .all<import("./contracts.ts").Operation>("Operation")
        .filter((op) => {
          try {
            this.operation(op.id);
            return true;
          } catch (error) {
            if (error instanceof ApiError && error.status === 404) return false;
            throw error;
          }
        });
      const page = this.page(path, values, q);
      const items = [];
      for (const op of page.items)
        items.push(await this.operationView(op, false));
      return { ...page, items };
    }
    if (
      parts[0] === "operations" &&
      parts[2] === "content" &&
      parts.length === 3
    ) {
      const op = this.operation(target);
      const part = q.get("part");
      if (!operationParts.includes(part as OperationPart) || q.has("limit"))
        throw new ApiError("INVALID_QUERY");
      return this.operationDisplay.text(
        op,
        part as OperationPart,
        q.get("cursor"),
        32768,
      );
    }
    if (parts[0] === "operations" && parts.length === 2)
      return this.operationView(this.operation(target), true);
    if (path === "admin/programs")
      return this.page(path, project(store.all("ProgramRegistration")), q);
    if (
      path === "admin/authorization-rules" ||
      path === "authorization-rules"
    ) {
      const view = this.app.authorization.rulesView();
      return {
        ...this.page(path, project(view.items), q),
        builtin_policies: view.builtin_policies,
      };
    }
    throw new ApiError("NOT_FOUND", 404);
  }
  private operation(operationID: string) {
    const op = this.app.store.get<import("./contracts.ts").Operation>(
      "Operation",
      operationID,
    );
    if (op.scope.execution_id) this.execution(op.scope.execution_id);
    else if (op.scope.task_id) this.task(op.scope.task_id);
    else if (
      op.scope.session_id &&
      op.scope.session_id !== this.app.host.sessionID
    )
      throw new ApiError("NOT_FOUND", 404);
    return op;
  }
  private async operationView(
    op: import("./contracts.ts").Operation,
    detail: boolean,
  ) {
    const { process: control, ...fields } = op;
    const display = this.operationDisplay;
    const value = project({
      ...fields,
      scope_id: op.scope.execution_id
        ? (this.execution(op.scope.execution_id).scope_id ?? null)
        : null,
      process_state: control?.state ?? null,
      resolution: await display.resolution(op, !detail),
    });
    if (!detail) return value;
    const initial = await display.view(op);
    let divisor = 1;
    do {
      value.display =
        divisor === 1 ? initial : display.shrink(op, initial, divisor);
      if (
        Buffer.byteLength(JSON.stringify({ api_version: "1", data: value })) <=
        256 * 1024
      )
        return value;
      divisor *= 2;
    } while (divisor <= 16);
    throw new ApiError("RESPONSE_TOO_LARGE", 503);
  }
  private sourceView(ref: ObjectRef) {
    return { ...project(ref), event_ids: [], locator_state: "unavailable" };
  }
  private result(
    plan: TaskPlan,
    e: Execution | null,
    budget = observationBudget(),
  ) {
    if (!e) return { result: null };
    const { result: r, verification_blockers } = observeResult(
      this.app.store,
      plan,
      e,
      budget,
    );
    if (!r)
      return {
        result: null,
        ...(verification_blockers.length ? { verification_blockers } : {}),
      };
    return {
      result: {
        id: r.id,
        ...this.app.scheduler.scopes.workspaceView(plan, e),
        ...(r.criterion_results
          ? { criterion_results: r.criterion_results }
          : {
              criterion_results_unavailable_reason:
                r.criterion_results_unavailable_reason,
            }),
        revision: String(r.revision),
        outcome: r.outcome,
        summary: r.summary,
        limitations: r.limitations,
        artifact_ids: r.artifacts.map((a) => a.artifact_id),
        needs_action: r.needs_action,
        verified_by: r.verified_by,
        observed_at: r.observed_at,
      },
    };
  }
  private executionView(executionID: string, budget = observationBudget()) {
    const e = this.execution(executionID);
    const plan = this.task(e.task_id);
    const observation = this.result(plan, e, budget);
    return project({
      id: e.id,
      revision: e.revision,
      task_id: e.task_id,
      title: plan.title!,
      execution_round: e.execution_round!,
      ...this.app.scheduler.scopes.workspaceView(plan, e),
      ...taskModeApiView(e, plan),
      condition_results: e.condition_results,
      state: e.state,
      waiting_kind: waitingKindOf(e),
      external_session: e.external_session ?? null,
      retention_state: e.retention_state,
      failure:
        e.state === "FAILED" && e.retention_state !== "RETIRED"
          ? this.masterAttention.failure(e)
          : null,
      last_activity_at: e.last_activity_at,
      waiting_request_ids: e.waiting_request_ids,
      unknown_operation_ids: e.unknown_operation_ids,
      cancel_requested: e.cancel_requested,
      ...observation,
    });
  }
  private timeline(path: string, q: URLSearchParams) {
    const t = timelineFor(this.app),
      thinking = q.get("thinking") === "true",
      streaming = q.get("streaming") === "true",
      scope =
        "timeline:" +
        this.app.host.sessionID +
        ":" +
        thinking +
        ":" +
        streaming;
    let locate: string | undefined;
    if (path.endsWith("/around")) {
      const message = q.get("message_id"),
        event = q.get("event_id");
      if (!!message === !!event) throw new ApiError("INVALID_LOCATOR");
      locate =
        message ??
        messageDisplaysFor(this.app.store).forEvent(event!)?.id ??
        event!;
    }
    const result = t.query(this.app.host.sessionID, {
      thinking,
      streaming,
      limit: Number(q.get("limit") ?? 30),
      cursor: q.get("cursor")
        ? this.cursors.decode<string>(scope, q.get("cursor")!)
        : undefined,
      direction: q.get("direction") ?? undefined,
      locate,
    });
    return {
      items: result.items.map((v: any) =>
        this.messageView(v, thinking, streaming),
      ),
      version: String(result.revision),
      generation: result.generation,
      before:
        "before" in result && result.before
          ? this.cursors.encode(scope, result.before)
          : null,
      after:
        "after" in result && result.after
          ? this.cursors.encode(scope, result.after)
          : null,
    };
  }
  private attachmentCapability() {
    let reason: string | null = null;
    try {
      visionProfile(this.app.host.model);
    } catch (error) {
      reason = (error as Error).message;
    }
    const limits = attachmentLimits(),
      usage = this.attachmentImports.usage();
    return {
      state: "supported",
      allowed: reason === null,
      reason,
      formats: ["image/png", "image/jpeg"],
      limits: Object.fromEntries(
        Object.entries(limits).map(([k, v]) => [
          k,
          k.endsWith("bytes") ? String(v) : v,
        ]),
      ),
      import_allowed:
        usage.import_count < limits.import_count &&
        usage.reserved_bytes < limits.reserved_bytes,
      reserved_bytes: String(usage.reserved_bytes),
      import_count: usage.import_count,
      residency_policy: "attachment-residency-v1",
      handled_image_loops: 0,
    };
  }
  private messageView(item: any, thinking = false, streaming = false) {
    if (item.kind !== "message")
      return project({
        id: item.id,
        kind: item.kind,
        revision: item.revision,
        activity: item.activity,
      });
    const offset = item.textOffset + item.text.length,
      thinkingOffset = item.thinkingOffset + (item.thinking?.length ?? 0);
    return {
      id: item.id,
      kind: "message",
      revision: String(item.revision),
      role: item.role === "secretary" ? "assistant" : item.role,
      at: item.at,
      text: item.text,
      ...(thinking ? { thinking: item.thinking } : {}),
      ...(item.thinking_preview
        ? { thinking_preview: item.thinking_preview }
        : {}),
      call_id: item.call_id ?? null,
      persistence: item.persistence,
      ...Object.fromEntries(
        [
          "source_kind",
          "source_event_id",
          "outcome",
          "request_id",
          "task_id",
          "execution_id",
          "result_id",
          "decision_request_id",
          "notification_id",
          "preview_availability",
          "input_id",
          "input_revision",
          "input_state",
          "attachments",
          "withdrawn",
          "delivery_count",
          "delivery_cursor",
        ]
          .filter((k) => item[k] !== undefined)
          .map((k) => [k, item[k]]),
      ),
      ...(item.preview_status ? { preview_status: item.preview_status } : {}),
      ...(item.truncated !== undefined ? { truncated: !!item.truncated } : {}),
      incomplete: !!item.incomplete,
      next_cursor:
        offset < item.textLength ||
        (thinking && thinkingOffset < item.thinkingLength)
          ? this.cursors.encode(
              "body:" + item.id + ":" + thinking + ":" + streaming,
              { offset, thinkingOffset, version: item.revision },
            )
          : null,
    };
  }
  private fragment(messageID: string, q: URLSearchParams) {
    const thinking = q.get("thinking") === "true",
      streaming = q.get("streaming") === "true";
    const cursor = q.get("cursor"),
      saved = cursor
        ? this.cursors.decode<{
            offset: number;
            thinkingOffset: number;
            version: number;
          }>("body:" + messageID + ":" + thinking + ":" + streaming, cursor)
        : null;
    const timeline = timelineFor(this.app);
    if (
      saved &&
      saved.version !==
        timeline.messageRevision(this.app.host.sessionID, messageID)
    )
      throw new ApiError("CURSOR_EXPIRED", 409);
    const result = timeline.query(this.app.host.sessionID, {
      thinking,
      streaming,
      fragment: messageID,
      textOffset: saved?.offset ?? 0,
      thinkingOffset: saved?.thinkingOffset ?? 0,
    });
    const item = result.items[0];
    return this.messageView(item, thinking, streaming);
  }
  async close() {
    this.closed = true;
    await this.attachmentImports.close();
    await Promise.all(this.running);
  }
}
