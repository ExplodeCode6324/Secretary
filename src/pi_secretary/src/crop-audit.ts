import { isDeepStrictEqual } from "node:util";
import type { RequestBudget } from "./budget.ts";

export type TrimBasis = "HISTORY" | "MAIN_REQUEST";
export type ForcedGroup = {
  start: number;
  count: number;
  sha256: string;
  input_ids: string[];
  unattributed: boolean;
};

export const capTokens = (budget: RequestBudget) =>
  Math.floor((budget.usable_input_tokens * 35) / 100);

export function trimAmounts(before: RequestBudget, after: RequestBudget) {
  return {
    over_30_tokens: Math.max(
      0,
      before.estimated_tokens -
        Math.floor((before.usable_input_tokens * 30) / 100),
    ),
    over_35_tokens: Math.max(0, before.estimated_tokens - capTokens(before)),
    trimmed_tokens: before.estimated_tokens - after.estimated_tokens,
  };
}

export function mayTrim(basis: TrimBasis, before: RequestBudget) {
  return (
    basis === "MAIN_REQUEST" &&
    before.estimated_tokens > before.usable_input_tokens &&
    before.estimated_tokens > capTokens(before)
  );
}

const count = (n: unknown): n is number =>
  typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
const id = (v: unknown): v is string => typeof v === "string" && v.length > 0;
function hardInputValid(value: unknown) {
  if (!value || typeof value !== "object") return false;
  const input = value as Record<string, unknown>;
  return (
    Object.keys(input).sort().join(",") ===
      "accepted_event_id,body_hash,input_id,message_event_id" &&
    id(input.input_id) &&
    id(input.accepted_event_id) &&
    id(input.message_event_id) &&
    typeof input.body_hash === "string" &&
    /^[a-f0-9]{64}$/.test(input.body_hash)
  );
}
function amountsValid(value: unknown): value is RequestBudget {
  if (!value || typeof value !== "object") return false;
  const b = value as RequestBudget;
  return (
    b.role === "main" &&
    count(b.estimated_tokens) &&
    Number.isSafeInteger(b.usable_input_tokens) &&
    b.occupancy ===
      (b.usable_input_tokens > 0
        ? b.estimated_tokens / b.usable_input_tokens
        : 1 + b.estimated_tokens)
  );
}

// Both the online reader and Store replay validate this shape. The Store
// additionally binds every listed difference to the ordered source bytes.
export function validTrimAudit(audit: unknown): boolean {
  if (!audit || typeof audit !== "object") return false;
  const a = audit as Record<string, unknown>;
  if (
    !amountsValid(a.before) ||
    !amountsValid(a.after) ||
    (a.basis !== "HISTORY" && a.basis !== "MAIN_REQUEST") ||
    "sent" in a ||
    "settings_capacity_blocked" in a ||
    !Array.isArray(a.hard_inputs) ||
    !Array.isArray(a.reply_event_ids) ||
    !Array.isArray(a.continuation_event_ids) ||
    !Array.isArray(a.forced_groups) ||
    !a.hard_inputs.every(hardInputValid) ||
    !a.reply_event_ids.every(id) ||
    !a.continuation_event_ids.every(id) ||
    a.before.usable_input_tokens !== a.after.usable_input_tokens ||
    a.before.policy_id !== a.after.policy_id
  )
    return false;
  const amounts = trimAmounts(a.before, a.after);
  if (!Object.entries(amounts).every(([k, v]) => count(v) && a[k] === v))
    return false;
  let end = 0;
  for (const g of a.forced_groups) {
    if (
      !g ||
      typeof g !== "object" ||
      Object.keys(g).sort().join(",") !==
        "count,input_ids,sha256,start,unattributed" ||
      !count(g.start) ||
      !count(g.count) ||
      !g.count ||
      g.start < end ||
      !count(g.start + g.count) ||
      typeof g.sha256 !== "string" ||
      !/^[a-f0-9]{64}$/.test(g.sha256) ||
      typeof g.unattributed !== "boolean" ||
      !Array.isArray(g.input_ids) ||
      !g.input_ids.every(id) ||
      new Set(g.input_ids).size !== g.input_ids.length ||
      (g.unattributed && g.input_ids.length !== 0) ||
      (g.count !== 1 && (g.input_ids.length || g.unattributed))
    )
      return false;
    end = g.start + g.count;
  }
  const safe =
    a.hard_inputs.length +
    a.reply_event_ids.length +
    a.continuation_event_ids.length;
  const changes = safe + a.forced_groups.length;
  if (a.job_id === null)
    return changes === 0 && isDeepStrictEqual(a.before, a.after);
  return (
    id(a.job_id) &&
    changes > 0 &&
    amounts.trimmed_tokens > 0 &&
    id(a.loop_id) &&
    mayTrim(a.basis, a.before) &&
    (!safe ||
      (count(a.indexed_sequence) &&
        count(a.considered_journal_sequence) &&
        a.indexed_sequence >= a.considered_journal_sequence))
  );
}
