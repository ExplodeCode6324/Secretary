import type { AlignmentSchedule } from "./contracts.ts";
import { alignmentScheduleID } from "./memory-alignment-frame.ts";
import { ALIGNMENT_POLICY } from "./memory-alignment-contract.ts";
import { sourceIdentity } from "./memory-sources.ts";
import { retryNow } from "./model-retry.ts";
import { base, hash, revise, type Store } from "./store.ts";
import { stableID } from "./execution-utils.ts";

export function alignmentPeriod() {
  const raw = process.env.SECRETARY_ALIGNMENT_PERIOD_SECONDS;
  if (raw === undefined) return null;
  const seconds = Number(raw);
  if (!Number.isSafeInteger(seconds) || seconds <= 0)
    throw Error("BUDGET_CONFIG_INVALID: SECRETARY_ALIGNMENT_PERIOD_SECONDS");
  return seconds;
}

// Very large legal periods can exceed the RFC3339 calendar. Preserve exact
// milliseconds as decimal text instead of rounding or overflowing JS Date.
function deadline(ms: bigint | null) {
  return {
    next_due_at:
      ms !== null && ms <= 253402300799999n
        ? new Date(Number(ms)).toISOString()
        : null,
    next_due_ms: ms?.toString() ?? null,
  };
}
export function alignmentSchedule(store: Store, sessionID: string) {
  return store.get<AlignmentSchedule>(
    "AlignmentSchedule",
    alignmentScheduleID(sessionID),
  );
}

/** Startup-only migration. Cadence does not invalidate the ordinary Settings
 * hash, reset a sweep cursor or grant legacy sessions any reviewed coverage. */
export function configureAlignment(
  store: Store,
  sessionID: string,
  period: number | null,
) {
  const id = alignmentScheduleID(sessionID);
  const old = store.find<AlignmentSchedule>("AlignmentSchedule", id);
  const identity = sourceIdentity(store);
  const configHash = hash(JSON.stringify([ALIGNMENT_POLICY, period]));
  if (old?.config_hash === configHash && old.genesis === identity.genesis)
    return;
  const ms = retryNow(store);
  const at = new Date(ms).toISOString();
  const row: AlignmentSchedule = {
    ...(old ? revise(old, {}) : base(id)),
    ...identity,
    schema_version: 1,
    record_type: "AlignmentSchedule",
    session_id: sessionID,
    policy_id: ALIGNMENT_POLICY,
    state: period ? "active" : "not_configured",
    config_version: (old?.config_version ?? 0) + 1,
    config_hash: configHash,
    period_seconds: period,
    effective_at: at,
    anchor_at: period ? at : null,
    ...deadline(period ? BigInt(ms) + 1000n * BigInt(period) : null),
    pending: old?.pending ?? null,
    owner_job_id: old?.owner_job_id ?? null,
    last_job_id: old?.last_job_id ?? null,
    sweep_id: old?.sweep_id ?? null,
  };
  store.commit([row]);
}

/** Called synchronously before busy gates. One O(1) mutation handles a long
 * outage. No input, wakeup, model call or memory refresh is manufactured. */
export function registerAlignmentDue(store: Store, sessionID: string) {
  const row = alignmentSchedule(store, sessionID);
  if (!row.period_seconds || !row.next_due_ms) return;
  const ms = BigInt(retryNow(store));
  const first = BigInt(row.next_due_ms);
  if (ms < first) return;
  const period = BigInt(row.period_seconds) * 1000n;
  const extra = (ms - first) / period;
  const last = first + period * extra;
  const old = row.pending;
  const pending = {
    id:
      old?.id ??
      stableID(`alignment-due:${row.id}:${row.config_version}:${first}`),
    config_version: old?.config_version ?? row.config_version,
    first_due_at: old?.first_due_at ?? new Date(Number(first)).toISOString(),
    last_due_at: new Date(
      Math.max(Number(last), old ? Date.parse(old.last_due_at) : -Infinity),
    ).toISOString(),
    coalesced: (old ? old.coalesced + 1 : 0) + Number(extra),
  };
  store.commit([revise(row, { ...deadline(last + period), pending })]);
}
