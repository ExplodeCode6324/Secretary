import { isDeepStrictEqual as equal } from "node:util";
import type {
  Session,
  Context,
  Consciousness,
  CompactionJob,
  OperationLogRecord,
  Input,
  SettingsApplication,
} from "./contracts.ts";
import { attachmentTag } from "./attachment-form.ts";
import type { AgentMessage } from "./model.ts";
import type { Store, Stored } from "./store.ts";
import { checkHistoryTools } from "./history-tools.ts";
import { historicalOriginals, type HardInput } from "./crop-originals.ts";
import {
  validateHardTools,
  verifyStagedTools,
  type HardToolPlan,
} from "./hard-tool-result.ts";
import {
  capTokens,
  validTrimAudit,
  type TrimBasis,
  type ForcedGroup,
} from "./crop-audit.ts";
import { replayForced } from "./forced-history.ts";
import type { RequestBudget } from "./budget.ts";

export function requireCrop(value: unknown): asserts value {
  if (!value) throw Error("CONTEXT_CROP_PROOF_MISMATCH");
}
export function sameBytes(a: unknown, b: unknown) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export type CropOwner = {
  session: Session;
  checkpoint: Context;
  cs: Consciousness;
  attached: boolean;
};
type Audit = {
  job_id: string | null;
  target_reached: boolean;
  before: RequestBudget;
  after: RequestBudget;
};
type HardAudit = Audit & {
  basis: TrimBasis;
  forced_groups: ForcedGroup[];
  version: number;
  mode: string;
  session_id: string;
  intent_event_id: string;
  source_context_id: string;
  loop_id: string | null;
  considered_journal_sequence: number;
  journal_digest: string;
  indexed_sequence: number | null;
  cap_tokens: number;
  protected_from_index: number;
  hard_limit_reached: boolean;
  result: string;
  hard_inputs: HardInput[];
  reply_event_ids: string[];
  continuation_event_ids: string[];
};
// A pending pressure decision belongs to its original boundary. Rebind
// only through the matching Session transition and its actual issuing owner.
export function permitsPressureRebind(
  boundary: Store,
  owner: CropOwner,
  original: Session,
  at: number,
) {
  const { session, checkpoint, cs } = owner;
  if (
    session.active_loop_id ||
    original.id !== session.id ||
    cs.session_id !== session.id ||
    original.consciousness_id !== cs.id ||
    session.consciousness_id !== cs.id ||
    session.last_context_id !== checkpoint.id ||
    checkpoint.session_id !== session.id
  )
    return false;
  return boundary.projectionFrames.slice(at + 1).some((frame) => {
    const change = frame.mutations.find(
      (m) => m.object_type === "Session" && m.object_id === session.id,
    );
    if (!change) return false;
    const next = boundary.read<Session>(change.snapshot);
    if (
      next.id !== session.id ||
      next.active_loop_id ||
      next.last_context_id !== checkpoint.id ||
      next.consciousness_id !== cs.id
    )
      return false;
    return frame.log_records.some((event) => {
      if (event.event_type === "settings.applied" && event.actor === "HOST") {
        const application = frame.mutations.find(
          (m) =>
            m.object_type === "SettingsApplication" &&
            m.object_id === checkpoint.settings_application_id &&
            m.object_id === cs.settings_application_id,
        );
        if (!application) return false;
        const app = boundary.read<SettingsApplication>(application.snapshot);
        const payload = boundary.read<{
          application_id: string;
          context_id: string;
        }>(event.payload);
        return (
          app.id === application.object_id &&
          app.state === "APPLIED" &&
          app.session_id === session.id &&
          app.context_id === checkpoint.id &&
          payload.application_id === app.id &&
          payload.context_id === checkpoint.id
        );
      }
      if (
        event.event_type !== "input.withdrawn" ||
        event.actor !== "MASTER_UI" ||
        event.scope.session_id !== session.id ||
        !original.active_loop_id ||
        checkpoint.loop_id !== original.active_loop_id
      )
        return false;
      const input = boundary.read<Input>(event.payload);
      return (
        input.session_id === session.id &&
        input.loop_id === original.active_loop_id &&
        input.state === "WITHDRAWN" &&
        original.claimed_input_ids.includes(input.id) &&
        frame.mutations.some(
          (m) =>
            m.object_type === "Input" &&
            m.object_id === input.id &&
            equal(m.snapshot, event.payload),
        )
      );
    });
  });
}

function validateHard(
  store: Store,
  boundary: Store,
  owner: CropOwner,
  event: OperationLogRecord,
  hard: HardAudit,
  prefix: AgentMessage[],
  replacement: AgentMessage[],
  issued: number | HardToolPlan[],
) {
  const { session, checkpoint } = owner;
  requireCrop(validTrimAudit(hard));
  const intent = boundary.eventById(hard.intent_event_id);
  const authorized = (e: OperationLogRecord) =>
    e.actor === "HOST" &&
    e.stream === "MAIN" &&
    e.scope.session_id === session.id &&
    e.scope.task_id === null &&
    e.scope.execution_id === null;
  const reached = hard.after.estimated_tokens <= capTokens(hard.after);
  requireCrop(
    intent &&
      authorized(intent) &&
      authorized(event) &&
      intent.event_type === "context.hard_limit_intent" &&
      hard.version === 1 &&
      hard.mode === "HARD_CAP" &&
      hard.session_id === session.id &&
      hard.source_context_id === checkpoint.id &&
      hard.loop_id === session.active_loop_id &&
      hard.protected_from_index ===
        (session.active_loop_id && checkpoint.loop_id === session.active_loop_id
          ? checkpoint.protected_from_index
          : checkpoint.messages.length) &&
      hard.considered_journal_sequence === boundary.sequence &&
      hard.journal_digest === boundary.digest &&
      hard.cap_tokens === capTokens(hard.after) &&
      hard.hard_limit_reached === reached &&
      hard.result === (reached ? "REACHED" : "UNATTAINED"),
  );
  const decision = boundary.read<{
    basis: TrimBasis;
    version: number;
    mode: string;
    considered_journal_sequence: number;
    journal_digest: string;
    session_id: string;
    source_context_id: string;
    loop_id: string | null;
    protected_from_index: number;
  }>(intent.payload);
  const at = decision.considered_journal_sequence;
  requireCrop(
    decision.version === 1 &&
      decision.mode === "HARD_CAP" &&
      decision.session_id === session.id &&
      at < boundary.sequence &&
      boundary.journalDigestAt(at) === decision.journal_digest &&
      boundary.projectionFrames[at].log_records.some(
        (e) => e.event_id === intent.event_id,
      ),
  );
  const original = boundary
    .recordsAt<Session>("Session", at)
    .find((s) => s.id === session.id);
  const source = boundary.get<Context>("Context", decision.source_context_id);
  requireCrop(
    original &&
      (decision.basis === "HISTORY" ||
        (decision.basis === "MAIN_REQUEST" &&
          original.state === "RUNNING" &&
          original.active_loop_id &&
          original.active_loop_id === source.loop_id)) &&
      (hard.basis === "HISTORY" ||
        (decision.basis === "MAIN_REQUEST" &&
          session.state === "RUNNING" &&
          session.active_loop_id &&
          session.active_loop_id === checkpoint.loop_id)) &&
      original.last_context_id === source.id &&
      original.active_loop_id === decision.loop_id &&
      source.session_id === session.id &&
      source.capture_kind === "CHECKPOINT" &&
      source.purpose === "MAIN" &&
      source.revision === 1 &&
      decision.protected_from_index ===
        (original.active_loop_id && original.active_loop_id === source.loop_id
          ? source.protected_from_index
          : source.messages.length),
  );
  for (const e of boundary.logs) {
    if (e.sequence <= intent.sequence || e.scope.session_id !== session.id)
      continue;
    requireCrop(e.event_type !== "context.hard_limit_intent");
    requireCrop(e.event_type !== "context.hard_limit");
  }
  // Pending decisions cannot be reused for a new claim. Only an authorized
  // withdrawal or Settings activation may replace the original boundary.
  if (
    original.active_loop_id !== session.active_loop_id ||
    (!session.active_loop_id && original.last_context_id !== checkpoint.id)
  ) {
    requireCrop(permitsPressureRebind(boundary, owner, original, at));
  }
  const inputs = hard.hard_inputs,
    replies = hard.reply_event_ids,
    tools = hard.continuation_event_ids;
  if (!hard.job_id) return;
  const identify =
    inputs.length || replies.length
      ? historicalOriginals(boundary, session.id, prefix)
      : undefined;
  let i = 0,
    r = 0;
  const afterSafe = [...prefix.keys()].filter((pos) => {
    const proof = identify?.(prefix[pos]);
    if (proof && "input" in proof && equal(proof.input, inputs[i])) {
      i++;
      return false;
    }
    if (proof && "reply" in proof && proof.reply === replies[r]) {
      r++;
      return false;
    }
    return true;
  });
  requireCrop(i === inputs.length && r === replies.length);
  const survivors = replayForced(
    boundary,
    session.id,
    owner.cs.id,
    prefix,
    hard.forced_groups,
    afterSafe,
  );
  validateHardTools(store, session.id, survivors, replacement, tools, issued);
}

export type CropRules = {
  history: (
    store: Store,
    owner: CropOwner,
    source: AgentMessage[],
    normalized: boolean,
  ) => AgentMessage[];
  ordinary: (
    store: Store,
    owner: CropOwner,
    cs: Consciousness,
    source: AgentMessage[],
    replacement: AgentMessage[],
  ) => void;
};

export function validatePublication(
  store: Store,
  boundary: Store,
  owner: CropOwner,
  records: Stored[],
  events: OperationLogRecord[],
  issued: number | HardToolPlan[],
  rules: CropRules,
) {
  const { session, cs: prior, checkpoint } = owner;
  const changes = records.filter(
    (r): r is Consciousness => r.record_type === "Consciousness",
  );
  const jobs = records.filter(
    (r): r is CompactionJob => r.record_type === "CompactionJob",
  );
  // Ordinary and hard removals need separate jobs, evidence and frames.
  const audit = events.filter(
    (e) =>
      e.event_type === "context.compacted" ||
      e.event_type === "context.hard_limit",
  );
  requireCrop(audit.length === 1 && audit[0].actor === "HOST");
  const event = audit[0];
  const hard = event.event_type === "context.hard_limit";
  const payload = boundary.read<Audit>(event.payload);
  if (typeof issued !== "number")
    verifyStagedTools(store, session.id, issued, events);
  if (payload.job_id === null) {
    requireCrop(
      hard &&
        !jobs.length &&
        !changes.length &&
        !events.some((e) => e.event_type === "main.memory.continuation"),
    );
    return validateHard(
      store,
      boundary,
      owner,
      event,
      payload as HardAudit,
      [],
      [],
      issued,
    );
  }
  const cs = changes[0],
    job = jobs[0],
    map = cs?.context_compaction;
  requireCrop(
    changes.length === 1 &&
      jobs.length === 1 &&
      map &&
      prior.id === session.consciousness_id &&
      cs.revision === prior.revision + 1 &&
      job.revision === 1 &&
      job.session_id === session.id &&
      job.base_revision === prior.revision &&
      job.mode === "CONTEXT_COMPACTION" &&
      job.state === "COMMITTED" &&
      map.job_id === job.id &&
      payload.job_id === job.id &&
      job.policy_id === payload.before.policy_id &&
      payload.target_reached === job.target_reached &&
      payload.after.estimated_tokens < payload.before.estimated_tokens &&
      job.source_end_sequence === (prior.covered_event_sequence ?? 0) &&
      map.source_end_sequence === job.source_end_sequence &&
      !job.source_event_ids.length &&
      !job.covered_event_ids.length &&
      !job.validation_errors.length &&
      equal(job.source_refs, [map.source_ref]) &&
      equal(job.candidate_ref, map.messages_ref) &&
      !boundary.firstSequence("CompactionJob", job.id) &&
      (typeof issued !== "number" ||
        store.firstSequence("CompactionJob", job.id) === issued),
  );
  requireCrop(
    equal(cs, {
      ...prior,
      revision: cs.revision,
      updated_at: cs.updated_at,
      context_compaction: map,
      ...(!hard && cs.input_projection_ref
        ? { input_projection_ref: cs.input_projection_ref }
        : {}),
    }),
  );
  const source = boundary.read<AgentMessage[]>(map.source_ref);
  const replacement = boundary.read<AgentMessage[]>(map.messages_ref);
  const raw = boundary.read<AgentMessage[]>(checkpoint.raw_context);
  const at =
    session.active_loop_id && checkpoint.loop_id === session.active_loop_id
      ? checkpoint.protected_from_index
      : raw.length;
  requireCrop(
    at !== undefined &&
      source.length > 0 &&
      source.length === at &&
      sameBytes(source, raw.slice(0, at)) &&
      !sameBytes(source, replacement) &&
      (map.attachment_form_version === 1) === source.some(attachmentTag),
  );
  checkHistoryTools(source);
  checkHistoryTools(replacement);
  if (hard) {
    const prefix = rules.history(boundary, owner, source, true);
    validateHard(
      store,
      boundary,
      owner,
      event,
      payload as HardAudit,
      prefix,
      replacement,
      issued,
    );
  } else {
    requireCrop(
      !events.some((e) => e.event_type === "main.memory.continuation"),
    );
    rules.ordinary(boundary, owner, cs, source, replacement);
  }
}
