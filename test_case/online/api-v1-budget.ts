// Bound the first and retry tiers before Core plans and freezes each call.
export function configureApiOutputBudget(limit: number) {
  if (!Number.isSafeInteger(limit) || limit < 1)
    throw Error("INVALID_LIVE_OUTPUT_LIMIT");
  for (const role of ["MAIN", "TASK", "EXTRACTION", "SUMMARY", "ALIGNMENT"]) {
    const prefix = "SECRETARY_" + role;
    process.env[prefix + "_REQUEST_OUTPUT_TOKENS"] = String(limit);
    if (role === "MAIN" || role === "TASK")
      process.env[prefix + "_OUTPUT_TOKENS"] = String(limit);
    if (role === "SUMMARY" || role === "ALIGNMENT")
      process.env[prefix + "_RETRY_REQUEST_OUTPUT_TOKENS"] = String(limit);
  }
}
