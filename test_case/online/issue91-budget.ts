import { budgetConfig } from "../../src/pi_secretary/src/budget.ts";

export function configureLiveOutputBudget(outputLimit: number) {
  if (!Number.isSafeInteger(outputLimit) || outputLimit < 1)
    throw Error("INVALID_LIVE_OUTPUT_LIMIT");
  // Configure before Core freezes normal, summary and retry budgets. A late
  // stream-only clamp would disagree with the durable request's exact ceiling.
  const caps = (["main", "task"] as const).map((role) => ({
    prefix: `SECRETARY_${role.toUpperCase()}`,
    value: Math.min(budgetConfig(role).outputLimit ?? outputLimit, outputLimit),
  }));
  for (const { prefix, value } of caps) {
    process.env[prefix + "_OUTPUT_TOKENS"] = String(value);
    process.env[prefix + "_REQUEST_OUTPUT_TOKENS"] = String(outputLimit);
  }
}
