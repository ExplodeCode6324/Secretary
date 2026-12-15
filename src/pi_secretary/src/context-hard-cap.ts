import { budgetConfig, requestBudget } from "./budget.ts";
import type { BuildCompactionArgs } from "./context-projection.ts";
import type { AgentMessage } from "./model.ts";
import {
  capTokens,
  mayTrim,
  type TrimBasis,
  type ForcedGroup,
} from "./crop-audit.ts";
import {
  controlMessages,
  historySegments,
  forcedUnits,
} from "./forced-history.ts";
import { historicalOriginals, type HardInput } from "./crop-originals.ts";
import { checkHistoryTools } from "./history-tools.ts";
import {
  planHardTool,
  stageHardTools,
  type HardToolPlan,
} from "./hard-tool-result.ts";

export { capTokens } from "./crop-audit.ts";
export type HardCapArgs = BuildCompactionArgs & {
  indexedSequence: number | null;
  basis: TrimBasis;
};

export function selectHardCap(
  args: HardCapArgs,
  history: AgentMessage[],
  current: AgentMessage[],
  project: (prefix: AgentMessage[]) => AgentMessage[],
) {
  const { store, sessionID, model, budgetOptions } = args;
  const before = requestBudget(model, current, budgetOptions);
  const watermark = store.sequence;
  const eligible =
    args.searchReady &&
    args.indexedSequence !== null &&
    args.indexedSequence >= watermark;
  const hard_inputs: HardInput[] = [],
    reply_event_ids: string[] = [];
  const pointers = new Map<number, HardToolPlan>();
  const unchanged = {
    replacement: history,
    projected: current,
    after: before,
    hard_inputs: [] as HardInput[],
    reply_event_ids: [] as string[],
    plans: [] as HardToolPlan[],
    forced_groups: [] as ForcedGroup[],
  };
  let best = unchanged;
  checkHistoryTools(history);
  const trimming = mayTrim(args.basis, before);
  if (trimming) {
    const controls = controlMessages(store, sessionID, history);
    // Preserve the exact best raw preimage. Mapping a planned pointer before
    // taking coordinates would attest a body that was never published.
    const all = [...history.keys()];
    let safe = {
      raw: all,
      pointers: new Map<number, HardToolPlan>(),
      choice: unchanged,
    };
    function measure(
      raw: number[],
      markers: Map<number, HardToolPlan>,
      inputs: HardInput[],
      replies: string[],
      groups: ForcedGroup[],
    ) {
      const replacement: AgentMessage[] = [],
        plans: HardToolPlan[] = [];
      const { positions, orphan } = historySegments(
        history,
        controls,
        raw,
        groups,
      );
      for (const pos of positions) {
        const plan = markers.get(pos);
        if (plan) plans.push(plan);
        replacement.push(plan?.replacement ?? history[pos]);
      }
      checkHistoryTools(replacement);
      const projected = project(replacement);
      const after = requestBudget(model, projected, budgetOptions);
      const choice = {
        replacement,
        projected,
        after,
        hard_inputs: [...inputs],
        reply_event_ids: [...replies],
        plans,
        forced_groups: [...groups],
      };
      if (
        after.estimated_tokens < best.after.estimated_tokens &&
        orphan === undefined
      )
        best = choice;
      return { choice, orphan };
    }
    if (eligible) {
      const proof = historicalOriginals(store, sessionID, history);
      const kept: number[] = [];
      for (const [index, message] of history.entries()) {
        const original = controls.has(message) ? undefined : proof(message);
        if (original) {
          if ("input" in original) hard_inputs.push(original.input);
          else reply_event_ids.push(original.reply);
        } else {
          const plan =
            message.role === "toolResult" &&
            planHardTool(store, sessionID, history, index);
          if (
            !plan ||
            Buffer.byteLength(JSON.stringify(plan.replacement)) >=
              Buffer.byteLength(JSON.stringify(message))
          ) {
            kept.push(index);
            continue;
          }
          pointers.set(index, plan);
          kept.push(index);
        }
        const raw = kept.concat(all.slice(index + 1));
        const { choice, orphan } = measure(
          raw,
          pointers,
          hard_inputs,
          reply_event_ids,
          [],
        );
        if (choice.after.estimated_tokens < safe.choice.after.estimated_tokens)
          safe = { raw, pointers: new Map(pointers), choice };
        if (choice.after.estimated_tokens <= capTokens(choice.after)) {
          // Only a still-removable dependent reply can close this gap in
          // the safe pass. A retained call group needs the forced pass now,
          // before any other user turn is consumed.
          if (
            orphan === undefined ||
            orphan <= index ||
            !proof(history[orphan])
          )
            break;
        }
      }
    }
    if (best.after.estimated_tokens > capTokens(best.after)) {
      const groups: ForcedGroup[] = [];
      const { raw, pointers: markers, choice } = safe;
      for (const group of forcedUnits(
        store,
        sessionID,
        args.consciousness.id,
        raw.map((pos) => history[pos]),
        controls,
      )) {
        groups.push(group);
        measure(
          raw,
          markers,
          choice.hard_inputs,
          choice.reply_event_ids,
          groups,
        );
        if (best.after.estimated_tokens <= capTokens(best.after)) break;
      }
    }
  }
  const { after } = best;
  if (store.sequence !== watermark) throw Error("CROP_WATERMARK_MISMATCH");
  const reasons: string[] = [];
  if (trimming && after.estimated_tokens > capTokens(after)) {
    if (!eligible)
      reasons.push(
        args.indexedSequence === null || !args.searchReady
          ? "SEARCH_NOT_READY"
          : "SEARCH_LAG",
      );
    reasons.push("PRESERVED_CONTEXT_EXCEEDS_HARD_LIMIT");
  }
  return {
    ...best,
    source: args.messages.slice(0, args.protectedFromIndex),
    changed: after.estimated_tokens < before.estimated_tokens,
    before,
    reasons,
    capTokens: capTokens(after),
    targetReached: after.occupancy <= budgetConfig().target,
    continuation_event_ids: best.plans.map((p) => p.eventID),
    continuations: stageHardTools(store, sessionID, best.plans),
  };
}
