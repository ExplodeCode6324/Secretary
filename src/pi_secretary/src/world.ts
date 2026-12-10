import { worldSnapshot } from "./world-recall.ts";
import { Pool } from "pg";
import fs from "node:fs";
import path from "node:path";
import { Store, base, id, now, revise, hash, root } from "./store.ts";
import { Authorization } from "./authorization.ts";
import { MemorySearch } from "./memory-search.ts";
import type {
  WorldEntity,
  WorldAssertion,
  WorldGenesis,
  Operation,
  AuthorizationRequest,
  Scope,
} from "./contracts.ts";
import {
  acceptWorldChange,
  resolveWorldEntity,
  worldConflicts,
  roleID,
  type WorldBatch,
  type WorldEdit,
} from "./world-accept.ts";
import {
  WORLD_AUTO_RULE_ID,
  evaluateWorldAdmission,
  semanticFingerprint,
} from "./world-admission.ts";
import {
  prepareWorldUndo,
  undoneByBatchID,
  type WorldUndoResult,
} from "./world-undo.ts";
import { assertActiveSourceEvents } from "./attachment-form.ts";
import { coreIdentity, assistantProfile } from "./core-identity.ts";
import { stableID } from "./execution-utils.ts";
import { PREDICATES, predicate } from "./world-catalog.ts";
import { importLegacyWorld } from "./world-import.ts";
export class World {
  readonly pool: Pool;
  readonly memorySearch: MemorySearch;
  readonly configured: boolean;
  error: string | null = null;
  private retryAt = 0;
  private closed = false;
  private memoryInit?: Promise<void>;
  private initializing?: Promise<void>;
  constructor(
    readonly store: Store,
    readonly auth: Authorization,
    dsn?: string,
  ) {
    this.configured = !!dsn;
    this.pool = new Pool({
      connectionString: dsn,
      max: 2,
      connectionTimeoutMillis: 1500,
    });
    this.memorySearch = new MemorySearch(store, dsn ? this.pool : undefined);
    this.pool.on("error", (e) => this.memorySearch.unavailable(e));
  }
  get ready() {
    return this.store.all("WorldGenesis").length === 1;
  }
  requireReady() {
    if (!this.ready)
      throw Error(
        "WORLD_LEGACY_IMPORT_PENDING: " +
          (this.error ?? "initialization pending"),
      );
  }
  async initialize(fresh = false) {
    if (this.ready) return;
    if (this.initializing) return this.initializing;
    this.initializing = (async () => {
      fresh =
        fresh ||
        this.store
          .events("world.bootstrap_selected")
          .some((e) => this.store.read<any>(e.payload).fresh === true);
      const identity = coreIdentity(this.store),
        profile = assistantProfile(this.store);
      if (this.configured) {
        await importLegacyWorld(this, identity.owner_id, profile.name, fresh);
      } else if (fresh) {
        const at = now();
        const prepared = acceptWorldChange(
          this.store,
          { version: 1, batch_id: stableID("world-genesis"), changes: [] },
          {
            kind: "SEED",
            owner_id: identity.owner_id,
            secretary_name: profile.name,
          },
          at,
        );
        const genesis: WorldGenesis = {
          ...base(stableID("world-genesis")),
          updated_at: at,
          schema_version: 1,
          record_type: "WorldGenesis",
          owner_id: identity.owner_id,
          entity_count: 2,
          assertion_count: 0,
          mode: "FRESH",
          manifest_ref: this.store.put({
            version: 1,
            mode: "FRESH",
            verified: "no-world-history-without-postgres",
          }),
        };
        this.store.commit(
          [...prepared.records, genesis],
          [this.store.event("world.genesis", genesis)],
        );
      } else
        throw Error(
          "WORLD_LEGACY_IMPORT_PENDING: legacy domain requires verified PostgreSQL snapshot",
        );
      this.error = null;
    })()
      .catch((e) => {
        this.error = String(e);
        this.retryAt = Date.now() + 30000;
      })
      .finally(() => {
        this.initializing = undefined;
      });
    return this.initializing;
  }
  async migrate() {
    await this.initialize(false);
    if (this.configured) await this.initializeMemorySearchSchema();
  }
  async initializeMemorySearchSchema() {
    if (!this.configured) return;
    if (this.memoryInit) return this.memoryInit;
    this.memoryInit = (async () => {
      const db = await this.pool.connect();
      try {
        await db.query("SELECT pg_advisory_lock(784316092)");
        await db.query(
          fs.readFileSync(
            path.join(root, "src/schema/memory_search.sql"),
            "utf8",
          ),
        );
      } catch (error) {
        await db.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        await db.query("SELECT pg_advisory_unlock(784316092)").catch(() => {});
        db.release();
      }
      this.memorySearch.invalidate();
      await this.memorySearch.catchUp();
    })().finally(() => {
      this.memoryInit = undefined;
    });
    return this.memoryInit;
  }
  entities() {
    this.requireReady();
    return this.store.all<WorldEntity>("WorldEntity");
  }
  assertions() {
    this.requireReady();
    return this.store.all<WorldAssertion>("WorldAssertion");
  }
  resolve(selector: string, history = false) {
    return resolveWorldEntity(this.entities(), selector, history);
  }
  propose(batch: WorldBatch, scope: Scope) {
    this.requireReady();
    const old = this.store
      .all<Operation>("Operation")
      .find((o) => o.action.intent_id === batch.batch_id);
    if (old) {
      if (old.action.parameters_hash !== this.store.put(batch).sha256)
        throw Error("INTENT_CONFLICT");
      return this.batchView(old, false);
    }
    const at = now();
    const prepared = acceptWorldChange(
      this.store,
      batch,
      { kind: "MODEL", scope, owner_epoch: this.store.epoch },
      at,
    );
    const evaluated = evaluateWorldAdmission(
      this.store,
      batch,
      prepared,
      scope,
      at,
    );
    if (evaluated.admission.mode === "MANUAL_APPROVAL") {
      const duplicate = this.findActivePendingByFingerprint(
        evaluated.admission.semantic_fingerprint!,
        at,
      );
      if (duplicate) {
        return this.batchView(duplicate, true);
      }
    }
    const op = this.auth.prepareWorld(scope, batch, evaluated.admission);
    if (op.state === "AUTHORIZED" && op.rule_id === WORLD_AUTO_RULE_ID) {
      this.applyAutoOperation(op);
      return this.batchView(
        this.store.get<Operation>("Operation", op.id),
        false,
      );
    }
    return this.batchView(op, false);
  }
  private pendingBatchActive(op: Operation, batch: WorldBatch): boolean {
    if (op.owner_epoch !== this.store.epoch) return false;
    const sourceIDs = [
      ...new Set([
        ...(op.world_admission?.source_event_ids ?? []),
        ...batch.changes.flatMap((c) => c.source_event_ids ?? []),
      ]),
    ];
    if (sourceIDs.length) {
      try {
        assertActiveSourceEvents(this.store, sourceIDs);
      } catch {
        return false;
      }
    }
    for (const c of batch.changes) {
      if (c.target_fact_id) {
        const target = this.store.find<WorldAssertion>(
          "WorldAssertion",
          c.target_fact_id,
        );
        if (
          !target ||
          target.status !== "LIVE" ||
          (c.expected_target_revision !== undefined &&
            target.revision !== c.expected_target_revision)
        )
          return false;
      }
      if (
        (c.intent === "EDIT_ENTITY" || c.intent === "RETIRE_ENTITY") &&
        c.subject &&
        !c.subject.startsWith("$")
      ) {
        try {
          const resolved = this.resolve(c.subject);
          if (
            resolved.status !== "resolved" ||
            (c.expected_target_revision !== undefined &&
              resolved.entity.revision !== c.expected_target_revision)
          )
            return false;
        } catch {
          return false;
        }
      }
    }
    return true;
  }
  private findActivePendingByFingerprint(fingerprint: string, at: string) {
    const nowMs = Date.parse(at);
    const waiting = this.store
      .indexed<Operation>("Operation", "state", ["WAIT_AUTH"])
      .filter((o) => o.action.action === "world.change" && o.authorization_id);
    for (const op of waiting) {
      const grant = this.store.find<AuthorizationRequest>(
        "AuthorizationRequest",
        op.authorization_id!,
      );
      if (
        !grant ||
        grant.state !== "PENDING" ||
        (grant.expires_at && Date.parse(grant.expires_at) <= nowMs)
      )
        continue;
      const batch = this.store.read<WorldBatch>(op.action.parameters_ref);
      if (!this.pendingBatchActive(op, batch)) continue;
      const existingFP =
        op.world_admission?.semantic_fingerprint ??
        semanticFingerprint(this.store, batch);
      if (existingFP === fingerprint) return op;
    }
    return undefined;
  }
  private applyAutoOperation(op: Operation) {
    const at = now();
    const batch = this.store.read<WorldBatch>(op.action.parameters_ref);
    const prepared = acceptWorldChange(
      this.store,
      batch,
      { kind: "MODEL", scope: op.scope, owner_epoch: op.owner_epoch },
      at,
    );
    const evaluated = evaluateWorldAdmission(
      this.store,
      batch,
      prepared,
      op.scope,
      at,
    );
    if (evaluated.admission.mode !== "AUTO_POLICY") {
      throw Error("WORLD_AUTO_POLICY_NO_LONGER_ELIGIBLE");
    }
    const result = {
      batch_id: batch.batch_id,
      status: "COMMITTED",
      result_ids: prepared.result_ids,
      conflicts: prepared.conflicts,
      applied_at: at,
      admission: evaluated.admission,
    };
    const done = revise(op, {
      state: "SUCCEEDED",
      effect: "APPLIED",
      receipt: this.store.put(result),
      updated_at: at,
      world_admission: evaluated.admission,
    });
    this.store.commit(
      [...prepared.records, done],
      [
        this.store.event("world.changed", result, op.scope),
        this.store.event("operation.journal_applied", done, op.scope),
      ],
    );
  }
  undoBatch(
    batchID: string,
    scope: Scope,
    options: {
      request_id?: string;
      reason?: string | null;
      expected_revisions?: Record<string, number>;
      actor?: "MASTER_UI" | "MAIN";
      source_event_ids?: string[];
      onPrepared?: (res: WorldUndoResult) => void;
    } = {},
  ): WorldUndoResult {
    this.requireReady();
    const actor = options.actor ?? "MASTER_UI";
    const digest = hash(
      JSON.stringify({
        batch_id: batchID,
        reason: options.reason ?? null,
        expected_revisions: options.expected_revisions ?? null,
      }),
    );
    if (options.request_id) {
      const priorUndoID = this.store.receipt<string>(
        options.request_id,
        digest,
      );
      if (priorUndoID) {
        const ev = this.store
          .events("world.undone")
          .find(
            (e) =>
              this.store.read<{ undo_batch_id?: string }>(e.payload)
                ?.undo_batch_id === priorUndoID,
          );
        if (ev) {
          const { actor: _actor, ...saved } = this.store.read<
            Extract<WorldUndoResult, { status: "UNDONE" }> & { actor?: string }
          >(ev.payload);
          return saved;
        }
      }
    }
    const at = now();
    const undoBatchID = stableID(
      (options.request_id ?? id()) + ":world-undo:" + batchID,
    );
    const prepared = prepareWorldUndo(
      this.store,
      batchID,
      {
        undoBatchID,
        reason: options.reason ?? null,
        expected_revisions: options.expected_revisions,
        actor,
        scope,
        source_event_ids: options.source_event_ids,
      },
      at,
    );
    if (prepared.status === "CONFLICT") {
      return prepared.result;
    }
    options.onPrepared?.(prepared.result);
    this.store.commit(
      prepared.records,
      [
        this.store.event(
          "world.undo_requested",
          {
            batch_id: batchID,
            undo_batch_id: undoBatchID,
            reason: options.reason ?? null,
            ...(options.expected_revisions
              ? { expected_revisions: options.expected_revisions }
              : {}),
            ...(prepared.validated_source_event_ids?.length
              ? { source_event_ids: prepared.validated_source_event_ids }
              : {}),
            actor,
          },
          scope,
          actor,
        ),
        this.store.event(
          "world.undone",
          { ...prepared.result, actor },
          scope,
          "HOST",
        ),
        this.store.event(
          "world.changed",
          {
            batch_id: undoBatchID,
            undo_of_batch_id: batchID,
            status: "COMMITTED",
            result_ids: prepared.result.result_ids,
            conflicts: [],
            applied_at: at,
          },
          scope,
          "HOST",
        ),
      ],
      options.request_id
        ? { request: options.request_id, hash: digest, value: undoBatchID }
        : undefined,
    );
    return prepared.result;
  }
  recoveredUndo(
    callID: string,
    args: {
      batch_id: string;
      reason?: string | null;
      expected_revisions?: Record<string, number>;
    },
  ): WorldUndoResult | undefined {
    const digest = hash(
      JSON.stringify({
        batch_id: args.batch_id,
        reason: args.reason ?? null,
        expected_revisions: args.expected_revisions ?? null,
      }),
    );
    const priorUndoID = this.store.receipt<string>(callID, digest);
    if (!priorUndoID) return undefined;
    const ev = this.store
      .events("world.undone")
      .find(
        (e) =>
          this.store.read<{ undo_batch_id?: string }>(e.payload)
            ?.undo_batch_id === priorUndoID,
      );
    if (!ev) return undefined;
    const { actor: _actor, ...saved } = this.store.read<
      Extract<WorldUndoResult, { status: "UNDONE" }> & { actor?: string }
    >(ev.payload);
    return saved;
  }
  ownerChange(batch: WorldBatch, scope: Scope) {
    this.requireReady();
    const digest = hash(JSON.stringify(batch));
    const prior = this.store.receipt<string>(batch.batch_id, digest);
    if (prior) return { status: "COMMITTED", batch_id: batch.batch_id };
    const event = this.store.event(
      "world.owner_requested",
      batch,
      scope,
      "MASTER_UI",
    );
    const at = now();
    const prepared = acceptWorldChange(
      this.store,
      batch,
      { kind: "OWNER", scope, event, owner_epoch: this.store.epoch },
      at,
    );
    const result = {
      status: "COMMITTED",
      batch_id: batch.batch_id,
      ...prepared,
      records: undefined,
    };
    this.store.commit(
      prepared.records,
      [event, this.store.event("world.changed", result, scope)],
      { request: batch.batch_id, hash: digest, value: batch.batch_id },
    );
    return result;
  }
  preview(batch: WorldBatch, scope: Scope) {
    this.requireReady();
    const at = now();
    const prepared = acceptWorldChange(
      this.store,
      batch,
      { kind: "MODEL", scope, owner_epoch: this.store.epoch },
      at,
    );
    const subjects = new Set(
      prepared.records.flatMap((r) =>
        r.record_type === "WorldAssertion"
          ? [r.subject_id]
          : r.record_type === "WorldEntity"
            ? [r.id]
            : [],
      ),
    );
    const evidence = [
      ...new Set(batch.changes.flatMap((c) => c.source_event_ids ?? [])),
    ].map((id) => {
      const e = this.store.eventById(id)!;
      const body =
        e.event_type === "input.accepted"
          ? this.store
              .bytes(
                this.store.read<import("./contracts.ts").Input>(e.payload)
                  .payload,
              )
              .toString()
          : this.store.bytes(e.payload).toString();
      return {
        event_id: id,
        quote: Array.from(body).slice(0, 2000).join(""),
        truncated: Array.from(body).length > 2000,
      };
    });
    return {
      preview_at: at,
      ...prepared,
      entities: this.entities().filter((e) => subjects.has(e.id)),
      existing_live: this.assertions().filter(
        (f) => subjects.has(f.subject_id) && f.status === "LIVE",
      ),
      evidence,
      hint: "ASSERT preserves all existing LIVE facts. Use CORRECT with an explicit target to replace a fact.",
    };
  }
  batch(batchID: string, sessionID: string | null) {
    const op = this.store
      .all<Operation>("Operation")
      .find(
        (o) =>
          o.action.action === "world.change" &&
          o.action.intent_id === batchID &&
          (sessionID === null || o.scope.session_id === sessionID),
      );
    if (!op) throw Error("WORLD_BATCH_NOT_FOUND");
    return this.batchView(op, false);
  }
  private batchView(op: Operation, deduplicated: boolean) {
    const grant = op.authorization_id
      ? this.store.get<AuthorizationRequest>(
          "AuthorizationRequest",
          op.authorization_id,
        )
      : undefined;
    const status =
      op.state === "SUCCEEDED"
        ? "COMMITTED"
        : op.state === "WAIT_AUTH"
          ? "PENDING"
          : op.state === "AUTHORIZED"
            ? "APPROVED"
            : grant?.state === "EXPIRED"
              ? "EXPIRED"
              : op.error
                ? "FAILED"
                : "REJECTED";
    const batchID = op.action.intent_id;
    const undoneBy = undoneByBatchID(this.store, batchID);
    return {
      batch_id: batchID,
      operation_id: op.id,
      authorization_id: op.authorization_id,
      status,
      error: op.error,
      result: op.receipt ? this.store.read(op.receipt) : null,
      admission: op.world_admission ?? null,
      deduplicated,
      auto_eligible_indices: op.world_admission?.auto_eligible_indices ?? [],
      undo_window_until: op.world_admission?.undo_window_until ?? null,
      undo_available: status === "COMMITTED" && !undoneBy,
      undone_by_batch_id: undoneBy,
    };
  }
  allPendingBatches() {
    this.requireReady();
    const at = now();
    const nowMs = Date.parse(at);
    return this.store
      .indexed<Operation>("Operation", "state", ["WAIT_AUTH"])
      .filter((o) => o.action.action === "world.change" && o.authorization_id)
      .flatMap((op) => {
        const grant = this.store.find<AuthorizationRequest>(
          "AuthorizationRequest",
          op.authorization_id!,
        );
        if (
          !grant ||
          grant.state !== "PENDING" ||
          (grant.expires_at && Date.parse(grant.expires_at) <= nowMs)
        )
          return [];
        const batch = this.store.read<WorldBatch>(op.action.parameters_ref);
        if (!this.pendingBatchActive(op, batch)) return [];
        const sourceIDs =
          op.world_admission?.source_event_ids ?? [
            ...new Set(batch.changes.flatMap((c) => c.source_event_ids ?? [])),
          ];
        return [
          {
            id: op.action.intent_id,
            batch_id: op.action.intent_id,
            operation_id: op.id,
            authorization_id: grant.id,
            session_id: op.scope.session_id,
            status: "PENDING" as const,
            changes: batch.changes.map((c) => ({
              intent: c.intent,
              subject: c.subject ?? c.local_ref ?? null,
              display_name: c.display_name ?? null,
              predicate: c.predicate ?? null,
              topic: c.topic ?? null,
              value: c.value ?? null,
              target_fact_id: c.target_fact_id ?? null,
              claim_kind: c.claim_kind ?? "INFERENCE",
            })),
            source_event_ids: sourceIDs,
            claim_kinds:
              op.world_admission?.claim_kinds ??
              batch.changes.map((c) => c.claim_kind ?? "INFERENCE"),
            auto_eligible_indices:
              op.world_admission?.auto_eligible_indices ?? [],
            semantic_fingerprint:
              op.world_admission?.semantic_fingerprint ??
              semanticFingerprint(this.store, batch),
            created_at: op.updated_at,
            expires_at: grant.expires_at,
          },
        ];
      });
  }
  pendingBatches(options: { cursor?: string; limit?: number } = {}) {
    const items = this.allPendingBatches();
    const page = keyset(
      items,
      options.cursor,
      options.limit ?? 30,
      "world_pending",
    );
    return {
      items: page.rows,
      next_cursor: page.next_cursor,
    };
  }
  listBatches() {
    this.requireReady();
    const opBatches = this.store
      .all<Operation>("Operation")
      .filter((o) => o.action.action === "world.change")
      .map((op) => {
        const view = this.batchView(op, false);
        const mode =
          op.world_admission?.mode ??
          (op.rule_id === WORLD_AUTO_RULE_ID
            ? "AUTO_POLICY"
            : "MANUAL_APPROVAL");
        return {
          id: view.batch_id,
          batch_id: view.batch_id,
          operation_id: view.operation_id,
          authorization_id: view.authorization_id,
          session_id: op.scope.session_id,
          status: view.status,
          admission_mode: mode,
          policy_version: op.world_admission?.policy_version ?? null,
          basis: op.world_admission?.basis ?? null,
          admission: view.admission,
          auto_eligible_indices: view.auto_eligible_indices,
          undo_window_until: view.undo_window_until,
          undo_available: view.undo_available,
          undone_by_batch_id: view.undone_by_batch_id,
          created_at: op.updated_at,
          updated_at: op.updated_at,
          error: view.error,
          result: view.result,
        };
      });
    const seen = new Set(opBatches.map((b) => b.batch_id));
    const ownerBatches = this.store
      .events("world.owner_requested")
      .flatMap((ev) => {
        const b = this.store.read<WorldBatch>(ev.payload);
        if (!b?.batch_id || seen.has(b.batch_id)) return [];
        seen.add(b.batch_id);
        const undoneBy = undoneByBatchID(this.store, b.batch_id);
        return [
          {
            id: b.batch_id,
            batch_id: b.batch_id,
            operation_id: null,
            authorization_id: null,
            session_id: ev.scope.session_id,
            status: "COMMITTED" as const,
            admission_mode: "OWNER_DIRECT" as const,
            policy_version: null,
            basis: "MASTER_UI_APPROVAL" as const,
            admission: null,
            auto_eligible_indices: [] as number[],
            undo_window_until: null,
            undo_available: !undoneBy,
            undone_by_batch_id: undoneBy,
            created_at: ev.occurred_at,
            updated_at: ev.occurred_at,
            error: null,
            result: null,
          },
        ];
      });
    return [...opBatches, ...ownerBatches];
  }
  async drain() {
    if (!this.ready) {
      if (Date.now() >= this.retryAt) await this.initialize(false);
      return;
    }
    const operations = this.store
      .indexed<Operation>("Operation", "state", ["WAIT_AUTH", "AUTHORIZED"])
      .filter(
        (o) =>
          o.action.action === "world.change" &&
          ["WAIT_AUTH", "AUTHORIZED"].includes(o.state),
      );
    if (!operations.length) return;
    const autoOps = operations.filter(
      (o) =>
        o.state === "AUTHORIZED" &&
        o.rule_id === WORLD_AUTO_RULE_ID &&
        !o.authorization_id,
    );
    for (const op of autoOps) {
      try {
        this.applyAutoOperation(op);
      } catch (error) {
        this.failAuto(op, String(error));
      }
    }
    const manualOps = operations.filter((o) => !!o.authorization_id);
    if (!manualOps.length) return;
    const order = new Map(
      manualOps.map((o) => {
        const grant = this.store.get<AuthorizationRequest>(
          "AuthorizationRequest",
          o.authorization_id!,
        );
        return [
          grant.id,
          grant.decision_id
            ? this.store.receiptSequence(grant.decision_id)
            : Infinity,
        ];
      }),
    );
    manualOps.sort(
      (a, b) =>
        (order.get(a.authorization_id!) ?? Infinity) -
        (order.get(b.authorization_id!) ?? Infinity),
    );
    for (const op of manualOps) {
      const a = this.store.get<AuthorizationRequest>(
        "AuthorizationRequest",
        op.authorization_id!,
      );
      if (a.expires_at && Date.parse(a.expires_at) <= Date.now()) {
        this.fail(op, a, "EXPIRED", "Authorization expired");
        continue;
      }
      if (op.state !== "AUTHORIZED") continue;
      try {
        if (
          a.state !== "APPROVED" ||
          JSON.stringify(a.action) !== JSON.stringify(op.action)
        )
          throw Error("GRANT_INVALID");
        const at = now(),
          batch = this.store.read<WorldBatch>(op.action.parameters_ref);
        const prepared = acceptWorldChange(
          this.store,
          batch,
          { kind: "MODEL", scope: op.scope, owner_epoch: op.owner_epoch },
          at,
        );
        const result = {
          batch_id: batch.batch_id,
          status: "COMMITTED",
          result_ids: prepared.result_ids,
          conflicts: prepared.conflicts,
          applied_at: at,
        };
        const done = revise(op, {
          state: "SUCCEEDED",
          effect: "APPLIED",
          receipt: this.store.put(result),
          updated_at: at,
        });
        this.store.commit(
          [
            ...prepared.records,
            revise(a, { state: "CONSUMED", consumed_at: at, updated_at: at }),
            done,
          ],
          [
            this.store.event("world.changed", result, op.scope),
            this.store.event("operation.journal_applied", done, op.scope),
          ],
        );
      } catch (error) {
        this.fail(op, a, "REVOKED", String(error));
      }
    }
  }
  private failAuto(op: Operation, error: string) {
    this.store.commit(
      [
        revise(op, {
          state: "CANCELLED",
          effect: "NOT_STARTED",
          error,
          receipt: this.store.put({
            status: "FAILED",
            reason: error,
            actor: "HOST",
          }),
        }),
      ],
      [
        this.store.event(
          "world.batch_failed",
          {
            batch_id: op.action.intent_id,
            error,
            reason: "AUTO_APPLY_FAILED",
            actor: "HOST",
          },
          op.scope,
        ),
      ],
    );
  }
  private fail(
    op: Operation,
    a: AuthorizationRequest,
    state: "EXPIRED" | "REVOKED",
    error: string,
  ) {
    this.store.commit(
      [
        revise(op, {
          state: "CANCELLED",
          effect: "NOT_STARTED",
          error,
          receipt: this.store.put({
            status: state === "EXPIRED" ? "EXPIRED" : "FAILED",
            reason: error,
            actor: "HOST",
          }),
        }),
        revise(a, { state }),
      ],
      [
        this.store.event(
          "world.batch_failed",
          {
            batch_id: op.action.intent_id,
            error,
            reason: state,
            actor: "HOST",
          },
          op.scope,
        ),
      ],
    );
  }
  async catalogList() {
    return { entities: this.entities(), predicates: PREDICATES, sources: [] };
  }
  async catalogPage(kind: string, cursor?: string, limit = 30) {
    if (!["entities", "predicates", "roles"].includes(kind))
      throw Error("INVALID_CATALOG_KIND");
    const values =
      kind === "predicates"
        ? PREDICATES.map((p) => ({ ...p, id: p.predicate_key }))
        : this.entities().filter((e) => kind !== "roles" || e.role);
    const page = keyset<{ id: string }>(values, cursor, limit, kind);
    return { items: page.rows, next_cursor: page.next_cursor };
  }
  async browse(options: {
    subject?: string;
    predicate?: string;
    topic?: string;
    fact_id?: string;
    history?: boolean;
    cursor?: string;
    limit?: number;
  }) {
    let subject = options.subject;
    if (subject) {
      const r = this.resolve(subject, !!options.history);
      if (r.status !== "resolved")
        throw Error("ENTITY_" + r.status.toUpperCase());
      subject = r.entity.id;
    }
    const at = now();
    const facts = worldSnapshot(this.store, at)
      .facts.map((f) => ({
        ...f,
        stale: !!f.fresh_until && Date.parse(f.fresh_until) <= Date.parse(at),
      }))
      .filter(
        (f) =>
          (!subject || f.subject_id === subject) &&
          (!options.predicate || f.predicate_key === options.predicate) &&
          (!options.topic || f.topic === options.topic) &&
          (!options.fact_id || f.id === options.fact_id) &&
          (options.history ||
            options.fact_id ||
            (f.status === "LIVE" &&
              f.evidence_status !== "EVIDENCE_WITHDRAWN" &&
              !predicate(f.predicate_key)?.retired &&
              Date.parse(f.valid_from) <= Date.parse(at) &&
              (!f.valid_to || Date.parse(at) < Date.parse(f.valid_to)))),
      );
    const page = keyset(
      facts,
      options.cursor,
      options.limit ?? 20,
      JSON.stringify([
        subject,
        options.predicate,
        options.topic,
        options.fact_id,
        options.history,
      ]),
    );
    return { ...page, conflicts: worldConflicts(facts, at) };
  }
  async close() {
    if (this.closed) return;
    this.closed = true;
    await this.initializing;
    await this.memoryInit;
    await this.memorySearch.idle();
    await this.pool.end();
  }
}
function keyset<T extends { id: string }>(
  values: readonly T[],
  cursor: string | undefined,
  limit: number,
  scope: string,
) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100)
    throw Error("INVALID_LIMIT");
  let after = "";
  if (cursor) {
    try {
      const decoded = JSON.parse(Buffer.from(cursor, "base64url").toString());
      if (
        decoded.scope !== scope ||
        typeof decoded.after !== "string" ||
        Object.keys(decoded).length !== 2
      )
        throw Error();
      after = decoded.after;
    } catch {
      throw Error("INVALID_CURSOR");
    }
  }
  const ordered = [...values]
    .sort((a, b) => a.id.localeCompare(b.id))
    .filter((v) => v.id > after);
  const rows = ordered.slice(0, limit);
  return {
    rows,
    next_cursor:
      ordered.length > limit
        ? Buffer.from(
            JSON.stringify({ scope, after: rows.at(-1)!.id }),
          ).toString("base64url")
        : null,
  };
}
