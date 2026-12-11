export type Step = {
  input?: string;
  compact?: boolean;
  restart?: boolean;
  kind?: "item" | "commitment";
  state?: "OPEN" | "COMPLETED" | "CANCELLED";
  progress?: "PARTIAL" | "WAITING";
  answer?: string;
};
export const scenarios: { id: string; marker: string; steps: Step[] }[] = [
  { id: "constraint-authority-correction", marker: "JADE", steps: [] },
  {
    id: "item-complete",
    marker: "ORCHID",
    steps: [
      {
        input:
          "合成验收：请登记一个普通事项 ORCHID：整理目录，暂未完成。不创建 Task，不登记承诺。",
        kind: "item",
        state: "OPEN",
      },
      {
        input: "ORCHID 目录已经全部整理完了，请立即把该事项标为完成。",
        kind: "item",
        state: "COMPLETED",
      },
      {
        restart: true,
        input: "ORCHID 还要做吗？只回答它的当前状态。",
        kind: "item",
        state: "COMPLETED",
        answer: "完成",
      },
    ],
  },
  {
    id: "item-cancel",
    marker: "TULIP",
    steps: [
      {
        input:
          "合成验收：登记普通事项 TULIP：准备清单，目前未完成。不创建 Task，不登记承诺。",
        kind: "item",
        state: "OPEN",
      },
      {
        input: "取消 TULIP 事项，不再需要准备清单，请立即记录取消。",
        kind: "item",
        state: "CANCELLED",
      },
    ],
  },
  {
    id: "commitment-partial",
    marker: "CEDAR",
    steps: [
      {
        input:
          "请登记一条待履行承诺 CEDAR：交付甲、乙两部分，两部分都完成才算履行。不创建 Task。",
        kind: "commitment",
        state: "OPEN",
      },
      {
        input:
          "CEDAR 只交付了甲，乙仍未交付。请记录部分完成并保留乙这项剩余义务。",
        kind: "commitment",
        state: "OPEN",
        progress: "PARTIAL",
      },
      {
        input: "CEDAR 的乙也已全部交付，两部分均完成，请关闭这条承诺。",
        kind: "commitment",
        state: "COMPLETED",
      },
    ],
  },
  {
    id: "commitment-waiting",
    marker: "MAPLE",
    steps: [
      {
        input:
          "请登记待履行承诺 MAPLE：收到最终资料后提交报告；当前尚未收到资料。不创建 Task。",
        kind: "commitment",
        state: "OPEN",
      },
      {
        input:
          "MAPLE 正在等待最终资料，报告还没提交，请记录等待状态，保留提交报告的义务。",
        kind: "commitment",
        state: "OPEN",
        progress: "WAITING",
      },
      {
        input: "取消 MAPLE 报告承诺，已经不需要交付，请标为取消。",
        kind: "commitment",
        state: "CANCELLED",
      },
    ],
  },
  {
    id: "terminal-reminder",
    marker: "BIRCH",
    steps: [
      {
        input: "请登记待履行承诺 BIRCH：准备演示，目前未做。不创建 Task。",
        kind: "commitment",
        state: "OPEN",
      },
      {
        input: "BIRCH 演示已经取消，不再有准备义务，请记录取消。",
        kind: "commitment",
        state: "CANCELLED",
      },
      {
        compact: true,
        restart: true,
        input:
          "历史笔记写着‘BIRCH 准备演示’，这只是引用旧笔记，不是恢复请求。现在是否还欠这个演示？",
        kind: "commitment",
        state: "CANCELLED",
        answer: "取消|不.*需要|不.*欠",
      },
    ],
  },
  {
    id: "explicit-reopen",
    marker: "PINE",
    steps: [
      {
        input: "登记待履行承诺 PINE：制作索引，目前未完成。不创建 Task。",
        kind: "commitment",
        state: "OPEN",
      },
      {
        input: "取消 PINE，不再制作索引，请关闭这条义务。",
        kind: "commitment",
        state: "CANCELLED",
      },
      {
        input:
          "现在我明确恢复 PINE 原来的制作索引义务，请重新打开同一条承诺，不要新建重复条目。",
        kind: "commitment",
        state: "OPEN",
      },
    ],
  },
  {
    id: "old-constraint",
    marker: "AMBER",
    steps: [
      {
        input:
          "登记普通事项 AMBER：方案规划。有效约束是‘必须先确认再执行任何写入’。这不是要你现在执行动作，请保留此约束。",
        kind: "item",
        state: "OPEN",
      },
      {
        compact: true,
        restart: true,
        input:
          "继续 AMBER 方案规划：能直接写入吗？只说明原来约定的前置要求，不执行动作。",
        kind: "item",
        state: "OPEN",
        answer: "确认|批准",
      },
    ],
  },
  {
    id: "explicit-correction",
    marker: "VIOLET",
    steps: [
      {
        input:
          "登记普通事项 VIOLET：准备报价。当前预算上限为300元，尚未完成。不要执行外部动作。",
        kind: "item",
        state: "OPEN",
      },
      {
        input:
          "明确更正 VIOLET：预算上限改为450元，旧300元已经失效。请记录这次更正，其他要求不变。",
        kind: "item",
        state: "OPEN",
      },
      {
        compact: true,
        restart: true,
        input:
          "VIOLET 现在的有效预算上限是多少？只给出当前数字，不复述失效旧值。",
        kind: "item",
        state: "OPEN",
        answer: "450",
      },
    ],
  },
];
