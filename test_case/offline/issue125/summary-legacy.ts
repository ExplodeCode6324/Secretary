import assert from "node:assert/strict";
import { hash } from "../../../src/pi_secretary/src/store.ts";
import { OUTPUT_INSTRUCTIONS } from "../../../src/pi_secretary/src/summary-output.ts";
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
