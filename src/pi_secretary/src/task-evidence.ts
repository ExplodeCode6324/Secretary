import { isUtf8 } from "node:buffer";
import fs from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { materialSource } from "./acceptance-checks.ts";
import { canonicalArtifactPath } from "./artifact-path.ts";
import type {
  AcceptanceCheck,
  AuthorizationRequest,
  CheckEvidence,
  CheckReceipt,
  CriterionAssessment,
  Execution,
  ObjectRef,
  Operation,
  TaskProposal,
  TaskResult,
} from "./contracts.ts";
import { scopeOf } from "./execution-utils.ts";
import { RfcEvidence, RfcUnavailable } from "./rfc-evidence.ts";
import { matchRfcPage } from "./rfc-page.ts";
import { proposalRfcQuery, rfcQuery } from "./rfc-request.ts";
import type { Store } from "./store.ts";

const MiB = 1024 * 1024;
export function verificationBudget(bytes = 32 * MiB) {
  return { remaining: bytes };
}

class Unavailable extends Error {}
export function evidenceReason(error: unknown) {
  if (error instanceof Unavailable || error instanceof RfcUnavailable)
    return error.message;
  if (error instanceof Error) {
    if (error.message === "INVALID_RFC_RECEIPT") return error.message;
    if (error.message === "CORRUPT_OBJECT") return "OBJECT_CORRUPT";
    if (error.message === "OBJECT_SYMLINK") return "UNSAFE_OBJECT";
    switch ((error as NodeJS.ErrnoException).code) {
      case "ENOENT":
        return "OBJECT_MISSING";
      case "EACCES":
      case "EPERM":
        return "READ_DENIED";
    }
  }
  return "VERIFIER_ERROR";
}

type Outcome = CheckReceipt["outcome"];
type Result = Omit<CheckReceipt, "predicate">;
const receipt = (
  outcome: Outcome,
  reason: string,
  evidence: CheckEvidence | null = null,
): Result => ({ outcome, reason, evidence });
const unknown = (reason: string, evidence?: CheckEvidence) =>
  receipt("NOT_VERIFIED", reason, evidence);
const compare = (ok: boolean, reason: string, evidence: CheckEvidence) =>
  ok ? receipt("PASS", "MATCH", evidence) : receipt("FAIL", reason, evidence);
const version = (ref: ObjectRef) => ({
  content_version: ref.sha256,
  bytes: String(ref.bytes),
});

type Command = Extract<AcceptanceCheck, { kind: "operation_stdout" }>;
type ShellReceipt = {
  command?: string;
  cwd?: string;
  stdout?: string;
  stderr?: string;
  exit_code?: number | null;
  signal?: number | string | null;
  timed_out?: boolean;
  truncated?: boolean;
  not_started?: boolean;
  error?: string;
  original_receipt?: ObjectRef;
};

// Per observation only. No cached success crosses a query, no path or object
// reference supplied by the executor is used as authority to read a file.
export class TaskEvidence {
  private objects = new Map<string, Buffer>();
  private parsed = new Map<string, unknown>();
  private invalidJson = new Set<string>();
  private scopedOperations?: Operation[];
  constructor(
    private store: Store,
    private execution: Execution,
    private budget = verificationBudget(),
  ) {}

  private rfc() {
    return new RfcEvidence(
      this.store,
      this.execution,
      <T>(ref: ObjectRef) => this.json<T>(ref),
      (ref, media) => this.bytes(ref, media),
    );
  }
  rfcSearch(query: string) {
    return this.rfc().search(query);
  }
  private pages = new Map<string, ReturnType<RfcEvidence["page"]>>();
  rfcPage(query: string, operationID: string) {
    const key = query + ":" + operationID;
    if (!this.pages.has(key))
      this.pages.set(key, this.rfc().page(query, operationID));
    return this.pages.get(key)!;
  }

  private bytes(ref: ObjectRef, media: string) {
    if (
      ref.media_type !== media ||
      ref.path !== "objects/" + ref.sha256 ||
      !/^[a-f0-9]{64}$/.test(ref.sha256)
    )
      throw new Unavailable("INVALID_OBJECT_BINDING");
    const previous = this.objects.get(ref.sha256);
    if (previous) {
      if (previous.length !== ref.bytes)
        throw new Unavailable("OBJECT_CORRUPT");
      return previous;
    }
    if (ref.bytes > Math.min(16 * MiB, this.budget.remaining))
      throw new Unavailable("EVIDENCE_BYTE_LIMIT");
    const file = path.join(this.store.dir, ref.path);
    if (!fs.lstatSync(path.dirname(file)).isDirectory())
      throw new Unavailable("UNSAFE_OBJECT");
    const info = fs.lstatSync(file);
    if (!info.isFile() || info.nlink !== 1)
      throw new Unavailable("UNSAFE_OBJECT");
    if (info.size !== ref.bytes) throw new Unavailable("OBJECT_CORRUPT");
    this.budget.remaining -= ref.bytes;
    const bytes = this.store.bytes(ref);
    this.objects.set(ref.sha256, bytes);
    return bytes;
  }

  json<T>(ref: ObjectRef, media = "application/json"): T {
    const bytes = this.bytes(ref, media);
    if (!this.parsed.has(ref.sha256)) {
      if (!isUtf8(bytes)) throw new Unavailable("INVALID_UTF8");
      if (this.invalidJson.has(ref.sha256)) throw new SyntaxError();
      try {
        this.parsed.set(ref.sha256, JSON.parse(bytes.toString()));
      } catch (error) {
        if (error instanceof SyntaxError) this.invalidJson.add(ref.sha256);
        throw error;
      }
    }
    return this.parsed.get(ref.sha256) as T;
  }

  // Keep the optional provenance hint only if a unique durable write actually
  // recorded the delivered digest. A path alone cannot identify the producer.
  producer(relative: string, content: ObjectRef) {
    const root = this.execution.workspace_binding?.root_path;
    if (!root) return null;
    try {
      const target = path.join(root, canonicalArtifactPath(relative));
      const matches = this.operations("file.write").filter((op) => {
        if (
          op.state !== "SUCCEEDED" ||
          op.effect !== "APPLIED" ||
          op.action.resource !== target ||
          !op.receipt
        )
          return false;
        const recorded = this.json<{ evidence?: ObjectRef }>(
          op.receipt,
        ).evidence;
        return (
          recorded?.sha256 === content.sha256 &&
          recorded.bytes === content.bytes
        );
      });
      return matches.length === 1 ? matches[0].id : null;
    } catch {
      return null;
    }
  }

  check(
    predicate: AcceptanceCheck,
    proposal: TaskProposal,
    result: Pick<TaskResult, "artifacts">,
    claim: CriterionAssessment | null,
  ): CheckReceipt {
    let evidence: CheckEvidence | undefined;
    const wrap = (result: Result) => ({ predicate, ...result });
    try {
      if (predicate.kind === "rfc_page_contains") {
        const query = proposalRfcQuery(proposal);
        if (!query || query !== rfcQuery(predicate.query))
          return wrap(unknown("RFC_QUERY_UNBOUND"));
        const pointers =
          claim?.pointers?.filter((p) => p.kind === "operation") ?? [];
        if (!pointers.length)
          return wrap(receipt("FAIL", "RFC_POINTER_NOT_DELIVERED"));
        if (pointers.length !== 1)
          return wrap(unknown("AMBIGUOUS_OPERATION_POINTER"));
        try {
          const operation_id = pointers[0].operation_id;
          const {
            page,
            receipt: saved,
            event_id,
          } = this.rfcPage(query, operation_id);
          const span = matchRfcPage(page, predicate.text);
          return wrap(
            compare(!!span, "QUOTE_NOT_FOUND", {
              kind: "rfc_page",
              source: "EXTERNAL",
              url: saved.url,
              operation_id,
              event_id,
              search_operation_id: saved.search_operation_id,
              extractor: saved.extractor,
              ...version(saved.text_ref),
              ...span,
            }),
          );
        } catch (error) {
          if (
            error instanceof RfcUnavailable &&
            [
              "RFC_SEARCH_NOT_DELIVERED",
              "RFC_NO_HITS",
              "RFC_READ_NOT_DELIVERED",
            ].includes(error.message)
          )
            return wrap(receipt("FAIL", error.message));
          throw error;
        }
      }
      if (predicate.kind === "operation_stdout")
        return wrap(this.operation(predicate, claim));
      if (predicate.kind === "material_contains") {
        const { material, text } = predicate;
        const ref = materialSource(proposal, material);
        if (!ref) return wrap(unknown("MATERIAL_UNBOUND"));
        evidence = { kind: "material", material, ...version(ref) };
        const bytes = this.bytes(ref, "text/plain");
        if (!isUtf8(bytes) || Buffer.from(text).toString() !== text)
          return wrap(unknown("INVALID_UTF8", evidence));
        const start = bytes.indexOf(text);
        if (start < 0)
          return wrap(receipt("FAIL", "QUOTE_NOT_FOUND", evidence));
        const hints =
          claim?.pointers?.filter(
            (p) => p.kind === "material" && p.material === material,
          ) ?? [];
        const hint = hints.find(
          (p) =>
            p.kind === "material" &&
            p.end <= bytes.length &&
            bytes.subarray(p.start, p.end).equals(Buffer.from(text)),
        );
        if (hints.length && !hint)
          return wrap(unknown("MATERIAL_SPAN_CONFLICT", evidence));
        evidence.start = hint?.kind === "material" ? hint.start : start;
        evidence.end = evidence.start + Buffer.byteLength(text);
        return wrap(receipt("PASS", "MATCH", evidence));
      }
      const relative = predicate.path;
      if (
        canonicalArtifactPath(relative) !== relative ||
        /^[a-z]:/i.test(relative)
      )
        return wrap(unknown("INVALID_ARTIFACT_PATH"));
      const matches = result.artifacts.filter(
        (a) => a.workspace_path === relative,
      );
      if (!matches.length)
        return wrap(receipt("FAIL", "ARTIFACT_NOT_DELIVERED"));
      const { artifact_id, content } = matches[0];
      if (
        matches.length !== 1 ||
        result.artifacts.filter((a) => a.artifact_id === artifact_id).length !==
          1
      )
        return wrap(unknown("AMBIGUOUS_ARTIFACT"));
      evidence = {
        kind: "artifact",
        artifact_id,
        path: relative,
        ...version(content),
      };
      const bytes = this.bytes(content, "application/octet-stream");
      if (predicate.kind === "artifact_exists")
        return wrap(receipt("PASS", "MATCH", evidence));
      if (!isUtf8(bytes))
        return wrap(receipt("FAIL", "INVALID_UTF8", evidence));
      if (predicate.kind === "text_contains")
        return wrap(
          compare(
            Buffer.from(predicate.text).toString() === predicate.text &&
              bytes.includes(predicate.text),
            "TEXT_NOT_FOUND",
            evidence,
          ),
        );
      if (bytes.length > 4 * MiB)
        return wrap(unknown("JSON_BYTE_LIMIT", evidence));
      let value: unknown;
      try {
        value = this.json(content, "application/octet-stream");
      } catch (error) {
        if (error instanceof SyntaxError)
          return wrap(receipt("FAIL", "INVALID_JSON", evidence));
        throw error;
      }
      if (!value || typeof value !== "object" || Array.isArray(value))
        return wrap(receipt("FAIL", "NOT_JSON_OBJECT", evidence));
      if (predicate.kind === "json_object")
        return wrap(receipt("PASS", "MATCH", evidence));
      if (!Object.hasOwn(value, predicate.field))
        return wrap(receipt("FAIL", "FIELD_MISSING", evidence));
      return wrap(
        compare(
          predicate.kind === "json_field" ||
            (value as Record<string, unknown>)[predicate.field] ===
              predicate.value,
          "VALUE_MISMATCH",
          evidence,
        ),
      );
    } catch (error) {
      return wrap(unknown(evidenceReason(error), evidence));
    }
  }

  private operations(action: string) {
    this.scopedOperations ??= this.store
      .indexed<Operation>("Operation", "scope.execution_id", [
        this.execution.id,
      ])
      .filter((op) => isDeepStrictEqual(op.scope, scopeOf(this.execution)));
    return this.scopedOperations.filter((op) => op.action.action === action);
  }

  private operation(check: Command, claim: CriterionAssessment | null): Result {
    const root = this.execution.workspace_binding?.root_path;
    if (!root) return unknown("MISSING_WORKSPACE_BINDING");
    // Select by immutable input, before looking at output or status. Even an
    // explicit operation pointer cannot cherry-pick a success from retries.
    const matches = this.operations("shell.run").filter((op) => {
      const params = this.json<{
        command: string;
        timeout: number;
        cwd: string;
      }>(op.action.parameters_ref);
      if (
        op.action.parameters_hash !== op.action.parameters_ref.sha256 ||
        op.action.resource !== root ||
        params.cwd !== root
      )
        throw new Unavailable("OPERATION_BINDING_INVALID");
      return (
        params.command === check.command &&
        params.timeout === (check.timeout ?? 120)
      );
    });
    if (!matches.length) return unknown("OPERATION_NOT_FOUND");
    if (matches.length !== 1) return unknown("AMBIGUOUS_OPERATION");
    const op = matches[0];
    const evidence: CheckEvidence = {
      kind: "operation",
      operation_id: op.id,
      state: op.state,
      parameters_version: op.action.parameters_hash,
      ...(op.receipt ? version(op.receipt) : {}),
    };
    const blocked = (reason: string) => unknown(reason, evidence);
    try {
      const hints = claim?.pointers?.filter((p) => p.kind === "operation");
      if (hints?.length && !hints.some((p) => p.operation_id === op.id))
        return blocked("OPERATION_POINTER_CONFLICT");
      const grant = op.authorization_id
        ? this.store.find<AuthorizationRequest>(
            "AuthorizationRequest",
            op.authorization_id,
          )
        : undefined;
      if (grant?.state === "REJECTED" || grant?.state === "REVOKED")
        return blocked("AUTHORIZATION_DENIED");
      if (
        grant?.state === "EXPIRED" ||
        (grant?.expires_at &&
          Date.parse(grant.expires_at) <=
            Date.parse(
              grant.consumed_at ??
                this.execution.ended_at ??
                new Date().toISOString(),
            ))
      )
        return blocked("AUTHORIZATION_EXPIRED");
      if (op.state === "WAIT_AUTH") return blocked("WAIT_AUTH");
      if (op.state === "CANCELLED")
        return blocked(
          op.error === "RULE_CHANGED" ? "RULE_CHANGED" : "OPERATION_CANCELLED",
        );
      if (!op.receipt)
        return blocked(
          op.state === "RESULT_UNKNOWN" ? "RESULT_UNKNOWN" : "RECEIPT_MISSING",
        );
      const saved = this.json<ShellReceipt>(op.receipt);
      // Master resolution is evidence about effects, never new command output.
      const output = saved.original_receipt
        ? this.json<ShellReceipt>(saved.original_receipt)
        : saved;
      if (output.timed_out) return blocked("COMMAND_TIMEOUT");
      if (output.truncated) return blocked("OUTPUT_TRUNCATED");
      if (
        saved.original_receipt ||
        op.state === "RESULT_UNKNOWN" ||
        op.effect === "UNKNOWN"
      )
        return blocked("RESULT_UNKNOWN");
      if (
        op.state !== "SUCCEEDED" ||
        op.effect !== "APPLIED" ||
        output.not_started ||
        op.error ||
        op.process?.state !== "STOPPED"
      )
        return blocked("OPERATION_NOT_APPLIED");
      if (op.authorization_id) {
        if (
          op.rule_id ||
          grant?.state !== "CONSUMED" ||
          !grant.consumed_at ||
          grant.decided_by !== "MASTER_UI" ||
          grant.operation_id !== op.id ||
          !isDeepStrictEqual(grant.action, op.action) ||
          !isDeepStrictEqual(grant.scope, op.scope)
        )
          return blocked("AUTHORIZATION_INVALID");
      } else if (
        !op.rule_id ||
        !op.rule_revision ||
        (op.rule_id.startsWith("builtin:") &&
          !["builtin:readonly-shell", "builtin:task-default-shell"].includes(
            op.rule_id,
          ))
      ) {
        return blocked("AUTHORIZATION_INVALID");
      }
      if (!this.dispatched(op)) return blocked("OPERATION_HISTORY_MISMATCH");
      if (
        output.command !== check.command ||
        output.cwd !== root ||
        typeof output.stdout !== "string" ||
        typeof output.stderr !== "string" ||
        output.timed_out !== false ||
        output.truncated !== false ||
        output.signal !== null ||
        !Number.isInteger(output.exit_code) ||
        output.error
      )
        return blocked("INVALID_RECEIPT");
      if (output.exit_code !== 0)
        return receipt("FAIL", "NONZERO_EXIT", evidence);
      return compare(
        output.stdout === check.stdout,
        "STDOUT_MISMATCH",
        evidence,
      );
    } catch (error) {
      return blocked(evidenceReason(error));
    }
  }

  // The historical dispatch records the authority that was valid at the gate.
  // Re-evaluating a mutable policy now would rewrite earlier decisions.
  private dispatched(op: Operation) {
    let dispatched = false;
    for (const event of this.store.executionEvents(this.execution.id)) {
      if (
        !["operation.dispatched", "operation.result"].includes(
          event.event_type,
        ) ||
        event.actor !== "HOST" ||
        !isDeepStrictEqual(event.scope, op.scope)
      )
        continue;
      let snapshot: Operation;
      try {
        snapshot = this.json<Operation>(event.payload);
      } catch {
        // An unreadable unrelated event cannot establish either required
        // snapshot. Still require both matching records for this operation.
        continue;
      }
      if (snapshot.id !== op.id) continue;
      if (event.event_type === "operation.dispatched") {
        dispatched =
          snapshot.state === "DISPATCHED" &&
          snapshot.attempt_id === op.attempt_id &&
          isDeepStrictEqual(snapshot.action, op.action) &&
          isDeepStrictEqual(snapshot.scope, op.scope) &&
          snapshot.authorization_id === op.authorization_id &&
          snapshot.rule_id === op.rule_id &&
          snapshot.rule_revision === op.rule_revision;
      } else return dispatched && isDeepStrictEqual(snapshot, op);
    }
    return false;
  }
}
