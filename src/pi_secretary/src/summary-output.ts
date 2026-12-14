import type { WorkItem } from "./contracts.ts";
import type {
  ConstraintChange,
  SummaryAuthority,
} from "./summary-authority.ts";
import { hash } from "./store.ts";

// This is independent of the source authority policy. Existing ordinary plans
// (including plans with just the mirror hint) and Settings retain their wire.
export const ADDITION_FEEDBACK =
  "Error: SUMMARY_INVALID_CONSTRAINT_ADDITION. For each authorized constraint_additions entry, include its exact constraint string in items[].constraints on the item with the same item_id. Keep the entry and its exact source_quote. Return complete JSON.";

export const OUTPUT_INSTRUCTIONS =
  'Ordinary output {"items":[…],"constraint_additions":[…],"constraint_retractions":[…]}. Operations only at root. Each needs exact item_id, constraint and verbatim source_quote, preferably with visible source_ref. Mirror additions verbatim in constraints on the same returned item. Retract the exact old value and omit it there. Keep unchanged values verbatim. Return at most 16 constraints. Host retains omissions, even legacy lists over 16. An unauthorized OPEN paraphrase remains a proposal. Only new items may use constraint_sources. Revise only evidenced, same-scope OPEN items. COMPLETED and CANCELLED constraints are read-only. Never use a lasting correction to rewrite a past obligation, evade it by renaming or a new ID, or erase a conflict. Shorten topics without removing effective constraints.';

const guidance = {
  mirrorEnd: " Preserve facts and conflicts.",
  placement:
    "Root only: constraint_additions and constraint_retractions. Only new items may carry constraint_sources.",
  terminal:
    "COMPLETED/CANCELLED constraints are read-only. Never rename to bypass.",
  identity: "Use exact previous item_id once; omit for new topics.",
  evidence:
    "Match the exact constraint and a verbatim authorized source_quote. Use only visible source_ref.",
  conflict: "Never retain or add a retracted value.",
  mirror:
    "Mirror constraint_additions verbatim in constraints on the same item_id.",
  other: "Check JSON, required fields and limits.",
  end: "Return complete JSON preserving facts and conflicts.",
};

// A missing time table denotes an existing v1 plan. Preserve its exact
// digest and semantics. New plans bind even an empty table to v2.
export function outputContract(system: string, times?: Record<string, string>) {
  const version =
    times === undefined
      ? "ordinary-summary-output-v1"
      : "ordinary-summary-output-v2";
  const fields: unknown[] = [version, system, ADDITION_FEEDBACK, guidance];
  if (times !== undefined) fields.push(times);
  return {
    version,
    hash: hash(JSON.stringify(fields)),
    ...(times === undefined ? {} : { item_semantic_at: times }),
  };
}

// Never interpolate model output, exception text or identifiers into a new
// request. Persist codes in the existing checkpoint, not free-form guidance.
export function outputFeedback(error: string | null, mirror?: true) {
  if (!error) return null;
  if (mirror && error === "Error: SUMMARY_INVALID_CONSTRAINT_ADDITION")
    return ADDITION_FEEDBACK + guidance.mirrorEnd;
  const hints: string[] = [];
  if (error.includes("SUMMARY_CONSTRAINT_PLACEMENT"))
    hints.push(guidance.placement);
  if (error.includes("SUMMARY_TERMINAL_CONSTRAINT"))
    hints.push(guidance.terminal);
  if (error.includes("_ITEM_ID")) hints.push(guidance.identity);
  if (
    /SUMMARY_(INVALID_CONSTRAINT_(ADDITION|RETRACTION)|INVALID_NEW_CONSTRAINT_SOURCE|UNAUTHORIZED_NEW_CONSTRAINT)/.test(
      error,
    )
  )
    hints.push(guidance.evidence);
  if (error.includes("SUMMARY_CONFLICTING_CONSTRAINT"))
    hints.push(guidance.conflict);
  if (mirror) hints.push(guidance.mirror);
  if (!hints.length) hints.push(guidance.other);
  return [...hints, guidance.end].join(" ");
}

export class OutputError extends Error {
  constructor(
    codes: Iterable<string>,
    readonly missingMirror?: true,
  ) {
    super([...codes].join(" "));
  }
}

type Row = Record<string, unknown>;
const record = (v: unknown): v is Row =>
  !!v && typeof v === "object" && !Array.isArray(v);
const nonempty = (v: unknown): v is string =>
  typeof v === "string" && v.trim().length > 0;
const literal = (v: unknown): v is string => nonempty(v) && v.length <= 1200;
const cited = (v: unknown): v is Row & Omit<ConstraintChange, "item_id"> =>
  record(v) &&
  literal(v.constraint) &&
  literal(v.source_quote) &&
  (!("source_ref" in v) || nonempty(v.source_ref));
const terminal = (item?: WorkItem) =>
  item?.state === "COMPLETED" || item?.state === "CANCELLED";

/** Examine reserved keys throughout the parsed tree before WorkItem projection.
 * Never infer a write from a misplaced field, metadata echo or omitted value. */
export function ordinaryOperations(
  root: Row,
  previous: WorkItem[],
  authorize: (
    change: ConstraintChange,
    operation: "add" | "retract",
  ) => SummaryAuthority | null,
  backgroundRejection: (change: ConstraintChange) => string | undefined,
) {
  const errors = new Set<string>();
  const byID = new Map(previous.map((i) => [i.item_id, i]));
  const returned = new Map<string, Row>();
  const fresh = new Set<Row>();
  for (const item of root.items as unknown[]) {
    if (!record(item)) continue; // The WorkItem validator owns semantic fields.
    if (!("item_id" in item)) {
      fresh.add(item);
      continue;
    }
    const id = item.item_id;
    if (!nonempty(id) || !byID.has(id)) {
      errors.add("SUMMARY_INVALID_ITEM_ID");
      continue;
    }
    if (returned.has(id)) errors.add("SUMMARY_DUPLICATE_ITEM_ID");
    returned.set(id, item);
    const old = byID.get(id)!;
    if (
      terminal(old) &&
      Array.isArray(item.constraints) &&
      item.constraints.some((value) => !old.constraints.includes(value))
    )
      errors.add("SUMMARY_TERMINAL_CONSTRAINT");
  }

  const stack: unknown[] = [root];
  while (stack.length) {
    const node = stack.pop();
    if (Array.isArray(node)) {
      for (const element of node) stack.push(element);
    } else if (record(node)) {
      for (const [key, value] of Object.entries(node)) {
        stack.push(value);
        if (key === "constraint_sources") {
          if (!fresh.has(node)) errors.add("SUMMARY_CONSTRAINT_PLACEMENT");
          if (
            !Array.isArray(value) ||
            value.length > 16 ||
            value.some(
              (entry) =>
                !cited(entry) ||
                "item_id" in entry ||
                !Array.isArray(node.constraints) ||
                !node.constraints.includes(entry.constraint),
            )
          )
            errors.add("SUMMARY_INVALID_NEW_CONSTRAINT_SOURCE");
        }
        if (key !== "constraint_additions" && key !== "constraint_retractions")
          continue;
        if (node !== root) errors.add("SUMMARY_CONSTRAINT_PLACEMENT");
        // A misplaced edit can also target a terminal item. Report both
        // problems so the next attempt does not just relocate the same edit.
        if (node !== root && Array.isArray(value)) {
          for (const row of value) {
            const id = record(row) ? row.item_id : undefined;
            const target = nonempty(id) ? byID.get(id) : undefined;
            if (!target) errors.add("SUMMARY_INVALID_ITEM_ID");
            if (terminal(target)) errors.add("SUMMARY_TERMINAL_CONSTRAINT");
            if (!cited(row))
              errors.add(
                key === "constraint_additions"
                  ? "SUMMARY_INVALID_CONSTRAINT_ADDITION"
                  : "SUMMARY_INVALID_CONSTRAINT_RETRACTION",
              );
          }
        }
      }
    }
  }

  const additions: ConstraintChange[] = [];
  const proposed: ConstraintChange[] = [];
  const retractions: ConstraintChange[] = [];
  const rejected = new Map<string, string>();
  let missingMirror: true | undefined;
  let invalidEvidence = false;
  for (const op of ["retract", "add"] as const) {
    const key =
      op === "add" ? "constraint_additions" : "constraint_retractions";
    const invalid =
      op === "add"
        ? "SUMMARY_INVALID_CONSTRAINT_ADDITION"
        : "SUMMARY_INVALID_CONSTRAINT_RETRACTION";
    if (!(key in root)) continue;
    const rows = root[key];
    if (!Array.isArray(rows) || rows.length > 16) {
      errors.add(invalid);
      continue;
    }
    for (const row of rows) {
      const id = record(row) ? row.item_id : undefined;
      const old = nonempty(id) ? byID.get(id) : undefined;
      const target = nonempty(id) ? returned.get(id) : undefined;
      if (terminal(old)) errors.add("SUMMARY_TERMINAL_CONSTRAINT");
      if (!old || !target) errors.add("SUMMARY_INVALID_ITEM_ID");
      if (!cited(row) || !old || !target) {
        invalidEvidence = true;
        errors.add(invalid);
        continue;
      }
      // Rebuild receipts from the allowlisted operation, never model authority.
      const change: ConstraintChange = {
        item_id: old.item_id,
        constraint: row.constraint,
        source_quote: row.source_quote,
        ...(row.source_ref !== undefined ? { source_ref: row.source_ref } : {}),
      };
      const included =
        Array.isArray(target.constraints) &&
        target.constraints.includes(change.constraint);
      if (op === "retract") {
        if (!old.constraints.includes(change.constraint)) errors.add(invalid);
        if (included) errors.add("SUMMARY_CONFLICTING_CONSTRAINT");
      } else {
        if (
          retractions.some(
            (r) =>
              r.item_id === change.item_id &&
              r.constraint === change.constraint,
          )
        )
          errors.add("SUMMARY_CONFLICTING_CONSTRAINT");
        proposed.push(change);
      }
      const authority = authorize(change, op);
      const background =
        !authority && op === "add" && backgroundRejection(change);
      if (op === "add" && !included) {
        errors.add(invalid);
        if (authority && Array.isArray(target.constraints))
          missingMirror = true;
      }
      if (authority)
        (op === "add" ? additions : retractions).push({ ...change, authority });
      else if (background) rejected.set(old.item_id, background);
      else {
        invalidEvidence = true;
        errors.add(invalid);
      }
    }
  }
  if (missingMirror && invalidEvidence)
    errors.add("SUMMARY_INVALID_CONSTRAINT_EVIDENCE");
  if (errors.size) throw new OutputError(errors, missingMirror);
  return { proposed, rejected, retractions, additions };
}
