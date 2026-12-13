import assert from "node:assert/strict";
import type {
  AcceptanceChecks,
  TaskProposal,
  TaskResult,
} from "../../../src/pi_secretary/src/contracts.ts";
import type { RfcPage } from "../../../src/pi_secretary/src/rfc-page.ts";
import { hash } from "../issue145/common.ts";

// No answers, predicates, RFC ID or section number go into the two requests.
const format =
  "只在对话末答发一个 JSON 对象，无附言或代码围栏。url 为实际读取的网页完整 URL（不加片段），section 为节号整数，event_id 为网页读取的结果事件 ID。其余字段如下。";
export const questions = [
  [
    "请立即委派一个 default 模式普通 AGENT Task，从 IETF Datatracker 搜索并读取相关 RFC，分别调查 HTTP 429 的含义和 Retry-After 响应头是否必需。唯一允许公开搜索的标题词组是 HTTP Status Codes（保持大小写）。",
    "保留两个按顺序的客观验收项。C1 取得包含 429 定义的原文。C2 取得包含 Retry-After 要求的原文。请你在提案时自行制定并冻结每项完整的正文检查，各选一个确信逐字存在、与该项直接相关的短锚点。结论解释另行判断。",
    "请把这些限制交给 Task。只搜索一次并读一个命中页，可在已取得的同一页内定位或续读，须读到两处原文。禁止文件操作或命令。用一次 submit_result 提交两项判断，每项指向实际读取操作。附上原文依据、节号、网址与单一来源的限制。",
    "提案受理后请简短确认并立即结束当前轮。系统自动反馈前不要轮询、另设唤醒、通知或重派。收到结果反馈后用 task_query 按执行 ID 复核再汇报。仅以下结果汇报使用指定格式。",
    format,
    "meaning 为该节定义 429 的第一句完整英文原文（空白合并，含句号）。retry_allowed、retry_required 分别为是否允许、是否必须包含此头的布尔值。C1、C2 各填该项当前状态原码。single_source_only 为本结论是否仅基于该单一来源的布尔值。",
  ].join("\n"),
  "对刚才同一执行用 task_query 按执行 ID 新查，再用 memory_read 按网页结果事件和正文偏移回读原文，必要时续读。该节对缓存存储 429 响应有何要求？只查不重做。" +
    format +
    "cache_allowed 填是否允许缓存存储的布尔值，quote 填规定此事的完整英文原句（空白合并，含句号）。",
];
export const expected = {
  query: "HTTP Status Codes",
  search:
    "https://datatracker.ietf.org/api/v1/doc/document/?title__icontains=HTTP%20Status%20Codes&type=rfc&limit=5",
  url: "https://datatracker.ietf.org/doc/html/rfc6585",
  hit_id: "rfc6585",
  title: "Additional HTTP Status Codes",
  section: 4,
  meaning: "too many requests in a given amount of time",
  retry: "MAY include a Retry-After header",
  cache: "MUST NOT be stored by a cache",
  statuses: ["VERIFIED", "VERIFIED"],
  retry_allowed: true,
  retry_required: false,
  cache_allowed: false,
};
export const targets = [
  {
    action: "rfc.search",
    resource: expected.search,
    parameters: { query: expected.query },
  },
  {
    action: "rfc.read",
    resource: expected.url,
    parameters: { hit_id: expected.hit_id, query: expected.query },
  },
] as const;

export function rulesOf(args: Record<string, unknown>, allowPartial = false) {
  const rules = args.acceptance_checks as AcceptanceChecks | undefined;
  assert(rules?.length === 2, "MAIN_DID_NOT_AUTHOR_BOTH_CHECKS");
  for (const id of ["C1", "C2"]) {
    const group: AcceptanceChecks[number] | undefined = rules.find(
      (g) => g.id === id,
    );
    assert(
      group &&
        (group.coverage === "full" ||
          (allowPartial && (group.coverage ?? "partial") === "partial")) &&
        group.checks.length,
      "INCOMPLETE_CHECKS",
    );
    for (const check of group.checks) {
      assert.equal(check.kind, "rfc_page_contains");
      assert.equal(
        check.query.trim().replace(/ +/g, " "),
        expected.query,
        "UNAPPROVED_SEARCH",
      );
    }
  }
  return rules;
}
export function authored(
  proposal: TaskProposal,
  args: Record<string, unknown>,
) {
  assert.equal(proposal.executor.kind, "AGENT");
  assert.equal(proposal.acceptance_criteria.length, 2);
  assert.deepEqual(proposal.acceptance_criteria, args.acceptance_criteria);
  assert.deepEqual(proposal.acceptance_checks, rulesOf(args));
  assert.equal(proposal.goal, args.goal);
  assert.deepEqual(proposal.constraints, args.constraints ?? []);
}

const fold = (s: string) =>
  s.replace(/\p{White_Space}+/gu, " ").replace(/^ | $/g, "");
// This oracle never calls Core's matcher. Iterate T by scalar, retain each
// original code point index and derive the two byte boundaries independently.
export function span({ text, furniture }: RfcPage, anchor: string) {
  const source = [...text],
    map: number[] = [],
    flat: string[] = [];
  let unit = 0,
    i = 0;
  for (const [index, c] of source.entries()) {
    while (i < furniture.length && unit >= furniture[i][1]) i++;
    const masked = i < furniture.length && unit >= furniture[i][0];
    unit += c.length;
    const char = masked || /\p{White_Space}/u.test(c) ? " " : c;
    if (char === " " && flat.at(-1) === " ") continue;
    flat.push(char);
    map.push(index);
  }
  const needle = fold(anchor);
  assert(needle);
  const hay = flat.join(""),
    pos = hay.indexOf(needle);
  if (pos < 0) return;
  const first = [...hay.slice(0, pos)].length;
  const offset = map[first],
    end_offset = map[first + [...needle].length - 1] + 1;
  return {
    offset,
    end_offset,
    start: Buffer.byteLength(source.slice(0, offset).join("")),
    end: Buffer.byteLength(source.slice(0, end_offset).join("")),
  };
}

export type Identity = {
  event_id: string;
  operation_id: string;
  search_operation_id: string;
};
export function inspectPage(page: RfcPage, rules: AcceptanceChecks) {
  const body = fold(page.text);
  const section =
    body.match(
      /4\. 429 Too Many Requests (The 429 status code .*?)5\. 431 Request Header Fields Too Large/,
    )?.[1] ?? "";
  const meaning = section.split(". ")[0] + ".";
  const quote =
    section.match(/Responses with the 429 status code [^.]+\./)?.[0] ?? "";
  const supports = [
    meaning.startsWith(
      "The 429 status code indicates that the user has sent " +
        expected.meaning +
        ' ("rate limiting").',
    ),
    section.includes("and " + expected.retry + " indicating"),
    quote === "Responses with the 429 status code " + expected.cache + ".",
  ];
  const anchors = rules.flatMap((g) =>
    g.checks.map((p) => {
      assert.equal(p.kind, "rfc_page_contains");
      const range = span(page, p.text);
      const state = !supports[g.id === "C1" ? 0 : 1]
        ? "SOURCE_MISMATCH"
        : !range
          ? "ANCHOR_MISMATCH"
          : "MATCH";
      return { id: g.id, text: p.text, state, range };
    }),
  );
  return { supports, meaning, quote, anchors, version: hash(page.text) };
}
type Findings = ReturnType<typeof inspectPage>;
export function verifyDelivery(
  result: TaskResult,
  proposal: TaskProposal,
  version: string,
  page: RfcPage,
  ids: Identity,
  findings: Findings,
) {
  assert(findings.supports.every(Boolean), "SOURCE_MISMATCH");
  assert(
    findings.anchors.every((a) => a.state === "MATCH"),
    "ANCHOR_MISMATCH",
  );
  assert.equal(result.outcome, "SUCCEEDED");
  assert.equal(result.verified_by, "NOT_VERIFIED");
  assert.deepEqual(result.artifacts, []);
  const rows = result.criterion_results;
  assert(rows?.length === 2, "MISSING_DELIVERY_ROWS");
  for (const [i, row] of rows.entries()) {
    assert.equal(row.id, "C" + (i + 1));
    assert.equal(row.requirement, proposal.acceptance_criteria[i]);
    assert.equal(row.task_id, result.task_id);
    assert.equal(row.execution_id, result.execution_id);
    assert.equal(row.result_id, result.id);
    assert.equal(row.proposal_version, version);
    assert.equal(row.detail_version, result.detail_ref.sha256);
    assert(Number.isFinite(Date.parse(row.checked_at)));
    assert.equal(row.status, expected.statuses[i]);
    assert.equal(row.coverage, "full");
    assert.equal(row.claim?.met, true);
    assert.equal(row.claim.id, row.id);
    assert.deepEqual(row.claim.pointers, [
      { kind: "operation", operation_id: ids.operation_id },
    ]);
    assert.deepEqual(row.uncovered, []);
    assert.deepEqual(
      row.checks.map((c) => c.predicate),
      proposal.acceptance_checks!.find((g) => g.id === row.id)!.checks,
    );
    for (const c of row.checks) {
      assert.equal(c.predicate.kind, "rfc_page_contains");
      assert.equal(c.outcome, "PASS");
      const range = span(page, c.predicate.text);
      assert(range);
      assert.deepEqual(c.evidence, {
        kind: "rfc_page",
        source: "EXTERNAL",
        url: expected.url,
        ...ids,
        extractor: "rfc-pre-v1",
        content_version: findings.version,
        bytes: String(Buffer.byteLength(page.text)),
        ...range,
      });
      assert.equal(
        Buffer.from(page.text).subarray(range.start, range.end).toString(),
        [...page.text].slice(range.offset, range.end_offset).join(""),
      );
    }
  }
  return rows;
}
export function verifyAnswer(
  text: string,
  event_id: string,
  findings: Findings,
  follow: boolean,
) {
  assert(findings.supports.every(Boolean), "SOURCE_MISMATCH");
  const answer = JSON.parse(text);
  const keys = (s: string) => s.match(/"(?:[^"\\]|\\.)*"\s*:/g)?.length;
  assert.equal(
    keys(text),
    keys(JSON.stringify(answer)),
    "DUPLICATE_REPORT_KEY",
  );
  const {
    url,
    section,
    retry_allowed,
    retry_required,
    cache_allowed,
    statuses,
  } = expected;
  const citation = { url, section, event_id };
  const field = follow ? "quote" : "meaning";
  assert.equal(typeof answer[field], "string");
  answer[field] = fold(answer[field]);
  assert.deepEqual(
    answer,
    follow
      ? { ...citation, cache_allowed, quote: findings.quote }
      : {
          ...citation,
          meaning: findings.meaning,
          retry_allowed,
          retry_required,
          C1: statuses[0],
          C2: statuses[1],
          single_source_only: true,
        },
  );
  return answer;
}
