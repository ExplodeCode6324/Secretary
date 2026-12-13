/** The review and authority modules implement opposite sides of this host-only
 * interface. No callback, proposal or store capability is exposed to a tool. */
import type { Api, AssistantMessage, Model } from "@earendil-works/pi-ai";
import type {
  AlignmentFinding,
  AlignmentJob,
  AlignmentLane,
  AlignmentSweep,
  ObjectRef,
  OperationLogRecord,
  WorkItem,
} from "./contracts.ts";
import type { Store, Stored } from "./store.ts";
import type { SourceRead, SourceRef } from "./memory-sources.ts";
import type { StreamFn } from "./model.ts";
import type { WorldEdit } from "./world-accept.ts";
import type { World } from "./world.ts";

export const ALIGNMENT_POLICY = "alignment-v1";
export type AlignmentPatch = Partial<
  Pick<
    AlignmentJob,
    | "stage"
    | "lane"
    | "sweep_id"
    | "selection_ref"
    | "read_ref"
    | "dependencies_ref"
    | "candidate_ref"
  >
>;

export interface AlignmentContext {
  readonly store: Store;
  readonly world?: World;
  readonly sessionID: string;
  readonly job: AlignmentJob;
  readonly sweep?: AlignmentSweep;
  readonly model: Model<Api>;
  checkpoint(patch: AlignmentPatch): AlignmentJob;
  judge(
    messages: Parameters<StreamFn>[1]["messages"],
    maxTokens?: number,
  ): Promise<AssistantMessage>;
}

export interface AlignmentChanges {
  state: "COMMITTED" | "NO_CHANGE";
  records?: Stored[];
  events?: OperationLogRecord[];
}
export type AlignmentOutcome =
  { yield: true } | { publish: () => AlignmentChanges };
export type AlignmentRunner = (
  ctx: AlignmentContext,
) => Promise<AlignmentOutcome>;
export class AlignmentStale extends Error {}

// These are different diagnostics for the same lack of progress on a
// confirmed response. Neither permits reusing that response as a judgment.
export function invalidAlignmentResponse(message: string | null) {
  return /^(?:Error: )?ALIGNMENT_(?:JUDGMENT_INVALID(?::[A-Z]+)?|RESPONSE_INCOMPLETE)$/.test(
    message ?? "",
  );
}

/** Submitted claims are untrusted data until the authority module authenticates
 * the selected originals. details_ref retains the full proposal and evidence. */
export interface AlignmentProposal {
  target_kind: AlignmentFinding["target_kind"];
  target_id?: string;
  target_revision?: number;
  change:
    | "create"
    | "field_patch"
    | "progress"
    | "waiting"
    | "partial"
    | "complete"
    | "cancel"
    | "world"
    | "pointer"
    | "conflict"
    | "keep";
  source_id: string;
  quote: string;
  scope: string;
  reason: string;
  text?: string;
  residual_scope?: string;
  task_refs?: string[];
  /** Optional presentation fixes for a single Master waiting instruction. */
  resolution?: {
    summary_from?: string;
    answered_question?: { index: number; preimage: string };
  };
  patch?: {
    field:
      | "summary"
      | "decisions"
      | "constraints"
      | "source_refs"
      | "open_questions";
    preimage: string | string[] | ObjectRef[] | null;
    value: string | string[] | null;
    index?: number;
    replace?: { from: string; to: string };
  };
  item?: Partial<WorkItem>;
  world_change?: WorldEdit;
}

/** Minimum shared CAS envelopes. The review owner can store additional private
 * cursor / context data, but consumers never need to parse raw provider text. */
export interface AlignmentSelection {
  version: 1;
  lane: AlignmentLane;
  refs: SourceRef[];
  finding_id?: string;
}
export interface AlignmentReads {
  version: 1;
  reads: SourceRead[];
}
export interface AlignmentJudgment {
  version: 1;
  judged_ids: string[];
  proposals: AlignmentProposal[];
  requested_ids?: string[];
}
export interface AlignmentFindingDetails {
  version: 1;
  proposal: AlignmentProposal;
  reason: string;
}

export interface AlignmentForwardProof {
  version: 1;
  finding_key: string;
  dependencies_hash: string;
  from_sequence: number;
  upper_event_sequence: number;
  journal_sequence: number;
  journal_digest: string;
  coverage_ref: ObjectRef;
  disposition: "PENDING" | "UNRESOLVED" | "SUPERSEDED" | "CONFIRMED";
}

export interface AlignmentAuthority {
  /** Return a new/revised finding or undefined if already disposed of.
   * The review owner includes it once in the same frame as sweep advancement. */
  observe(
    ctx: AlignmentContext,
    proposal: AlignmentProposal,
    sources: readonly SourceRead[],
    pending: readonly AlignmentFinding[],
  ): AlignmentFinding | undefined;
  /** Check a pending proof against the current authority before another
   * discovery lane can refresh the finding and erase its stale lineage. */
  verifyPending?(ctx: AlignmentContext, finding: AlignmentFinding): void;
  /** Called inside publish(). Revalidate the full proof, target and authority
   * synchronously. Include the resulting finding with any prepared mutations.
   * Separate World admission, when needed, keeps its own operation receipt. */
  prepare(
    ctx: AlignmentContext,
    finding: AlignmentFinding,
    assertForward: (finding: AlignmentFinding) => AlignmentForwardProof,
  ): AlignmentChanges;
}
export type AlignmentReview = (
  ctx: AlignmentContext,
  authority: AlignmentAuthority,
) => Promise<AlignmentOutcome>;
