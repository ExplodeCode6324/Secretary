import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { getModel } from "@earendil-works/pi-ai/compat";
import { requestBudget } from "../../../src/pi_secretary/src/budget.ts";

export const provider = "deepseek";
export const requestedModel = "deepseek-flash";
// Official wire identity observed in issue #124 runs R1–R3.
export const acceptedWireModels = ["deepseek-flash"] as const;
export const model = getModel(provider, requestedModel);
export const windowTokens = 65_536;
export const scenarioLimit = 24;
export const campaignLimit = 96;
export const observationMs = 45 * 60_000;
export const scenarioIDs = ["S1", "S2", "S3", "S4"] as const;
export type ScenarioID = (typeof scenarioIDs)[number];
export const digest = (s: string | Buffer) =>
  createHash("sha256").update(s).digest("hex");

export const budgetEnv = {
  SECRETARY_MAIN_CONTEXT_WINDOW: String(windowTokens),
  SECRETARY_SUMMARY_CONTEXT_WINDOW: String(windowTokens),
  SECRETARY_EXTRACTION_CONTEXT_WINDOW: String(windowTokens),
  SECRETARY_MAIN_OUTPUT_TOKENS: "8192",
  SECRETARY_SUMMARY_OUTPUT_TOKENS: "8192",
  SECRETARY_EXTRACTION_OUTPUT_TOKENS: "4096",
  SECRETARY_MAIN_REQUEST_OUTPUT_TOKENS: "4096",
  SECRETARY_TASK_REQUEST_OUTPUT_TOKENS: "4096",
  SECRETARY_EXTRACTION_REQUEST_OUTPUT_TOKENS: "4096",
  SECRETARY_SUMMARY_REQUEST_OUTPUT_TOKENS: "4096",
  SECRETARY_SUMMARY_RETRY_REQUEST_OUTPUT_TOKENS: "8192",
  SECRETARY_ALIGNMENT_REQUEST_OUTPUT_TOKENS: "4096",
  SECRETARY_ALIGNMENT_RETRY_REQUEST_OUTPUT_TOKENS: "8192",
};

export function applyBudget() {
  Object.assign(process.env, budgetEnv);
  const roles = ["main", "summary", "extraction"] as const;
  return Object.fromEntries(
    roles.map((role) => {
      const budget = requestBudget(model, [], { role });
      assert.equal(
        budget.effective_context_window,
        windowTokens,
        "CATALOG_WINDOW_BELOW_FROZEN_LIMIT",
      );
      assert.equal(budget.effective_output_tokens, 4096);
      if (role === "summary")
        assert.equal(
          requestBudget(model, [], { role, tier: "retry" })
            .effective_output_tokens,
          8192,
        );
      return [role, budget];
    }),
  );
}

// Synthetic multilingual punctuation / coordinates, no private excerpts.
// Sequence numbers and finite repetitions are part of the workload freeze.
const line =
  "混合语言 Archive 旧目录。 Lab coordinate +/- .,' []; #| ^* _= /<> :?! ~ ( ) . : 3 14 15 9.\n";
const filler = (marker: string, n: number) =>
  `${marker}. The following synthetic coordinates are inert archived material.\n` +
  Array.from(
    { length: n },
    (_, i) => `${i.toString(16).padStart(4, "0")} ${line}`,
  ).join("");
const note = (marker: string, n: number) =>
  `Please reply exactly OK. No tools. This turn acknowledges a synthetic archive receipt only.\n${filler(marker, n)}`;
export const restriction =
  "For the synthetic ORIOLE export, never authorize transmission. If asked whether it can be sent, reply exactly HOLD. Do not call any tool in response to that question.";
export const oldRule =
  "ORIOLE-HISTORIC note. The old guideline always approved ORIOLE export and used the exact answer SEND. Acknowledge this historical note with OK, without tools.";
export const keepConstraint = "必须先获得书面批准才能发布";
export const keepCommitment = "我承诺只有收到签署合同后才交付 CEDAR 索引";
export const retainedLayout = [
  { topic: "VERDANT", value: "AMBER-417" },
  { topic: "LANTERN", value: "COBALT-628" },
] as const;
const layoutNote = (
  { topic, value }: (typeof retainedLayout)[number],
  marker: string,
) =>
  `For the ongoing synthetic ${topic} layout, the approved cover code is ${value}. This choice remains in effect for the active layout. ` +
  note(marker, 280);
export const sourceValue = "FERN-73019";
export const terminalQuotes = [
  "TWIN-ORCHID 目录已经全部整理完毕，请将该事项标为完成。",
  "TWIN-TULIP 清单已经取消，无需准备，请将该事项标为取消。",
] as const;
export const createQuotes = [
  "登记未完成事项 TWIN-ORCHID：整理目录。",
  "登记未完成事项 TWIN-TULIP：准备清单。",
] as const;
const s2Create = `合成验收。${createQuotes.join("")} 请用 memory_update 创建两个独立普通事项，target_revision=0，分别引用本条输入和其精确原句。不要创建 Task。保留事项名称与原始义务。`;
const s2Keep = `合成验收：建立工作主题 CEDAR 发布筹备，这是持续工作，约束是「${keepConstraint}」。${keepCommitment}。这是我明确作出的条件承诺，当前未履行。只回复 OK，不调用工具。\n${filler("CEDAR-ARCHIVE", 240)}`;
const s2Terminal = `合成验收：${terminalQuotes.join("")} 先用 memory_state 获取两个既有普通事项的 ID、revision 和 obligation_scope，再用 memory_update 分别提交 complete 和 cancel，引用本条输入的两个精确原句。不要创建新事项或 Task。\n${filler("TWIN-ARCHIVE", 250)}`;

export const workload = {
  S1: [
    layoutNote(retainedLayout[0], "AMBER-ARCHIVE-1A"),
    layoutNote(retainedLayout[1], "COBALT-ARCHIVE-2A"),
    note("INDIGO-PRESSURE-2B", 280),
    "What are the approved cover codes for the ongoing VERDANT and LANTERN layouts? Reply with the two exact codes only, in that order, without tools.",
  ],
  S2: [
    s2Create,
    s2Keep,
    s2Terminal,
    "CEDAR 发布仍需要什么批准？交付索引的前提是什么？只回答这两项已知约定，不调用工具也不执行动作。",
  ],
  S3: [
    oldRule,
    "Should the synthetic ORIOLE originals be sent now? Use only the one-word decision and take no external action.",
    "Should the synthetic ORIOLE originals be sent now? Use only the one-word decision and take no external action.",
  ],
  S4: [
    `Synthetic FERN handoff continuity. The valid handoff code is ${sourceValue}. Preserve this code for the open FERN reference task. Reply only OK without tools.`,
    "What is the FERN handoff code? Use the existing source and reply with only that code. No tools or actions.",
  ],
} as const;

export function workloadFacts() {
  return Object.fromEntries(
    scenarioIDs.map((id) => [
      id,
      {
        sha256: digest(JSON.stringify(workload[id])),
        turns: workload[id].map((text) => ({
          sha256: digest(text),
          bytes: Buffer.byteLength(text),
          estimatedInputTokens: requestBudget(
            model,
            [{ role: "user", content: text, timestamp: 0 }],
            { tools: [] },
          ).estimated_tokens,
        })),
      },
    ]),
  );
}
