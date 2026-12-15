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

// The complete marker distinguishes newly packed ordinary plans from v1–v3.
export const OUTPUT_INSTRUCTIONS_V4 =
  'Ordinary output {"items":[…],"constraint_additions":[…],"constraint_retractions":[…]}. Operations only at root. Each needs exact item_id, constraint and verbatim source_quote, ideally visible source_ref. Mirror additions verbatim in same-item constraints. Retract exact old values and omit them. Keep unchanged values verbatim. Return <=16 constraints. Host retains omissions even over 16. Unauthorized OPEN paraphrases stay proposals. Only new items use constraint_sources. Edit only evidenced same-scope OPEN items. COMPLETED/CANCELLED constraints read-only. Never rewrite a past duty, evade it by renaming or a new ID, or erase conflicts. Each summary <=1800 UTF-16 units. Whole JSON.stringify(parsed.items) <= candidate_byte_limit UTF-8 bytes including keys, punctuation, citations and escapes.';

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

// Bit order and spelling are part of the frozen v3 request contract.
export const modelFields = [
  "tier",
  "summary",
  "goals",
  "constraints",
  "decisions",
  "open_questions",
  "unfulfilled_commitments",
  "task_refs",
  "pending_owner",
] as const;
const citationBit = 1 << modelFields.length;
const compact = {
  missing: "Missing: ",
  citation:
    "For new items, cite the exact constraint and verbatim source_quote in constraint_sources or omit only invented rules. Keep real constraints. Never invent evidence.",
  placement: "Root only: edits.",
  terminal: "COMPLETED/CANCELLED read-only.",
  identity: "Exact item_id once, omit if new.",
  evidence: "Authorized source_quote only.",
  conflict: "Never keep retracted values.",
  mirror: "Mirror additions in same item_id constraints.",
  end: "Return full JSON. Keep facts and conflicts.",
};

export const lengthVersion = "ordinary-summary-output-v4";
export const hasFeedbackMask = (version?: string) =>
  version === "ordinary-summary-output-v3" || version === lengthVersion;
export const summaryBit = 0x400;
export const aggregateBit = 0x800;
const lengthHints = {
  summary: "A summary exceeded its limit.",
  aggregate: "The items array exceeded its byte limit.",
  both: "Rewrite much shorter. Deduplicate and leave margin. Each summary <=1800 UTF-16 units. Entire items array <= candidate_byte_limit UTF-8 bytes. Keep constraints.",
};

// A match verifies a locally identified failure or a bound checkpoint.
// Text alone never assigns a bit.
export function matchesLengthError(bit: number, error: string) {
  if (bit === summaryBit) return error === "Error: MEMORY_SUMMARY_LIMIT";
  return (
    bit === aggregateBit &&
    /^Error: SUMMARY_AGGREGATE_LIMIT: items_bytes=[0-9]+, candidate_byte_limit=[0-9]+; shorten items while preserving effective constraints$/.exec(
      error,
    )?.[0] === error
  );
}

// Keep the original digest order for every previously frozen version.
export function outputContract(
  system: string,
  version: string,
  times?: Record<string, string>,
) {
  if (
    (version !== "ordinary-summary-output-v1" &&
      version !== "ordinary-summary-output-v2" &&
      !hasFeedbackMask(version)) ||
    (version === "ordinary-summary-output-v1"
      ? times !== undefined
      : !record(times) ||
        Object.values(times).some((at) => typeof at !== "string"))
  )
    throw Error("SUMMARY_OUTPUT_CONTRACT_MISMATCH");
  const fields: unknown[] = [version, system, ADDITION_FEEDBACK, guidance];
  if (times !== undefined) fields.push(times);
  if (hasFeedbackMask(version)) fields.push(modelFields, compact);
  if (version === lengthVersion)
    fields.push(summaryBit, aggregateBit, lengthHints);
  return {
    version,
    hash: hash(JSON.stringify(fields)),
    ...(times === undefined ? {} : { item_semantic_at: times }),
  };
}

// Never interpolate model output, exception text or identifiers into a new
// request. Persist codes in the existing checkpoint, not free-form guidance.
export function outputFeedback(
  error: string | null,
  mirror?: true,
  mask = 0,
  version?: string,
) {
  if (!error) return null;
  if (!mask && mirror && error === "Error: SUMMARY_INVALID_CONSTRAINT_ADDITION")
    return ADDITION_FEEDBACK + guidance.mirrorEnd;
  const text = mask ? compact : guidance;
  const hints: string[] = [];
  if (version === lengthVersion && mask & (summaryBit | aggregateBit))
    hints.push(
      mask & summaryBit ? lengthHints.summary : lengthHints.aggregate,
      lengthHints.both,
    );
  const missing = modelFields.filter((_, bit) => mask & (1 << bit));
  if (missing.length) hints.push(compact.missing + missing.join(",") + ".");
  if (mask & citationBit) hints.push(compact.citation);
  if (error.includes("SUMMARY_CONSTRAINT_PLACEMENT"))
    hints.push(text.placement);
  if (error.includes("SUMMARY_TERMINAL_CONSTRAINT")) hints.push(text.terminal);
  if (error.includes("_ITEM_ID")) hints.push(text.identity);
  if (
    /SUMMARY_(INVALID_CONSTRAINT_(ADDITION|RETRACTION)|INVALID_NEW_CONSTRAINT_SOURCE|UNAUTHORIZED_NEW_CONSTRAINT)/.test(
      error,
    )
  )
    hints.push(text.evidence);
  if (error.includes("SUMMARY_CONFLICTING_CONSTRAINT"))
    hints.push(text.conflict);
  if (mirror) hints.push(text.mirror);
  if (!hints.length) hints.push(guidance.other);
  return [...hints, text.end].join(" ");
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

// A complete failed response may have more than one independently
// verifiable defect. Never use its text as a suggestion or infer that a
// paraphrase was invented. Malformed citations retain their own rejection.
export function feedbackMask(
  items: unknown,
  byteLimit: number,
  authorized: (value: string, position: number) => boolean,
) {
  if (
    !Array.isArray(items) ||
    !items.length ||
    items.length > 12 ||
    !items.every(record) ||
    Buffer.byteLength(JSON.stringify(items)) > byteLimit
  )
    return 0;
  let mask = 0;
  for (const [position, item] of items.entries()) {
    modelFields.forEach((key, bit) => {
      if (!Object.hasOwn(item, key)) mask |= 1 << bit;
    });
    if (
      mask & citationBit ||
      "item_id" in item ||
      !Array.isArray(item.constraints) ||
      item.constraints.length > 16
    )
      continue;
    const citations =
      "constraint_sources" in item ? item.constraint_sources : [];
    if (!Array.isArray(citations) || citations.length > 16) continue;
    for (const value of item.constraints) {
      if (
        !literal(value) ||
        citations.some((c) => record(c) && c.constraint === value)
      )
        continue;
      if (!authorized(value, position)) {
        mask |= citationBit;
        break;
      }
    }
  }
  return mask;
}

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
