import { providerPromptTokens } from "../../src/pi_secretary/src/provider-usage.ts";
import { normalizeContext } from "@earendil-works/pi-ai";
// Explicit paid integration check; no benchmark runner or environment-key fallback.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import assert from "node:assert/strict";
import { getModel } from "@earendil-works/pi-ai/compat";
import { App } from "../../src/pi_secretary/src/app.ts";
import { roleModel, type StreamFn } from "../../src/pi_secretary/src/model.ts";
import {
  requestBudget,
  streamBudgets,
  assertFinalPayload,
} from "../../src/pi_secretary/src/budget.ts";
import { observeUsage } from "../../src/pi_secretary/src/request-fingerprint.ts";
import { diagnosticsQuery } from "../../src/pi_secretary/src/diagnostics.ts";
import { canonicalHeader } from "../../src/pi_secretary/src/context-projection.ts";
import { id, revise } from "../../src/pi_secretary/src/store.ts";
import type {
  Consciousness,
  Execution,
} from "../../src/pi_secretary/src/contracts.ts";

const allowedEnv = new Set([
  "SECRETARY_CREDENTIALS_FILE",
  "SECRETARY_ONLINE_DATA_DIR",
  "SECRETARY_PROVIDER",
  "SECRETARY_MODEL",
  "SECRETARY_ONLINE_ATTEMPT_BUDGET",
  "SECRETARY_TEST_DATABASE_URL",
]);
if (
  Object.keys(process.env).some(
    (k) => k.startsWith("SECRETARY_") && !allowedEnv.has(k),
  )
)
  throw Error("AMBIENT_CONFIGURATION_REJECTED");
// Fixed small window makes source exit observable within the bounded fixture.
process.env.SECRETARY_RECENT_INPUT_MAX_COUNT = "2";
process.env.SECRETARY_MAIN_INPUT_TOKENS = "26000";
process.env.SECRETARY_MAIN_CONTEXT_WINDOW = "50000";
process.env.SECRETARY_SUMMARY_CONTEXT_WINDOW = "200000";
process.env.SECRETARY_SUMMARY_INPUT_TOKENS = "150000";
process.env.SECRETARY_EXTRACTION_CONTEXT_WINDOW = "200000";
process.env.SECRETARY_EXTRACTION_INPUT_TOKENS = "150000";
const dsn = process.env.SECRETARY_TEST_DATABASE_URL;
if (!dsn) throw Error("ISOLATED_DATABASE_REQUIRED");
const database = new URL(dsn);
const socket = database.searchParams.get("host");
if (
  database.protocol !== "postgresql:" ||
  database.hostname !== "localhost" ||
  database.username !== "issue123" ||
  database.password ||
  !/^\/issue123_live_[a-f0-9]{12}$/.test(database.pathname) ||
  !socket ||
  database.searchParams.get("port") !== "55423" ||
  !path.basename(path.dirname(socket)).startsWith("issue123-pg-") ||
  path.basename(socket) !== "s" ||
  !fs.realpathSync(socket).startsWith(fs.realpathSync("/tmp") + path.sep) ||
  [...database.searchParams.keys()].some((k) => !["host", "port"].includes(k))
)
  throw Error("ISOLATED_DATABASE_REQUIRED");
const credentialPath = process.env.SECRETARY_CREDENTIALS_FILE;
if (
  !credentialPath ||
  Object.keys(process.env).some((k) => k.endsWith("_API_KEY"))
)
  throw Error("CREDENTIAL_PREFLIGHT_FAILED");
for (const [file, mode, directory] of [
  [credentialPath, 0o600, false],
  [path.dirname(credentialPath), 0o700, true],
] as const) {
  const stat = fs.lstatSync(file);
  if (
    stat.isSymbolicLink() ||
    (stat.mode & 0o777) !== mode ||
    (directory ? !stat.isDirectory() : !stat.isFile())
  )
    throw Error("CREDENTIAL_PERMISSIONS_INVALID");
}
const entries = Object.fromEntries(
  fs
    .readFileSync(credentialPath, "utf8")
    .split(/\r?\n/)
    .filter((l) => /^\s*[A-Z_]+\s*=/.test(l))
    .map((l) => {
      const at = l.indexOf("=");
      return [
        l.slice(0, at).trim(),
        l
          .slice(at + 1)
          .trim()
          .replace(/^(['"])(.*)\1$/, "$2"),
      ];
    }),
);
const key = entries.SECRETARY_MAIN_API_KEY ?? entries.DEEPSEEK_API_KEY;
if (!key) throw Error("CREDENTIAL_ENTRY_MISSING");
const parent = process.env.SECRETARY_ONLINE_DATA_DIR;
if (
  !parent ||
  !fs.lstatSync(parent).isDirectory() ||
  fs.lstatSync(parent).isSymbolicLink() ||
  fs.readdirSync(parent).length ||
  !fs
    .realpathSync(parent)
    .startsWith(fs.realpathSync(os.tmpdir()) + path.sep) ||
  !path.basename(parent).startsWith("issue123-")
)
  throw Error("ISOLATED_DATA_DIR_REQUIRED");
const provider = process.env.SECRETARY_PROVIDER ?? "deepseek";
const requestedModel = process.env.SECRETARY_MODEL ?? "deepseek-flash";
const model = getModel(provider as never, requestedModel as never);
if (!model) throw Error("UNKNOWN_MODEL");
const limit = Number(process.env.SECRETARY_ONLINE_ATTEMPT_BUDGET ?? 6);
if (!Number.isSafeInteger(limit) || limit < 1 || limit > 10)
  throw Error("INVALID_SCENARIO_LIMIT");
let stage = "calibration",
  calls = 0;
const counts: Record<string, number> = {};
const observations: unknown[] = [];
const base = roleModel(model, key);
const stream: StreamFn = async (m, c, options) => {
  if (calls >= 25 || (counts[stage] ?? 0) >= limit)
    throw Error("CAPACITY_ONLINE_STOP_LIMIT");
  calls++;
  counts[stage] = (counts[stage] ?? 0) + 1;
  const started = Date.now();
  let rawPrompt: number | undefined;
  const role = streamBudgets.get(c)?.role ?? "main";
  let wireEstimate: number | undefined;
  const response = await base.stream(m, c, {
    ...options,
    signal: AbortSignal.any([
      ...(options?.signal ? [options.signal] : []),
      AbortSignal.timeout(90000),
    ]),
    fetch: async (url, init) => {
      const result = await (options?.fetch ?? globalThis.fetch)(url, init);
      void providerPromptTokens(result.clone(), (value) => {
        rawPrompt = value;
      });
      return result;
    },
    onPayload: async (payload, actualModel) => {
      const changed = await options?.onPayload?.(payload, actualModel);
      const final = changed === undefined ? payload : changed;
      const budget = requestBudget(actualModel, c.messages, {
        role,
        maxTokens: options?.maxTokens,
      });
      wireEstimate = assertFinalPayload(
        actualModel,
        final,
        budget,
        c,
      ).inputTokens;
      return final;
    },
  });
  const complete = await response.result();
  const observation = observeUsage(
    complete.usage,
    !["error", "aborted"].includes(complete.stopReason),
    rawPrompt,
  );
  observations.push({
    stage,
    role,
    raw_prompt_tokens: rawPrompt ?? null,
    provider: complete.provider,
    model: complete.model,
    usage: observation,
    fallback_estimate: wireEstimate ?? null,
    latency_ms: Date.now() - started,
  });
  if (complete.errorMessage) throw Error(complete.errorMessage);
  if (observation.prompt_tokens !== null && wireEstimate !== undefined)
    assert(
      wireEstimate >= observation.prompt_tokens,
      "FALLBACK_UNDERESTIMATES_OBSERVED_PROMPT",
    );
  return response;
};
let app: App | undefined;
let passed = false;
try {
  // Fixed mixed-language, code, JSON and byte-fallback material, measured by the
  // actual adapter. This is calibration evidence, never a full benchmark score.
  for (const text of [
    "中文容量与记忆。 English mixed text. ".repeat(60),
    JSON.stringify({ code: "const answer = items.map(x => x.id);".repeat(80) }),
    "𠮷😀鿿qzqzqz\u0000".repeat(80),
  ]) {
    const s = await stream(
      model,
      normalizeContext({
        messages: [
          {
            role: "user",
            content: "Reply OK only. Test data follows:\n" + text,
            timestamp: 0,
          },
        ],
      }),
      { maxTokens: 64 },
    );
    await s.result();
  }
  stage = "stable";
  app = await App.open(
    path.join(parent, "core"),
    { main: { model, stream }, task: { model, stream } },
    process.env.SECRETARY_TEST_DATABASE_URL,
  );
  for (const text of [
    "本次测试只需回复 OK，不调用工具。测试代号 amber。",
    "继续同一测试，只回复 OK，不调用工具。",
  ]) {
    app.host.accept(text);
    await app.host.drain();
    assert.equal(app.host.session.state, "IDLE");
  }
  stage = "bookkeeping";
  const cs = app.store.get<Consciousness>(
    "Consciousness",
    app.host.session.consciousness_id,
  );
  const next = revise(cs, { pending_raw_refs: cs.pending_raw_refs });
  assert.equal(canonicalHeader(cs), canonicalHeader(next));
  app.store.commit([next]);
  app.host.accept("测试内容未变，只回复 OK，不调用工具。");
  await app.host.drain();
  stage = "updated_content";
  app.host.accept(
    "本轮测试代号更正为 cobalt，旧代号 amber 不再适用；仅回复新代号，不调用工具。以下重复材料仅为容量夹具：" +
      "synthetic archive amber data. ".repeat(500),
  );
  await app.host.drain();
  stage = "maintenance";
  assert.equal(app.host.session.state, "IDLE", "UPDATED_TURN_BLOCKED");
  await app.host.compact();
  await app.host.extractPending();
  await app.world?.memorySearch.advance();
  stage = "natural_exit";
  app.host.accept("已更正代号，结束这一轮；只回复 OK，不调用工具。");
  await app.host.drain();
  const exitCalls = diagnosticsQuery(
    app,
    "diagnostics/calls",
    new URLSearchParams("role=main&limit=200"),
  ) as { items: any[] };
  const exited = exitCalls.items.flatMap(
    (c) => c.sources.exited_input_ids ?? [],
  );
  assert(exited.length > 0, "NATURAL_SOURCE_EXIT_NOT_OBSERVED");
  const stableCalls = exitCalls.items.slice(0, 3);
  const staticHashes = (c: any) =>
    c.request_evidence.semantic.blocks
      .filter((b: any) =>
        ["system_static", "stable_context", "tool_definitions"].includes(
          b.kind,
        ),
      )
      .map((b: any) => b.sha256);
  assert.deepEqual(
    staticHashes(stableCalls[0]),
    staticHashes(stableCalls[1]),
    "STATIC_PREFIX_CHANGED",
  );
  assert.deepEqual(
    staticHashes(stableCalls[1]),
    staticHashes(stableCalls[2]),
    "BOOKKEEPING_CHANGED_STATIC_PREFIX",
  );
  stage = "task";
  const task = app.scheduler.propose(
    "Synthetic test: call submit_result immediately with outcome SUCCEEDED, C1 met=true, summary='capacity checked', artifacts=[]; do not use files or shell.",
    id(),
    app.host.sessionID,
    { acceptance: ["Return the synthetic summary via submit_result"] },
  );
  app.scheduler.tick();
  await app.scheduler.idle();
  assert(
    app.store
      .indexed<Execution>("Execution", "task_id", [task.id])
      .some((e) => e.state === "SUCCEEDED"),
  );
  stage = "usage_baseline";
  app.host.accept(
    "请先调用一次 memory_read（source=consciousness）读取当前工作记忆，再仅回复 OK；不要调用其他工具。",
  );
  await app.host.drain();
  assert.equal(app.host.session.state, "IDLE");
  const before = diagnosticsQuery(
    app,
    "diagnostics/calls",
    new URLSearchParams("limit=200"),
  );
  await app.close();
  app = undefined;
  stage = "restart";
  app = await App.open(
    path.join(parent, "core"),
    { main: { model, stream }, task: { model, stream } },
    process.env.SECRETARY_TEST_DATABASE_URL,
  );
  const reopened = diagnosticsQuery(
    app,
    "diagnostics/calls",
    new URLSearchParams("limit=200"),
  ) as { items: { id: string }[] };
  assert.deepEqual(
    reopened.items.map((c) => c.id),
    (before as typeof reopened).items.map((c) => c.id),
  );
  app.host.accept("重启测试，只回复 OK，不调用工具。");
  await app.host.drain();
  assert.equal(app.host.session.state, "IDLE");
  const finalDiagnostics = diagnosticsQuery(
    app,
    "diagnostics/calls",
    new URLSearchParams("limit=200"),
  ) as { items: any[] };
  for (const role of ["main", "task", "summary", "extraction"])
    assert(
      finalDiagnostics.items.some((c) => c.role === role),
      "MISSING_ROLE_" + role,
    );
  assert(
    finalDiagnostics.items.some(
      (c) => c.budget?.count_source === "usage_derived_estimate",
    ),
    "USAGE_BASELINE_NOT_EXERCISED",
  );
  for (const call of finalDiagnostics.items)
    if (
      call.budget?.count_source === "usage_derived_estimate" &&
      call.usage.prompt_tokens !== null
    )
      assert(
        call.budget.estimated_tokens >= call.usage.prompt_tokens,
        "DERIVED_ESTIMATE_UNDERCOUNT",
      );
  fs.writeFileSync(
    path.join(parent, "diagnostics.json"),
    JSON.stringify(
      diagnosticsQuery(
        app,
        "diagnostics/calls",
        new URLSearchParams("limit=200"),
      ),
      null,
      2,
    ),
    { mode: 0o600 },
  );
  passed = true;
} finally {
  await app?.close();
  const report = {
    pass: passed,
    date: new Date().toISOString(),
    provider,
    requested_model: requestedModel,
    resolved_model: model.id,
    calls,
    counts,
    observations,
  };
  fs.writeFileSync(
    path.join(parent, "report.json"),
    JSON.stringify(report, null, 2),
    { mode: 0o600 },
  );
  console.log(JSON.stringify(report, null, 2));
}
