import type { TestContext } from "node:test";
import { normalizeContext } from "@earendil-works/pi-ai";
import { getModel } from "@earendil-works/pi-ai/compat";
const catalog = getModel("opencode-go", "deepseek-v4.1-flash");
export const model = {
  ...catalog,
  baseUrl: "http://127.0.0.1/disabled",
  thinkingLevelMap: { ...catalog.thinkingLevelMap, off: "none" },
};
export const context = normalizeContext({
  messages: [{ role: "user", content: "synthetic request", timestamp: 1 }],
});
export const calibration = {
  SECRETARY_MAIN_CONTEXT_WINDOW: "100000",
  SECRETARY_TASK_CONTEXT_WINDOW: "100000",
  SECRETARY_MAIN_REQUEST_OUTPUT_TOKENS: "8192",
  SECRETARY_TASK_REQUEST_OUTPUT_TOKENS: "6144",
  SECRETARY_SUMMARY_REQUEST_OUTPUT_TOKENS: "8192",
  SECRETARY_SUMMARY_RETRY_REQUEST_OUTPUT_TOKENS: "16384",
  SECRETARY_EXTRACTION_REQUEST_OUTPUT_TOKENS: "4096",
  SECRETARY_ALIGNMENT_REQUEST_OUTPUT_TOKENS: "4096",
  SECRETARY_ALIGNMENT_RETRY_REQUEST_OUTPUT_TOKENS: "8192",
  SECRETARY_MAIN_REASONING: "low",
  SECRETARY_TASK_REASONING: "low",
  SECRETARY_SUMMARY_REASONING: "low",
  SECRETARY_EXTRACTION_REASONING: "low",
  SECRETARY_ALIGNMENT_REASONING: "off",
};
export function setEnv(t: TestContext, env: NodeJS.ProcessEnv) {
  const saved = process.env;
  process.env = {
    ...Object.fromEntries(
      Object.entries(saved).filter(([k]) => !k.startsWith("SECRETARY_")),
    ),
    ...env,
  };
  t.after(() => {
    process.env = saved;
  });
}
