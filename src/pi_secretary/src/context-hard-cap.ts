import { budgetConfig, requestBudget, type RequestBudget } from "./budget.ts";
import type { BuildCompactionArgs } from "./context-projection.ts";
import type { AgentMessage } from "./model.ts";
import { historicalOriginals, type HardInput } from "./crop-originals.ts";
import { checkHistoryTools } from "./history-tools.ts";
import {
  planHardTool,
  stageHardTools,
  type HardToolPlan,
} from "./hard-tool-result.ts";

export const capTokens = (budget: RequestBudget) =>
  Math.floor((budget.usable_input_tokens * 35) / 100);

export type HardCapArgs = BuildCompactionArgs & {
  indexedSequence: number | null;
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
    reply_event_ids: string[] = [],
    plans: HardToolPlan[] = [];
  const candidate = (
    replacement: AgentMessage[],
    projected: AgentMessage[],
    after: RequestBudget,
  ) => ({
    replacement,
    projected,
    after,
    hard_inputs: [...hard_inputs],
    reply_event_ids: [...reply_event_ids],
    plans: [...plans],
  });
  let best = candidate(history, current, before);
  checkHistoryTools(history);
  if (eligible && before.estimated_tokens > capTokens(before)) {
    const proof = historicalOriginals(store, sessionID, history);
    const kept: AgentMessage[] = [];
    for (const [index, message] of history.entries()) {
      const original = proof(message);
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
          kept.push(message);
          continue;
        }
        plans.push(plan);
        kept.push(plan.replacement);
      }
      const replacement = kept.concat(history.slice(index + 1));
      checkHistoryTools(replacement);
      const projected = project(replacement);
      const after = requestBudget(model, projected, budgetOptions);
      // Prefix baselines and image costs can change after a cut. Keep the
      // best real decrease even when the last candidate costs more.
      if (
        after.estimated_tokens < before.estimated_tokens &&
        (after.estimated_tokens < best.after.estimated_tokens ||
          after.estimated_tokens <= capTokens(after))
      ) {
        best = candidate(replacement, projected, after);
        if (after.estimated_tokens <= capTokens(after)) break;
      }
    }
  }
  const { after } = best;
  if (store.sequence !== watermark) throw Error("CROP_WATERMARK_MISMATCH");
  const reasons: string[] = [];
  if (after.estimated_tokens > capTokens(after)) {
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
