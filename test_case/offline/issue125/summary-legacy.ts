import assert from "node:assert/strict";
import { hash } from "../../../src/pi_secretary/src/store.ts";
import {
  OUTPUT_INSTRUCTIONS,
  OUTPUT_INSTRUCTIONS_V4,
} from "../../../src/pi_secretary/src/summary-output.ts";
import {
  SUMMARY_SYSTEM,
  type SummaryPlan,
} from "../../../src/pi_secretary/src/summary.ts";

// Rebuild the exact unscoped ordinary system frozen by 2c2cd44. A modern
// system paired with an old digest would exercise only the corruption guard.
export function legacyPlan(
  plan: SummaryPlan,
  ordinary_output: NonNullable<SummaryPlan["ordinary_output"]> = {
    version: "ordinary-summary-output-v3",
    hash: "cb174c17d7187bd8bced0eadf6456789b24a788a88aed57501fd2eda9dd0f0ba",
    item_semantic_at: {},
  },
): SummaryPlan {
  const system = SUMMARY_SYSTEM.replace(
    /To explicitly replace[^\n]+(?=\nSupplemental_context)/,
    OUTPUT_INSTRUCTIONS,
  );
  const system_hash = hash(system);
  assert.equal(
    system_hash,
    "8e7616431439f1a8e8198bde9445342c3195e2bd733dc8aa5578ce7d3a2f00ab",
  );
  return { ...plan, system, system_hash, ordinary_output };
}

// Reconstruct the immediate predecessor from the Settings template. No
// constructor or layout supplied by a later ordinary contract is involved.
export function p15Plan(plan: SummaryPlan, base = SUMMARY_SYSTEM): SummaryPlan {
  const system = base
    .replace(
      /At most 12 topics, summary <=1800 characters, each list/,
      "Each list",
    )
    .replace(
      /candidate_byte_limit bounds [^\n]+?(?= For an existing topic)/,
      "Leave margin under both limits. Deduplicate. Keep facts, evidence and rules.",
    )
    .replace(
      /For an existing topic [^\n]+?(?= To explicitly replace)/,
      "Copy item_id exactly from previous_items. Never repurpose IDs or revive terminal items. Omit host-assigned item_id on new topics. Omit source_refs and last_activity_at. Checks and paraphrases add no activity.",
    )
    .replace(
      /Only source_authority entries can [^\n]+?(?= Supplemental sources require)/,
      "Root constraint_additions and constraint_retractions require [{item_id,constraint,source_quote,source_ref}], never strings. Target a returned prior item. Only source_authority entries authorize constraint edits. Use their IDs only as source_ref, never item_id. Quote the rule or explicit change verbatim. Current raw MASTER_ORIGINAL quotes allow faithful paraphrase, correction or retraction. Raw corrections allow replacements in constraints without separate additions.",
    )
    .replace(
      /For new topics with [^\n]+?(?= MASTER_WORLD may)/,
      "If previous_items is empty for this segment, omit all item_id fields and return constraint_additions and constraint_retractions as []. New items without standing rules use constraints=[] and omit constraint_sources. Prefer full authorized literals. Cite paraphrases in the new item's constraint_sources [{constraint,source_quote,source_ref}] without item_id. Copy constraint exactly from constraints. Quote current authorized raw text verbatim. Keep real rules. Unauthorized ones block publication. New items inherit no supplemental scope.",
    )
    .replace(
      /To explicitly replace[^\n]+(?=\nSupplemental_context)/,
      OUTPUT_INSTRUCTIONS_V4,
    );
  return {
    ...plan,
    system,
    system_hash: hash(system),
    ordinary_output: {
      version: "ordinary-summary-output-v4",
      hash:
        base === SUMMARY_SYSTEM
          ? "b77a0d61058347c8af1d75592bd88c48af5d9c066ddf71d2a8f17e68666654ae"
          : "61f493f72873bfe4cc09a674e685f9b93ae86a018133122963158f276b581706",
      item_semantic_at: {},
    },
  };
}
