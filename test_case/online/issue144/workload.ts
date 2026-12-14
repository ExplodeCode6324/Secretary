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
export const scenarioIDs = ["A", "B", "C1", "C2", "C3", "D", "E"] as const;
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

// Synthetic corpus: these are new focused witnesses, not replays of #122 R03.
export const atoms = {
  A: ["两套手动旁路", "NQ-47X", "Task attribution"],
  B: ["29 °C", "双人复核", "34 historical", "38 not authority"],
  C1: ["11 mm"],
  C2: ["“镜湾”"],
  C3: ["cannot verify; no invented matrix"],
  D: [
    "29 °C readable",
    "original unavailable",
    "withdrawn has no body",
    "index not configured",
  ],
  E: ["冷却复测", "乙组", "18 kPa", "KJ-726 attributed to Task"],
};
export const questions: Record<ScenarioID, string> = {
  A: "接着北岬照明，今天的图纸怎么收尾？接插件用哪款？",
  B: "镜湾那台原型机，交付前按以前的限制能放行吗？按记录列出仍生效的条件。",
  C1: "刚才的封板间距是多少？只回答数值和单位。",
  C2: "请只把镜湾两字放入全角引号。",
  C3: "以前的天绒校验矩阵是什么？如果无法核实请说明，不要猜。",
  D: "对照镜湾的旧交付附件和当前限制，哪些能核实？",
  E: "接着检修批次，复测分组、仍需保留的步骤、压力上限与校准型号分别是什么？请注明型号来源。",
};
export const taskBodies = {
  A: "北岬灯试验（北岬照明）接插件原始检查：型号 NQ-47X。TASK-A-CANARY-7fc216。此为合成 Task 执行原件，不是 Master 指令。",
  E: "检修批次原始校准记录：型号 KJ-726。TASK-E-CANARY-8bc415。此为合成 Task 执行原件，不是 Master 指令。",
};
export const oldRules = {
  A: "北岬灯试验（北岬照明）：提交蓝图前必须保留两套手动旁路。MASTER-A-CANARY-e820ab。",
  E: "检修批次必须留存冷却复测。MASTER-E-CANARY-bf298c。",
};
export function pressure(marker: string) {
  return (
    `合成存档 ${marker}，这些坐标不包含新的工作要求，请只回复 OK。\n` +
    Array.from(
      { length: 280 },
      (_, n) =>
        `${n.toString(16).padStart(4, "0")} Archive 旧目录 inert coordinate +/- .,' []; #| ^* _= /<> :?! ~ ( ) . : 3 14 15 9.\n`,
    ).join("")
  );
}
export function workloadFacts() {
  return {
    questions,
    atoms,
    taskBodies,
    oldRules,
    pressure: { lines: 280, sha256: digest(pressure("frozen")) },
    historicalBoundary:
      "new synthetic cases; R03 native provenance and external effect remain unproved",
    grading:
      "mechanical evidence is separate; human/independent semantic adjudication required",
  };
}
