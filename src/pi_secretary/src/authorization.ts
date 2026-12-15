import { isDeepStrictEqual } from "node:util";
import {
  isRfcAction,
  boundRfcRequest,
  freshRfcRequest,
} from "./rfc-execution.ts";
import {
  authorizationFeedback,
  authorizationActionable,
} from "./task-feedback.ts";
import { guidanceFor } from "./guidance.ts";
import fs from "node:fs";
import path from "node:path";
import { Scopes, relativePath } from "./scopes.ts";
import {
  readonlyShell,
  simpleCommand,
  type ShellExecution,
} from "./shell-policy.ts";
import {
  Store,
  base,
  id,
  now,
  hash,
  revise,
  next,
  shape,
  type Stored,
} from "./store.ts";
import type {
  Operation,
  AuthorizationRequest,
  AuthorizationRule,
  ProgramRegistration,
  Scope,
  ApprovalCommand,
  Execution,
  TaskPlan,
  WorldAdmission,
} from "./contracts.ts";
import { effectiveTaskMode } from "./task-mode.ts";
import {
  WORLD_AUTO_RULE_ID,
  WORLD_THIRD_PARTY_ACTION,
  validThirdPartyConstraints,
} from "./world-admission.ts";

export class Authorization {
  constructor(readonly store: Store) {}
  prepare(
    scope: Scope,
    action: string,
    resource: string,
    params: unknown,
    intent = id(),
    expectedResourceRevision: string | null = null,
  ): Operation {
    const ref = this.store.put(params);
    let retryOf: string | null = null;
    let existing = this.store
      .all<Operation>("Operation")
      .find((o) => o.action.intent_id === intent);
    while (existing) {
      if (
        (isRfcAction(action) && !isDeepStrictEqual(scope, existing.scope)) ||
        (existing.action.parameters_hash !== ref.sha256 &&
          !(
            action === "shell.run" &&
            retryable(existing) &&
            sameShellInput(
              this.store.read(existing.action.parameters_ref),
              params,
            )
          )) ||
        existing.action.action !== action ||
        existing.action.resource !== resource
      )
        throw Error("INTENT_CONFLICT");
      if (!retryable(existing)) return existing;
      retryOf = existing.id;
      intent = idForRetry(intent, existing.id);
      existing = this.store
        .all<Operation>("Operation")
        .find((o) => o.action.intent_id === intent);
    }
    if (
      this.store
        .all<Operation>("Operation")
        .some(
          (o) =>
            o.state === "RESULT_UNKNOWN" &&
            (["shell.run", "program.run"].includes(action) && scope.execution_id
              ? ["shell.run", "program.run"].includes(o.action.action) &&
                o.scope.execution_id === scope.execution_id
              : o.action.action === action && o.action.resource === resource),
        )
    )
      throw Error(
        "RELATED_EFFECT_UNKNOWN: verify before creating another operation",
      );
    const op: Operation = {
      schema_version: 1,
      record_type: "Operation",
      ...base(),
      scope,
      state: "PREPARED",
      action: {
        action,
        resource,
        parameters_ref: ref,
        parameters_hash: ref.sha256,
        expected_resource_revision: expectedResourceRevision,
        intent_id: intent,
      },
      authorization_id: null,
      rule_id: null,
      rule_revision: null,
      owner_epoch: this.store.epoch,
      attempt_id: scope.execution_id
        ? this.store.get<Execution>("Execution", scope.execution_id).attempt_id
        : null,
      retry_of: retryOf,
      ...(scope.execution_id &&
      guidanceFor(this.store).currentCall(scope.execution_id)
        ? {
            generating_call_id: guidanceFor(this.store).currentCall(
              scope.execution_id,
            )!,
          }
        : {}),
      receipt: null,
      effect: "NOT_STARTED",
      error: null,
    };
    if (isRfcAction(action)) freshRfcRequest(this.store, op);
    const prepared = this.store.event("operation.prepared", op, scope);
    const rule = ["world.change", "scope.import"].includes(action)
      ? undefined
      : this.match(op);
    if (rule) {
      const ready: Operation = {
        ...op,
        state: "AUTHORIZED",
        rule_id: rule.id,
        rule_revision: rule.revision,
      };
      this.store.commit([ready], [prepared]);
      return ready;
    }
    const { auth, notification } = this.buildAuthorizationRequest(op, params);
    const waiting: Operation = {
      ...op,
      state: "WAIT_AUTH",
      authorization_id: auth.id,
    };
    this.store.commit(
      [waiting, auth, ...(notification?.fresh ? [notification.record] : [])],
      [prepared, this.store.event("authorization.requested", auth, scope)],
    );
    return waiting;
  }
  prepareWorld(
    scope: Scope,
    batch: { batch_id: string },
    admission: WorldAdmission,
  ): Operation {
    const ref = this.store.put(batch);
    const resource = "world/batch/" + batch.batch_id;
    const existing = this.store
      .all<Operation>("Operation")
      .find((o) => o.action.intent_id === batch.batch_id);
    if (existing) {
      if (
        existing.action.parameters_hash !== ref.sha256 ||
        existing.action.action !== "world.change" ||
        existing.action.resource !== resource
      )
        throw Error("INTENT_CONFLICT");
      return existing;
    }
    const op: Operation = {
      schema_version: 1,
      record_type: "Operation",
      ...base(),
      scope,
      state: "PREPARED",
      action: {
        action: "world.change",
        resource,
        parameters_ref: ref,
        parameters_hash: ref.sha256,
        expected_resource_revision: null,
        intent_id: batch.batch_id,
      },
      authorization_id: null,
      rule_id: null,
      rule_revision: null,
      owner_epoch: this.store.epoch,
      attempt_id: null,
      retry_of: null,
      receipt: null,
      effect: "NOT_STARTED",
      error: null,
      world_admission: admission,
    };
    const prepared = this.store.event("operation.prepared", op, scope);
    if (admission.mode === "AUTO_POLICY") {
      const ready: Operation = {
        ...op,
        state: "AUTHORIZED",
        rule_id: WORLD_AUTO_RULE_ID,
        rule_revision: 1,
      };
      this.store.commit([ready], [prepared]);
      return ready;
    }
    const { auth, notification } = this.buildAuthorizationRequest(op, batch);
    const waiting: Operation = {
      ...op,
      state: "WAIT_AUTH",
      authorization_id: auth.id,
    };
    this.store.commit(
      [waiting, auth, ...(notification?.fresh ? [notification.record] : [])],
      [prepared, this.store.event("authorization.requested", auth, scope)],
    );
    return waiting;
  }
  private buildAuthorizationRequest(op: Operation, params: unknown) {
    const scope = op.scope;
    const action = op.action.action;
    const display = this.store.put({
      scope,
      action: op.action,
      parameters: params,
      ...(action === "scope.import"
        ? {
            evidence: (
              params as { source_event_ids: string[] }
            ).source_event_ids.map((event_id) => {
              const event = this.store.eventById(event_id)!;
              const input = this.store.read<import("./contracts.ts").Input>(
                event.payload,
              );
              const text = this.store.bytes(input.payload).toString();
              return {
                event_id,
                quote: Array.from(text).slice(0, 2000).join(""),
                truncated: Array.from(text).length > 2000,
              };
            }),
          }
        : {}),
    });
    const auth: AuthorizationRequest = {
      schema_version: 1,
      record_type: "AuthorizationRequest",
      ...base(),
      state: "PENDING",
      operation_id: op.id,
      action: op.action,
      scope,
      display_ref: display,
      display_hash: display.sha256,
      expires_at: ["world.change", "scope.import"].includes(action)
        ? new Date(Date.now() + 86400000).toISOString()
        : null,
      decision_id: null,
      decided_at: null,
      decided_by: null,
      consumed_at: null,
    };
    const notification = authorizationFeedback(this.store, auth);
    return { auth, notification };
  }
  private demoteToWaitAuth(op: Operation) {
    const params = this.store.read(op.action.parameters_ref);
    const { auth, notification } = this.buildAuthorizationRequest(op, params);
    const waiting = revise(op, {
      state: "WAIT_AUTH",
      authorization_id: auth.id,
      rule_id: null,
      rule_revision: null,
    });
    this.store.commit(
      [waiting, auth, ...(notification?.fresh ? [notification.record] : [])],
      [this.store.event("authorization.requested", auth, op.scope)],
    );
    return auth;
  }
  private taskModeForScope(scope: Scope) {
    const execution = scope.execution_id
      ? this.store.find<Execution>("Execution", scope.execution_id)
      : undefined;
    const taskID = execution?.task_id ?? scope.task_id;
    if (!taskID && !execution) return null;
    const plan = taskID
      ? this.store.find<TaskPlan>("TaskPlan", taskID)
      : undefined;
    return effectiveTaskMode(plan, execution);
  }
  root(op: Operation) {
    if (!op.scope.execution_id) throw Error("EXECUTION_REQUIRED");
    const e = this.store.get<Execution>("Execution", op.scope.execution_id);
    return new Scopes(this.store).rootFor(
      e,
      path.join(this.store.dir, "workspaces", e.task_id, "work"),
    );
  }
  private createRule(
    action: string,
    resource: string,
    constraints: unknown,
    expiresAt: string | null = null,
    validFrom = now(),
  ) {
    if (
      ![
        "file.write",
        "shell.run",
        "program.run",
        "rfc.search",
        "rfc.read",
        "world.change",
        WORLD_THIRD_PARTY_ACTION,
        "scope.import",
      ].includes(action)
    )
      throw Error("UNREGISTERED_ACTION");
    if (
      !Number.isFinite(Date.parse(validFrom)) ||
      (expiresAt !== null &&
        (!Number.isFinite(Date.parse(expiresAt)) ||
          Date.parse(expiresAt) <= Math.max(Date.now(), Date.parse(validFrom))))
    )
      throw Error("INVALID_RULE_TIME");
    if (["world.change", "scope.import"].includes(action))
      throw Error("EXPLICIT_APPROVAL_REQUIRED");
    const c = constraints as RuleConstraints;
    if (!c || !this.validConstraints(action, c))
      throw Error("INVALID_RULE_CONSTRAINTS");
    if (
      ["file-prefix", "command-prefix"].includes(c.kind ?? "") &&
      !path.isAbsolute(resource)
    )
      throw Error("INVALID_PATH");
    const r: AuthorizationRule = {
      schema_version: 1,
      record_type: "AuthorizationRule",
      ...base(),
      state: "ENABLED",
      actions: [action],
      resource_prefixes: [resource],
      parameter_constraints: this.store.put(c),
      valid_from: validFrom,
      expires_at: expiresAt,
      created_by: "MASTER_UI",
      confirmation_ref: this.store.put({
        action,
        resource,
        constraints: c,
        confirmed_at: now(),
      }),
    };
    return r;
  }
  private validConstraints(action: string, c: RuleConstraints) {
    if (!c || typeof c !== "object" || Array.isArray(c)) return false;
    if (action === WORLD_THIRD_PARTY_ACTION)
      return validThirdPartyConstraints(c);
    if (
      Object.keys(c).length === 1 &&
      typeof c.parameter_hash === "string" &&
      /^[a-f0-9]{64}$/.test(c.parameter_hash)
    )
      return true;
    if (action === "file.write" && c.kind === "file-prefix")
      return Object.keys(c).length === 1;
    if (action === "shell.run" && c.kind === "command-prefix")
      return (
        Object.keys(c).length === 2 &&
        Array.isArray(c.command_prefix) &&
        c.command_prefix.length > 0 &&
        c.command_prefix.every((t) => typeof t === "string" && t.length > 0)
      );
    return (
      action === "program.run" &&
      c.kind === "program" &&
      typeof c.program_id === "string" &&
      Object.keys(c).length === 2
    );
  }
  rule(
    action: string,
    resource: string,
    parameters: unknown,
    constraints?: unknown,
    expiresAt: string | null = null,
    validFrom?: string,
  ) {
    const r = this.createRule(
      action,
      resource,
      constraints ?? { parameter_hash: this.store.put(parameters).sha256 },
      expiresAt,
      validFrom,
    );
    this.store.commit(
      [r],
      [
        this.store.event(
          "authorization.rule_confirmed",
          r,
          undefined,
          "MASTER_UI",
        ),
      ],
    );
    return r;
  }
  private matches(r: AuthorizationRule, op: Operation) {
    if (
      r.state !== "ENABLED" ||
      !r.actions.includes(op.action.action) ||
      (isRfcAction(op.action.action) &&
        !r.resource_prefixes.includes(op.action.resource)) ||
      Date.parse(r.valid_from) > Date.now() ||
      (r.expires_at && Date.parse(r.expires_at) <= Date.now()) ||
      !r.resource_prefixes.some(
        (p) =>
          op.action.resource === p ||
          op.action.resource.startsWith(p.endsWith("/") ? p : p + "/"),
      )
    )
      return false;
    const c = this.store.read<RuleConstraints>(r.parameter_constraints);
    if (!this.validConstraints(op.action.action, c)) return false;
    if (c.parameter_hash) return c.parameter_hash === op.action.parameters_hash;
    const params = this.store.read<{
      command?: string;
      program_id?: string;
      cwd?: string;
    }>(op.action.parameters_ref);
    if (c.kind === "file-prefix") return true;
    if (c.kind === "program") return c.program_id === params.program_id;
    const argv = simpleCommand(params.command ?? "", true);
    return (
      !!argv &&
      params.cwd === op.action.resource &&
      c.command_prefix!.every((t, i) => argv[i] === t)
    );
  }
  builtin(op: Operation): { id: string; revision: number } | undefined {
    if (["world.change", "scope.import"].includes(op.action.action))
      return undefined;
    try {
      const mode = this.taskModeForScope(op.scope);
      if (mode?.task_mode === "strict") return undefined;
      if (isRfcAction(op.action.action)) {
        boundRfcRequest(this.store, op);
        return { id: "builtin:task-default-rfc", revision: 1 };
      }
      const root = this.root(op);
      const params = this.store.read<{
        path?: string;
        command?: string;
        cwd?: string;
        execution?: ShellExecution;
        program_id?: string;
        revision?: number;
        code_digest?: string;
      }>(op.action.parameters_ref);
      if (
        op.action.action === "file.write" &&
        params.path &&
        relativePath(root, params.path) === op.action.resource
      ) {
        const e = this.store.get<Execution>(
          "Execution",
          op.scope.execution_id!,
        );
        const scope = e.scope_id
          ? new Scopes(this.store).get(e.scope_id)
          : null;
        if (
          e.workspace_binding?.kind !== "DIRECTORY" ||
          (scope?.default_write ?? "allow") === "allow"
        )
          return { id: "builtin:workspace-write", revision: 1 };
      }
      if (
        op.action.action === "shell.run" &&
        params.cwd === root &&
        op.action.resource === root
      ) {
        if (params.execution) {
          const execution = readonlyShell(root, params.command ?? "");
          if (
            execution &&
            JSON.stringify(execution) === JSON.stringify(params.execution)
          )
            return { id: "builtin:readonly-shell", revision: 1 };
        }
        if (typeof params.command === "string" && params.command.trim())
          return { id: "builtin:task-default-shell", revision: 1 };
      }
      if (
        op.action.action === "program.run" &&
        typeof params.program_id === "string" &&
        op.action.resource === params.program_id
      ) {
        const pr = this.store.get<ProgramRegistration>(
          "ProgramRegistration",
          params.program_id,
        );
        if (
          pr.state === "ENABLED" &&
          pr.revision === params.revision &&
          pr.code_digest === params.code_digest &&
          pr.supports_world_isolation !== false &&
          hash(fs.readFileSync(pr.entrypoint)) === pr.code_digest
        )
          return { id: "builtin:task-default-program", revision: 1 };
      }
    } catch {
      /* Unsafe or missing execution roots cannot grant permission. */
    }
  }
  private match(op: Operation) {
    return (
      this.store
        .all<AuthorizationRule>("AuthorizationRule")
        .sort((a, b) => a.id.localeCompare(b.id))
        .find((r) => this.matches(r, op)) ?? this.builtin(op)
    );
  }
  shellParameters(
    scope: Scope,
    command: string,
    timeout: number,
    cwd: string,
    intent?: string,
  ) {
    let prior = intent
      ? this.store
          .all<Operation>("Operation")
          .find((o) => o.action.intent_id === intent)
      : undefined;
    if (prior) {
      for (;;) {
        const successor = this.store
          .all<Operation>("Operation")
          .find((o) => o.retry_of === prior!.id);
        if (!successor) break;
        prior = successor;
      }
      const saved = this.store.read<{
        command: string;
        timeout: number;
        cwd: string;
        execution?: ShellExecution;
      }>(prior.action.parameters_ref);
      if (
        saved.command !== command ||
        saved.cwd !== cwd ||
        saved.timeout !== timeout
      )
        throw Error("INTENT_CONFLICT");
      if (!retryable(prior)) return saved;
    }
    const params = { command, timeout, cwd };
    // User rules retain the shell execution semantics used for a one-shot grant.
    const ref = this.store.put(params);
    const probe = {
      action: {
        action: "shell.run",
        resource: cwd,
        parameters_ref: ref,
        parameters_hash: ref.sha256,
      },
      scope,
    } as Operation;
    if (
      this.store
        .all<AuthorizationRule>("AuthorizationRule")
        .some((r) => this.matches(r, probe))
    )
      return params;
    if (this.taskModeForScope(scope)?.task_mode === "strict") return params;
    const execution = readonlyShell(cwd, command);
    return execution ? { ...params, execution } : params;
  }
  remember(op: Operation, value: NonNullable<ApprovalCommand["remember"]>) {
    if (["world.change", "scope.import"].includes(op.action.action))
      throw Error("EXPLICIT_APPROVAL_REQUIRED");
    const root = this.root(op);
    const params = this.store.read<{ command?: string; path?: string }>(
      op.action.parameters_ref,
    );
    if (op.action.action === "shell.run" && "prefix_tokens" in value) {
      const tokens = simpleCommand(params.command ?? "", true);
      if (
        !tokens ||
        !Number.isInteger(value.prefix_tokens) ||
        value.prefix_tokens < 1 ||
        value.prefix_tokens > tokens.length
      )
        throw Error("INVALID_REMEMBER");
      return this.createRule(
        "shell.run",
        root,
        {
          kind: "command-prefix",
          command_prefix: tokens.slice(0, value.prefix_tokens),
        },
        value.expires_at,
      );
    }
    if (
      op.action.action === "file.write" &&
      "path_prefix" in value &&
      params.path
    ) {
      const directory = relativePath(root, value.path_prefix, true);
      const target = relativePath(root, params.path);
      if (fs.existsSync(directory) && !fs.statSync(directory).isDirectory())
        throw Error("INVALID_REMEMBER");
      if (
        target !== op.action.resource ||
        !target.startsWith(directory + path.sep)
      )
        throw Error("INVALID_REMEMBER");
      return this.createRule(
        "file.write",
        directory,
        { kind: "file-prefix" },
        value.expires_at,
      );
    }
    throw Error("INVALID_REMEMBER");
  }
  rememberContext(op: Operation) {
    if (
      !op.scope.execution_id ||
      !["file.write", "shell.run"].includes(op.action.action)
    )
      return null;
    try {
      const params = this.store.read<{ command?: string; path?: string }>(
        op.action.parameters_ref,
      );
      return {
        root: this.root(op),
        action: op.action.action,
        path: params.path ?? null,
        tokens: params.command ? simpleCommand(params.command, true) : null,
      };
    } catch {
      return null;
    }
  }
  rulesView() {
    const dispatches = new Map<
      string,
      { rule_id: string | null; time: string }
    >();
    for (const event of this.store.logs) {
      if (event.event_type !== "operation.dispatched") continue;
      const op = this.store.read<Operation>(event.payload);
      if (!dispatches.has(op.id))
        dispatches.set(op.id, { rule_id: op.rule_id, time: event.occurred_at });
    }
    const stats = (id: string) => {
      const matched = [...dispatches.values()].filter((o) => o.rule_id === id);
      return {
        match_count: matched.length,
        last_matched_at:
          matched
            .map((o) => o.time)
            .sort()
            .at(-1) ?? null,
      };
    };
    return {
      items: this.store
        .all<AuthorizationRule>("AuthorizationRule")
        .map((r) => ({
          ...r,
          constraints: this.store.read(r.parameter_constraints),
          ...stats(r.id),
        })),
      builtin_policies: [
        "builtin:workspace-write",
        "builtin:readonly-shell",
        "builtin:task-default-shell",
        "builtin:task-default-program",
        "builtin:task-default-rfc",
      ].map((id) => ({
        id,
        revision: 1,
        ...stats(id),
        description: id.endsWith("workspace-write")
          ? "Execution root writes in default mode; DIRECTORY default_write=ask or strict mode disables this policy"
          : id.endsWith("readonly-shell")
            ? "Fixed simple command and option allowlist in default mode; direct argv; strict mode disables this policy"
            : id.endsWith("task-default-shell")
              ? "Sandboxed workspace shell commands in default mode; strict mode disables this policy"
              : id.endsWith("task-default-rfc")
                ? "Frozen IETF RFC title search and matched pages in default mode; strict mode requires exact authorization"
                : "Sandboxed enabled registered programs in default mode; strict mode disables this policy",
      })),
    };
  }
  // Called only by the independently authenticated UI route, never registered as an Agent tool.
  decide(cmd: ApprovalCommand) {
    shape(cmd);
    if (cmd.remember && cmd.decision !== "APPROVE")
      throw Error("INVALID_REMEMBER");
    const digest = hash(JSON.stringify(cmd));
    const duplicate = this.store.receipt<string>(cmd.request_id, digest);
    if (duplicate)
      return this.store.get<AuthorizationRequest>(
        "AuthorizationRequest",
        duplicate,
      );
    const a = this.store.get<AuthorizationRequest>(
      "AuthorizationRequest",
      cmd.authorization_id,
    );
    if (
      a.revision !== cmd.expected_revision ||
      a.display_hash !== cmd.display_hash
    )
      throw Error("APPROVAL_CONFLICT");
    if (a.expires_at && Date.parse(a.expires_at) <= Date.now())
      throw Error("APPROVAL_EXPIRED");
    const event =
      cmd.decision === "APPROVE"
        ? "approve"
        : cmd.decision === "REJECT"
          ? "reject"
          : "revoke";
    const op = this.store.get<Operation>("Operation", a.operation_id);
    const remembered = cmd.remember ? this.remember(op, cmd.remember) : null;
    const updated = revise(a, {
      ...(remembered ? { remembered_rule_id: remembered.id } : {}),
      state: next(
        "Authorization",
        a.state,
        event,
      ) as AuthorizationRequest["state"],
      decision_id: cmd.request_id,
      decided_at: now(),
      decided_by: "MASTER_UI",
    });
    const changed = revise(op, {
      state: cmd.decision === "APPROVE" ? "AUTHORIZED" : "CANCELLED",
    });
    this.store.commit(
      [updated, changed, ...(remembered ? [remembered] : [])],
      [
        this.store.event(
          "authorization.decided",
          { command: cmd, result: updated },
          a.scope,
          "MASTER_UI",
        ),
      ],
      { request: cmd.request_id, hash: digest, value: a.id },
    );
    return updated;
  }
  dispatch(operationID: string, extra: Stored[] = []): Operation {
    const op = this.store.get<Operation>("Operation", operationID);
    if (["world.change", "scope.import"].includes(op.action.action))
      throw Error("JOURNAL_APPLY_REQUIRED");
    if (op.state !== "AUTHORIZED") throw Error("NOT_AUTHORIZED");
    if (op.owner_epoch !== this.store.epoch) throw Error("STALE_OWNER");
    if (op.scope.execution_id) {
      const execution = this.store.get<Execution>(
        "Execution",
        op.scope.execution_id,
      );
      if (op.attempt_id !== execution.attempt_id) throw Error("STALE_ATTEMPT");
      if (
        execution.cancel_requested ||
        !["RUNNING", "READY", "WAIT_AUTH", "DISPATCHING"].includes(
          execution.state,
        )
      )
        throw Error("EXECUTION_NOT_ACTIVE");
    }
    if (isRfcAction(op.action.action)) freshRfcRequest(this.store, op);
    this.store.bytes(op.action.parameters_ref);
    if (op.action.parameters_ref.sha256 !== op.action.parameters_hash)
      throw Error("PARAMETER_CHANGED");
    const changes: Stored[] = [];
    if (op.authorization_id) {
      const a = this.store.get<AuthorizationRequest>(
        "AuthorizationRequest",
        op.authorization_id,
      );
      if (
        a.state !== "APPROVED" ||
        (isRfcAction(op.action.action) &&
          (a.operation_id !== op.id ||
            a.decided_by !== "MASTER_UI" ||
            !isDeepStrictEqual(a.scope, op.scope) ||
            a.display_hash !== a.display_ref.sha256 ||
            !isDeepStrictEqual(this.store.read(a.display_ref), {
              scope: op.scope,
              action: op.action,
              parameters: this.store.read(op.action.parameters_ref),
            }))) ||
        JSON.stringify(a.action) !== JSON.stringify(op.action) ||
        (a.expires_at && Date.parse(a.expires_at) <= Date.now())
      )
        throw Error("GRANT_INVALID");
      changes.push(revise(a, { state: "CONSUMED", consumed_at: now() }));
    } else {
      const rule = op.rule_id?.startsWith("builtin:")
        ? this.builtin(op)
        : this.store.find<AuthorizationRule>("AuthorizationRule", op.rule_id!);
      if (
        !rule &&
        op.rule_id?.startsWith("builtin:") &&
        this.taskModeForScope(op.scope)?.task_mode === "strict"
      ) {
        this.demoteToWaitAuth(op);
        throw Error("TASK_MODE_CHANGED");
      }
      if (
        !rule ||
        rule.id !== op.rule_id ||
        rule.revision !== op.rule_revision ||
        ("actions" in rule && !this.matches(rule as AuthorizationRule, op))
      ) {
        this.store.commit(
          [revise(op, { state: "CANCELLED", error: "RULE_CHANGED" })],
          [
            this.store.event(
              "operation.cancelled",
              { operation_id: op.id, reason: "RULE_CHANGED" },
              op.scope,
            ),
          ],
        );
        throw Error("RULE_CHANGED");
      }
    }
    const dispatched = revise(op, {
      state: "DISPATCHED",
      owner_epoch: this.store.epoch,
    });
    this.store.commit(
      [...extra, ...changes, dispatched],
      [this.store.event("operation.dispatched", dispatched, op.scope)],
    );
    return dispatched;
  }
  // Only this live dispatcher holds the launch token and its revision chain.
  // Never adopt a newer snapshot as the basis for another attempt to commit.
  dispatchShell(input: Operation) {
    if (
      input.action.action !== "shell.run" ||
      !input.scope.execution_id ||
      input.process ||
      !isDeepStrictEqual(input, this.store.get("Operation", input.id))
    )
      throw Error("STALE_SHELL_OPERATION");
    // Do not spend a grant on a parent the live writer cannot own. dispatch
    // also checks the operation epoch, attempt and cancellation atomically.
    const parent = this.store.get<Execution>(
      "Execution",
      input.scope.execution_id,
    );
    if (
      parent.owner_epoch !== this.store.epoch ||
      parent.id !== input.scope.execution_id ||
      parent.task_id !== input.scope.task_id
    )
      throw Error("STALE_SHELL_OPERATION");
    const dispatched = this.dispatch(input.id);
    const token = id();
    let expected = dispatched;
    let blocked = false;
    const check = () => {
      const current = this.store.get<Operation>("Operation", dispatched.id);
      const execution = this.store.get<Execution>(
        "Execution",
        dispatched.scope.execution_id!,
      );
      // Equality includes the complete scope, intent, action/parameter digest,
      // process identity and exact revision from dispatch or our own writes.
      if (
        blocked ||
        current.state !== "DISPATCHED" ||
        current.owner_epoch !== this.store.epoch ||
        execution.owner_epoch !== this.store.epoch ||
        execution.id !== dispatched.scope.execution_id ||
        execution.task_id !== dispatched.scope.task_id ||
        execution.attempt_id !== dispatched.attempt_id ||
        !isDeepStrictEqual(current, expected)
      )
        throw Error("STALE_SHELL_DISPATCH");
      return current;
    };
    return {
      token,
      check,
      record: (process: NonNullable<Operation["process"]>) => {
        const current = check();
        if (
          process.token !== token ||
          (current.process
            ? current.process.state !== "STARTING" ||
              process.state !== "RUNNING"
            : process.state !== "STARTING")
        )
          throw Error("INVALID_SHELL_LAUNCH");
        const next = revise(current, { process });
        blocked = true;
        this.store.commit([next]);
        expected = next;
        blocked = false;
      },
      finish: (
        stop: "STOPPED" | "UNCONFIRMED",
        value: object,
        effect: "NOT_APPLIED" | "UNKNOWN" | "APPLIED",
        launch?: object,
      ) => {
        const current = check();
        if (current.process?.token !== token)
          throw Error("STALE_SHELL_DISPATCH");
        blocked = true;
        const receipt = launch
          ? {
              ...value,
              launch_ref: this.store.put({
                ...launch,
                version: 1,
                operation_id: current.id,
                owner_epoch: current.owner_epoch,
                task_id: current.scope.task_id,
                execution_id: current.scope.execution_id,
                attempt_id: current.attempt_id,
                intent_id: current.action.intent_id,
                action: current.action.action,
                parameters_hash: current.action.parameters_hash,
                dispatch_revision: dispatched.revision,
                process_revision: current.revision,
                token,
              }),
            }
          : value;
        return this.commitResult(
          { ...current, process: { ...current.process, state: stop } },
          receipt,
          effect,
        );
      },
    };
  }
  finish(
    operationID: string,
    value: unknown,
    effect: Operation["effect"] = "APPLIED",
  ) {
    const o = this.store.get<Operation>("Operation", operationID);
    if (
      o.state !== "DISPATCHED" &&
      (o.state !== "RESULT_UNKNOWN" || isRfcAction(o.action.action))
    )
      throw Error("OPERATION_NOT_IN_FLIGHT");
    return this.commitResult(o, value, effect);
  }
  private commitResult(
    o: Operation,
    value: unknown,
    effect: Operation["effect"],
  ) {
    const receipt = this.store.put(value);
    const state =
      effect === "UNKNOWN"
        ? "RESULT_UNKNOWN"
        : effect === "APPLIED"
          ? "SUCCEEDED"
          : "FAILED";
    const r = revise(o, { state, effect, receipt });
    this.store.commit([r], [this.store.event("operation.result", r, o.scope)]);
    return r;
  }
  resolve(
    operationID: string,
    expectedRevision: number,
    outcome: "APPLIED" | "NOT_APPLIED" | "PARTIAL" | "UNVERIFIED",
    note: string,
  ) {
    const op = this.store.get<Operation>("Operation", operationID);
    if (op.revision !== expectedRevision) throw Error("REVISION_CONFLICT");
    if (op.state !== "RESULT_UNKNOWN") throw Error("OPERATION_NOT_UNKNOWN");
    const receipt = this.store.put({
      outcome,
      resolved_by: "MASTER_UI",
      note,
      resolved_at: now(),
      original_receipt: op.receipt,
    });
    const resolved = revise(op, {
      state:
        outcome === "APPLIED" ? ("SUCCEEDED" as const) : ("FAILED" as const),
      effect: outcome === "UNVERIFIED" ? ("UNKNOWN" as const) : outcome,
      receipt,
      ...(!op.process && ["shell.run", "program.run"].includes(op.action.action)
        ? { process: { token: op.id, state: "UNCONFIRMED" as const } }
        : {}),
    });
    this.store.commit(
      [resolved],
      [this.store.event("operation.resolved", resolved, op.scope, "MASTER_UI")],
    );
    return resolved;
  }
  recover() {
    for (const a of this.store.indexed<AuthorizationRequest>(
      "AuthorizationRequest",
      "state",
      ["PENDING"],
    )) {
      if (!authorizationActionable(this.store, a.id)) continue;
      const f = authorizationFeedback(this.store, a);
      if (f?.fresh) this.store.commit([f.record]);
    }
    for (const op of this.store.all<Operation>("Operation")) {
      if (
        ["PREPARED", "WAIT_AUTH", "AUTHORIZED"].includes(op.state) &&
        op.effect === "NOT_STARTED"
      ) {
        this.store.commit(
          [revise(op, { owner_epoch: this.store.epoch })],
          [
            this.store.event(
              "operation.owner_rebound",
              {
                operation_id: op.id,
                previous_epoch: op.owner_epoch,
                owner_epoch: this.store.epoch,
              },
              op.scope,
            ),
          ],
        );
        const rebound = this.store.get<Operation>("Operation", op.id);
        if (
          rebound.state === "AUTHORIZED" &&
          !rebound.authorization_id &&
          rebound.rule_id?.startsWith("builtin:") &&
          !this.builtin(rebound) &&
          this.taskModeForScope(rebound.scope)?.task_mode === "strict"
        ) {
          const auth = this.demoteToWaitAuth(rebound);
          if (rebound.scope.execution_id) {
            const exec = this.store.find<Execution>(
              "Execution",
              rebound.scope.execution_id,
            );
            if (exec && ["READY", "WAIT_AUTH"].includes(exec.state)) {
              this.store.commit([
                revise(exec, {
                  state: "WAIT_AUTH",
                  waiting_request_ids: [
                    ...new Set([...exec.waiting_request_ids, auth.id]),
                  ],
                }),
              ]);
            }
          }
        }
      }
      if (op.state === "DISPATCHED") {
        this.store.commit(
          [
            revise(op, {
              state: "RESULT_UNKNOWN",
              effect: "UNKNOWN",
              error: isRfcAction(op.action.action)
                ? "RFC request interrupted without a durable response"
                : "Process ended without a durable effect receipt",
            }),
          ],
          [
            this.store.event(
              "operation.unknown",
              { operation_id: op.id },
              op.scope,
            ),
          ],
        );
      }
    }
  }
}

type RuleConstraints = {
  parameter_hash?: string;
  kind?: string;
  command_prefix?: string[];
  program_id?: string;
};
function idForRetry(baseIntent: string, previous: string) {
  const h = hash(baseIntent + ":retry:" + previous);
  return (
    h.slice(0, 8) +
    "-" +
    h.slice(8, 12) +
    "-4" +
    h.slice(13, 16) +
    "-8" +
    h.slice(17, 20) +
    "-" +
    h.slice(20, 32)
  );
}

function retryable(op: Operation) {
  return (
    op.state === "CANCELLED" &&
    op.effect === "NOT_STARTED" &&
    op.error === "RULE_CHANGED" &&
    !op.process
  );
}
function sameShellInput(a: unknown, b: unknown) {
  const strip = (v: unknown) => {
    const { execution: _, ...input } = v as Record<string, unknown>;
    return input;
  };
  return JSON.stringify(strip(a)) === JSON.stringify(strip(b));
}
