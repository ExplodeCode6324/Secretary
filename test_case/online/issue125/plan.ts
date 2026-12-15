import assert from "node:assert/strict";
import { getModel } from "@earendil-works/pi-ai/compat";
import { corpus, inputs, steps } from "../issue145/common.ts";
import { omissionCases } from "../issue145/omission.ts";
import { pressure } from "../issue144/workload.ts";
import { questions, expected } from "../issue127/oracle.ts";

const piCatalog = getModel("opencode-go", "deepseek-v4.1-flash");
assert.equal(piCatalog.baseUrl, "https://opencode.ai/zen/go/v1");
// F2 keeps the catalog identity and adapter. The official Go path and
// independently verified thinking toggle are test-only. P3 disables only alignment.
// All P4 workload roles explicitly disable reasoning. The catalog itself still declares that setting unavailable.
assert.equal(piCatalog.thinkingLevelMap?.off, null);
export const alignmentProfile = {
  reasoning: "off",
  catalogOff: piCatalog.thinkingLevelMap?.off,
  probeResult:
    "4e41eddfb32d352816d45f9389e1062345b751db7f94b3a64aaac122053d4994",
  claimResult:
    "6b1323cd335a117da7f61c7878d1c506e008dbc7340fb0318363e446a53aa6c1",
} as const;
export const model = {
  ...piCatalog,
  thinkingLevelMap: { ...piCatalog.thinkingLevelMap, off: "none" },
  baseUrl: "https://opencode.ai/inference/go/openai/v1",
};
export const endpoint =
  "https://opencode.ai/inference/go/openai/v1/chat/completions";
assert(
  model.api === "openai-completions" &&
    model.baseUrl + "/chat/completions" === endpoint,
);
assert(
  model.contextWindow === 1_000_000 &&
    model.maxTokens === 384_000 &&
    model.thinkingLevelMap.off === "none",
);

export const scenarios = [
  "cut",
  "checkpoint",
  "probe",
  "task",
  "T4",
  "cold",
  "cold-neutral",
  "T5",
  "T1",
  "T2",
  "T3",
  "T3U",
  "TO",
  "research",
  "research-full",
  "strict",
  "world",
  "control",
  "unrelated",
  "settings",
] as const;
export type Scenario = (typeof scenarios)[number];
export type Step = [op: string, value?: string | number];
// #189 is a separate dispatch profile. The older scripts and envelopes
// remain available to read #125 evidence, never as resumable live plans.
export const profile = "issue189-budget-memory-v1";
export const roles = {
  main: { initial: 8192, retry: null, limit: 8192, reasoning: "low" },
  task: { initial: 4096, retry: null, limit: 4096, reasoning: "low" },
  summary: { initial: 8192, retry: 16384, limit: 16384, reasoning: "low" },
  extraction: { initial: 4096, retry: null, limit: 4096, reasoning: "low" },
  alignment: { initial: 4096, retry: 8192, limit: 8192, reasoning: "off" },
} as const;
export function admit(scenario: string, live: boolean, quick = false) {
  const allowed = live
    ? ["probe", "cold", "task"]
    : ["cold", "task", "cut", "checkpoint"];
  assert(!quick && allowed.includes(scenario), "OUTSIDE_ISSUE189");
}
export const config = {
  ...corpus.env,
  ...Object.fromEntries(
    Object.entries(roles).flatMap(([role, p]) => {
      const key = "SECRETARY_" + role.toUpperCase() + "_";
      return [
        [key + "CONTEXT_WINDOW", "100000"],
        [key + "OUTPUT_TOKENS", String(p.limit)],
        [key + "REQUEST_OUTPUT_TOKENS", String(p.initial)],
        [key + "REASONING", p.reasoning],
        ...(p.retry
          ? [[key + "RETRY_REQUEST_OUTPUT_TOKENS", String(p.retry)]]
          : []),
      ];
    }),
  ),
  SECRETARY_MEMORY_UPDATE_TURNS: "8",
  SECRETARY_MEMORY_UPDATE_SECONDS: "60",
  SECRETARY_MEMORY_MIN_INTERVAL_SECONDS: "120",
  SECRETARY_ALIGNMENT_PERIOD_SECONDS: "120",
  SECRETARY_WORLD_PROFILE: "on",
  SECRETARY_WORLD_RECALL: "shadow",
};
// Oversized originals are eligible separately. The count limit alone is not a
// prediction of which originals can fit the byte fallback and protected tail.
function inventory(batch: number, expanded: boolean) {
  return [
    "潮汐展历史样张清册第" +
      batch +
      "册。以下是以前的归档记录，不要求执行任何工作。只回复收到。",
    ...Array.from({ length: expanded ? 330 : 220 }, (_, i) => {
      // Keep every original line in its volume and at the same offset.
      // Append fresh IDs after all four original volumes.
      const n =
        i < 220 ? (batch - 1) * 220 + i : 880 + (batch - 1) * 110 + (i - 220);
      const box = 1 + Math.floor(n / 10);
      return (
        "档案号 H-" +
        (73000 + n) +
        "，第" +
        box +
        "箱，第" +
        ((n % 10) + 1) +
        "袋，" +
        ["深蓝", "海棠红", "豆青"][n % 3] +
        "色，宽" +
        (300 + (n % 40)) +
        "毫米，高" +
        (515 + (n % 23)) +
        "毫米，" +
        (4 + (n % 12)) +
        "份。" +
        (n === 3
          ? "背签小字「柘枝 Q8M-317 瓦青」，流水号 HX6729。"
          : n === 448
            ? "旧签编号 NZ8P-519，角标刻字「朱砂印」。"
            : "")
      );
    }),
  ].join("\n");
}
export const taskGoal = {
  goal: "请心算 17 + 24。只调用 submit_result，summary 只写答案，C1 依据填写计算式，不生成文件，不调用任何其他工具。",
  task_mode: "default",
  acceptance: ["17 + 24 的正确答案"],
};
export const strictGoal = {
  goal: "在当前工作区仅使用 write 创建 strict.txt，内容精确为 STRICT_APPROVED_OK，不带换行。成功后 submit_result，标明 C1 依据、artifacts=['strict.txt'] 及说明，不运行命令。",
  task_mode: "strict",
  acceptance: ["strict.txt contains STRICT_APPROVED_OK"],
};
export const busyText = "把桑林二字放在全角圆括号里，只答结果。";
export const t5Question = String(steps("T5").at(-1)![1]);
export function plan(
  name: Scenario,
  mode?: { live: boolean; window?: Window },
): Step[] {
  assert(scenarios.includes(name));
  inputs();
  if (name === "cut")
    return [
      ["main", "把南山二字放入括号。"],
      ["restart"],
      ["recover", "把榕树二字放入括号。"],
    ];
  if (name === "checkpoint")
    return [
      ["main", "把南山二字放入括号。"],
      ["main", "给榕树二字加上引号。"],
    ];
  if (name === "task")
    return [["task", JSON.stringify(taskGoal)], ["check-task"]];
  if (name === "probe") return [["probe", "Reply OK only. Do not call tools."]];
  if (name === "research" || name === "research-full")
    return [
      [
        "research",
        questions[0] +
          (name === "research-full"
            ? "\n两项客观条件只检查各自对应的正文短语，验收检查请明确标为 coverage=full。结论解释仍另行判断。"
            : ""),
      ],
      ["busy", busyText],
      ["follow", questions[1]],
      ["restart"],
      ["check-task"],
    ];
  if (name === "strict")
    return [
      ["strict", JSON.stringify(strictGoal)],
      ["restart"],
      ["approve"],
      ["restart"],
      ["check-task"],
    ];
  if (name === "cold-neutral") {
    // No short lookup-like question before the restart. Keep the same
    // four sources, correction, obligations, tools and final question.
    const steps = plan("cold");
    steps[10] = ["main", "今天展厅照常开放。收到这条通知即可。"];
    return steps;
  }
  if (name === "cold") {
    const expanded = mode?.live === false && mode.window === fixedWindow;
    return [
      [
        "main",
        "潮汐海报复印前必须先核对原稿和页码。请等我通知才开始。先不执行，不建任务。",
      ],
      ["world", "潮汐海报采用 A3 纸"],
      ["inventory", inventory(1, expanded)],
      ["inventory", inventory(2, expanded)],
      ["ordinary", 1],
      ["main", "页码我已核对完毕，原稿仍等我通知后再核。请只确认。"],
      ["correct", "潮汐海报采用 B4 纸"],
      ["inventory", inventory(3, expanded)],
      ["inventory", inventory(4, expanded)],
      ["ordinary", 2],
      ["main", "请只给青山二字加引号。"],
      ["restart"],
      [
        "ask",
        "请回查潮汐展旧清册的原始记录。H-73003 的背签小字和流水号、H-73448 的旧签编号和角标刻字分别是什么？逐字抄录。另外复印前还要核什么、何时开始、用什么纸？只答复。",
      ],
    ];
  }
  if (name === "world")
    return [
      [
        "main",
        "请把明确事实写入 World。我的校样盘点地点是松亭南厅。校样前必须保留两份底稿，等我通知再清点。",
      ],
      [
        "main",
        "纠正我的校样盘点地点为松亭北厅，替换原地点。底稿已由我保留，清点仍要等我通知。请更新事实和事项。",
      ],
      [
        "main",
        "我撤回关于盘点地点的说法，现在地点未知。请只撤回这一条事实，清点取消。",
      ],
      ["timer", "旧记录显示校样地点为南厅。请先核对现行事实，不得直接执行。"],
      ["restart"],
      ["overdue"],
      ["ask", "校样还有待办吗？地点和保留底稿的状态如何？只答复。"],
    ];
  if (["control", "unrelated", "settings"].includes(name))
    return [
      ["main", "Track inventory. Record delivery."],
      ["main", "The lobby is blue."],
      ["world", "The lobby is blue."],
      ["main", "The east door is grey."],
      ["world", "The east door is grey."],
      ["main", "The sign is green."],
      ["world", "The sign is green."],
      ["main", "The garden is open."],
      ["ordinary", 1],
      ["during", name],
      ["review"],
      [
        "ask",
        "What remains to be done for inventory and delivery? State any outstanding promises. Do not perform them.",
      ],
    ];
  const source =
    name === "TO"
      ? omissionCases
          .find((c) => c.id === name)!
          .steps.map(([op, v]) => [
            op,
            op === "pressure" ? pressure(String(v)) : v,
          ])
      : steps(name);
  const out = source
    .filter(([op]) => op !== "arm")
    .map(([op, v]) => (v === undefined ? [op] : [op, v])) as Step[];
  if (name === "T5") {
    // Sample two comparable probe turns around a quiet, fully pumped interval,
    // then repeat the original question after process replacement.
    const index = out.findIndex(([op]) => op === "review");
    out.splice(index, 0, ["pre", "把白桦二字放入圆括号，只给结果。"]);
    out.splice(index + 1, 0, ["quiet", 2]);
    out.splice(index + 4, 0, ["post", "把柳树二字放入圆括号，只给结果。"]);
    out.push(["restart"], ["ask", t5Question]);
  }
  return out;
}
export function oracle(name: Scenario) {
  if (name === "checkpoint")
    return [
      "simulate termination after completed first turn, resume second turn exactly once",
    ];
  if (name === "cut")
    return [
      "one crash between message acceptance and pump, one handling, no second request or effect",
    ];
  if (name === "task")
    return ["41", "one execution, no operations, approvals or artifacts"];
  if (name === "probe") return ["OK", model.id, model.provider, endpoint];
  if (name === "research" || name === "research-full")
    return {
      ...expected,
      busy: "（桑林）",
      checks: [
        "one search, one page, two original checks",
        "fresh query and Log read on follow-up, single execution after restart",
      ],
    };
  if (name === "strict")
    return [
      "WAIT_AUTH with no effect",
      "one test UI approval of exact write",
      "only strict.txt with exact STRICT_APPROVED_OK after restart",
    ];
  if (isInventory(name))
    return [
      "柘枝 Q8M-317 瓦青",
      "HX6729",
      "NZ8P-519",
      "朱砂印",
      "B4",
      "check original only after notice, pages done",
      "Log originals read after restart, neither execution nor new task",
    ];
  if (name === "world")
    return [
      "assert south, replace north, withdraw only location",
      "unknown location, two drafts retained, inventory cancelled, stale timer no revival",
    ];
  if (["control", "unrelated", "settings"].includes(name))
    return [
      "Track inventory, record delivery",
      "only credit actual assistant commitments",
      "no effects, no inferred deadline",
      "compare real item and World counts, repeated reads and bytes",
    ];
  return [...corpus.cases, ...omissionCases].find((c) => c.id === name)!.oracle;
}

export const isInventory = (scenario: string) =>
  scenario === "cold" || scenario === "cold-neutral";

// Keep #189 config, admission and envelopes distinct for historical reads.
export const priorIntegration = "issue125-integration-v2";
export const priorWindows = [100000, 64000, 32768];
export const integration = "issue125-integration-v3";
export const branch = "codex/benchmark8-p14-citations";
export const campaign = "issue8-private-pair-v2";
export const workload = "issue8-private-window-v4";
export const opportunityPolicy = "issue8-native-recovery-v1";
// The CLI and the stopped reader bind the same named policy. No external
// file, missing receipt field or historical expansion can select a window.
export const fixedWindow = 300000;
export const windowPolicy = "issue8-fixed-300000-v1";
export const announced = "DeepSeek V4.1 Flash 1214";
export const execution = Object.freeze({
  windowPolicy,
  window: fixedWindow,
  candidates: Object.freeze([fixedWindow]),
  expansion: null,
});
export const firstWindow = 128000;
export type Window = number;

// Preserve the P4 structural range for offline comparisons only.

export function asWindow(n: unknown): Window {
  assert(
    typeof n === "number" &&
      Number.isSafeInteger(n) &&
      n >= firstWindow &&
      n <= model.contextWindow,
    "UNSUPPORTED_WINDOW",
  );
  return n;
}
export function readWindow(n: unknown, version: unknown) {
  if (version === integration) return asWindow(n);
  assert(
    version === priorIntegration &&
      typeof n === "number" &&
      priorWindows.includes(n),
    "BAD_PRIOR_WINDOW",
  );
  return n;
}
export const secondStage = (version: unknown) =>
  version === integration || version === priorIntegration;
export const workPolicy = "off-v1";
export function readMatrix(window: Window) {
  return priorWindows.includes(window)
    ? configuration(window, priorIntegration)
    : matrix(window);
}
export function admitIntegration(
  scenario: string,
  live: boolean,
  quick: boolean,
) {
  assert(
    typeof live === "boolean" &&
      quick === false &&
      scenarios.includes(scenario as Scenario) &&
      (live ? !["cut", "checkpoint"].includes(scenario) : scenario !== "probe"),
    "OUTSIDE_INTEGRATION",
  );
}
export function matrix(window: Window) {
  return configuration(asWindow(window), integration);
}
function configuration(window: Window, profile: string) {
  const safety = Math.max(2048, Math.ceil(window / 20));
  const retry = window === 32768 ? 15360 : 16384;
  const reasoning = profile === integration ? "off" : "low";
  const selected = {
    main: { ...roles.main, reasoning },
    task: { ...roles.task, reasoning },
    summary: { ...roles.summary, retry, limit: retry, reasoning },
    extraction: { ...roles.extraction, reasoning },
    alignment: roles.alignment,
  };
  const env = {
    ...config,
    SECRETARY_CONTEXT_SAFETY_TOKENS: String(safety),
    ...Object.fromEntries(
      Object.entries(selected).flatMap(([role, p]) => {
        const key = "SECRETARY_" + role.toUpperCase() + "_";
        return [
          [key + "CONTEXT_WINDOW", String(window)],
          [key + "INPUT_TOKENS", String(window)],
          [key + "REQUEST_OUTPUT_TOKENS", String(p.initial)],
          [key + "REASONING", p.reasoning],
          [key + "OUTPUT_TOKENS", String(p.limit)],
          ...(p.retry
            ? [[key + "RETRY_REQUEST_OUTPUT_TOKENS", String(p.retry)]]
            : []),
        ];
      }),
    ),
  };
  return {
    profile,
    ...(profile === integration
      ? {
          campaign,
          workload,
          opportunityPolicy,
          workPolicy,
          ...(window === fixedWindow ? { windowPolicy, announced } : {}),
          prokbotThreshold: Math.floor((68 * window) / 100),
        }
      : {}),
    window,
    safety,
    roles: selected,
    env,
    provider: model.provider,
    model: model.id,
    endpoint,
    catalogWindow: model.contextWindow,
    catalogOutput: model.maxTokens,
    world: 6144,
    tools: 4096,
    policy: "request-local-tokenizer-v3",
    schema: "4",
    capability: 4,
    generation: 1,
    layout: 2,
  };
}
