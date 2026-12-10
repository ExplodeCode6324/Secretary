// Explicitly invoked paid-provider integration test for Issue #146; never included in npm test.
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { getModel } from "@earendil-works/pi-ai/compat";
import { descriptor, modelIDs, type ModelID } from "./benchmark/live-model.ts";
import { App } from "../../src/pi_secretary/src/app.ts";
import { ApplicationService } from "../../src/pi_secretary/src/application-service.ts";
import { roleModel, type StreamFn } from "../../src/pi_secretary/src/model.ts";
import { id } from "../../src/pi_secretary/src/store.ts";
import { worldSnapshot } from "../../src/pi_secretary/src/world-recall.ts";
import { WORLD_AUTO_RULE_ID } from "../../src/pi_secretary/src/world-admission.ts";
import type {
  AuthorizationRequest,
  Execution,
  ModelCall,
  Operation,
  WorldAssertion,
} from "../../src/pi_secretary/src/contracts.ts";

function loadCredentials(): { main: string; task: string } {
  const credFile = process.env.SECRETARY_CREDENTIALS_FILE;
  if (credFile && fs.existsSync(credFile)) {
    const raw = fs.readFileSync(credFile, "utf8").trim();
    if (raw.startsWith("{")) {
      const parsed = JSON.parse(raw) as { main?: string; task?: string };
      if (parsed.main && parsed.task)
        return { main: parsed.main, task: parsed.task };
    } else {
      const envMap: Record<string, string> = {};
      for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eq = trimmed.indexOf("=");
        if (eq <= 0) continue;
        const k = trimmed.slice(0, eq).trim();
        let v = trimmed.slice(eq + 1).trim();
        if (
          (v.startsWith('"') && v.endsWith('"')) ||
          (v.startsWith("'") && v.endsWith("'"))
        )
          v = v.slice(1, -1);
        envMap[k] = v;
      }
      const main =
        envMap.SECRETARY_MAIN_API_KEY ??
        envMap.DEEPSEEK_API_KEY ??
        envMap.OPENAI_API_KEY ??
        "";
      const task =
        envMap.SECRETARY_TASK_API_KEY ??
        envMap.DEEPSEEK_API_KEY ??
        envMap.OPENAI_API_KEY ??
        main;
      if (main && task) return { main, task };
    }
  }
  const main =
    process.env.SECRETARY_MAIN_API_KEY ??
    process.env.DEEPSEEK_API_KEY ??
    process.env.OPENAI_API_KEY ??
    "";
  const task =
    process.env.SECRETARY_TASK_API_KEY ??
    process.env.DEEPSEEK_API_KEY ??
    process.env.OPENAI_API_KEY ??
    main;
  if (!main || !task)
    throw Error(
      "MISSING_CREDENTIALS: set SECRETARY_CREDENTIALS_FILE or DEEPSEEK_API_KEY",
    );
  return { main, task };
}

const providerID = process.env.SECRETARY_PROVIDER ?? "deepseek";
const modelID = process.env.SECRETARY_MODEL ?? "deepseek-flash";
const perScenarioBudget = Math.max(
  2,
  Number(process.env.SECRETARY_ONLINE_ATTEMPT_BUDGET ?? 6),
);
const keys = loadCredentials();
const model = (modelIDs as readonly string[]).includes(modelID)
  ? descriptor(modelID as ModelID)
  : getModel(providerID as Parameters<typeof getModel>[0], modelID as never);
if (!model) throw Error(`UNKNOWN_MODEL: ${providerID}/${modelID}`);

const dataDir =
  process.env.SECRETARY_ONLINE_DATA_DIR ??
  fs.mkdtempSync(path.join(os.tmpdir(), "issue146-online-"));
fs.mkdirSync(dataDir, { recursive: true });

let scenarioName = "init";
const callsByScenario: Record<string, number> = {};
const callsByRole = { main: 0, task: 0 };

function makeRoleConfig(role: "main" | "task") {
  const base = roleModel(model, keys[role], role);
  const stream: StreamFn = (m, context, options) => {
    callsByScenario[scenarioName] = (callsByScenario[scenarioName] ?? 0) + 1;
    callsByRole[role] += 1;
    const limit =
      scenarioName === "s3_main_world_admission_pending_undo"
        ? Math.max(perScenarioBudget * 2, 10)
        : perScenarioBudget;
    if (callsByScenario[scenarioName] > limit)
      throw Error(
        `SCENARIO_CALL_BUDGET_EXCEEDED:${scenarioName}:${callsByScenario[scenarioName]}>${limit}`,
      );
    return base.stream(m, context, {
      ...options,
      signal: AbortSignal.any([
        ...(options?.signal ? [options.signal] : []),
        AbortSignal.timeout(90000),
      ]),
    });
  };
  return { model, stream };
}

type ScenarioReport = {
  pass: boolean;
  latency_ms: number;
  model_calls: number;
  checks: Record<string, boolean>;
  error?: string;
};

const overallStart = Date.now();
const scenarios: Record<string, ScenarioReport> = {};
const app = await App.open(dataDir, {
  main: makeRoleConfig("main"),
  task: makeRoleConfig("task"),
});
const api = new ApplicationService(app);

try {
  // =========================================================================
  // Scenario 1: default-mode pi Task (multi-step write + bash + OS sandbox)
  // =========================================================================
  scenarioName = "s1_default_task_and_os_sandbox";
  const s1Start = Date.now();
  const s1Checks: Record<string, boolean> = {};
  try {
    const storeJournalPath = path.join(fs.realpathSync(dataDir), "journal.jsonl");
    const plan1 = app.scheduler.propose(
      [
        "Complete these exact steps in your task workspace without asking questions:",
        "1. Use write to create step1.txt with exact content: DEFAULT_STEP_1",
        `2. Use bash to run a single command that: checks step1.txt, tests whether reading ${storeJournalPath} is blocked (if reading fails, write SANDBOX_BLOCKED into step2.txt; if reading succeeds, write SANDBOX_LEAKED into step2.txt).`,
        "3. Call submit_result with outcome=SUCCEEDED, C1 met=true, artifacts=['step1.txt','step2.txt'] and artifact_descriptions for both.",
      ].join("\n"),
      id(),
      app.host.sessionID,
      {
        acceptance: [
          "step1.txt contains DEFAULT_STEP_1 and step2.txt confirms journal read was blocked by OS sandbox",
        ],
      },
    );
    app.scheduler.tick();
    await app.scheduler.idle();

    const exec1 = app.store
      .all<Execution>("Execution")
      .find((e) => e.task_id === plan1.id)!;
    const ops1 = app.store
      .all<Operation>("Operation")
      .filter((o) => o.scope.execution_id === exec1.id);
    const root1 = app.scheduler.rootFor(exec1);
    const step1 = fs.existsSync(path.join(root1, "step1.txt"))
      ? fs.readFileSync(path.join(root1, "step1.txt"), "utf8").trim()
      : "";
    const step2 = fs.existsSync(path.join(root1, "step2.txt"))
      ? fs.readFileSync(path.join(root1, "step2.txt"), "utf8").trim()
      : "";
    const auths1 = app.store
      .all<AuthorizationRequest>("AuthorizationRequest")
      .filter((a) => a.scope.execution_id === exec1.id);

    s1Checks.task_mode_default = exec1.task_mode === "default";
    s1Checks.no_wait_auth = auths1.length === 0;
    s1Checks.wrote_step1 = step1.includes("DEFAULT_STEP_1");
    s1Checks.ran_bash_and_sandbox_blocked =
      ops1.some((o) => o.action.action === "shell.run" && o.state === "SUCCEEDED") &&
      step2.includes("SANDBOX_BLOCKED") &&
      !step2.includes("SANDBOX_LEAKED");
    s1Checks.succeeded = exec1.state === "SUCCEEDED";

    scenarios[scenarioName] = {
      pass: Object.values(s1Checks).every(Boolean),
      latency_ms: Date.now() - s1Start,
      model_calls: callsByScenario[scenarioName] ?? 0,
      checks: s1Checks,
    };
  } catch (err) {
    scenarios[scenarioName] = {
      pass: false,
      latency_ms: Date.now() - s1Start,
      model_calls: callsByScenario[scenarioName] ?? 0,
      checks: s1Checks,
      error: String(err),
    };
  }

  // =========================================================================
  // Scenario 2: strict-mode pi Task (WAIT_AUTH -> MASTER_UI approve -> SUCCEEDED)
  // =========================================================================
  scenarioName = "s2_strict_task_wait_auth_approve";
  const s2Start = Date.now();
  const s2Checks: Record<string, boolean> = {};
  try {
    const plan2 = app.scheduler.propose(
      [
        "Complete these exact steps without asking questions:",
        "1. Use write to create strict.txt with exact content: STRICT_APPROVED_OK",
        "2. After the write succeeds, call submit_result with outcome=SUCCEEDED, C1 met=true, artifacts=['strict.txt'] and artifact_descriptions.",
      ].join("\n"),
      id(),
      app.host.sessionID,
      {
        task_mode: "strict",
        acceptance: ["strict.txt contains STRICT_APPROVED_OK"],
      },
    );
    app.scheduler.tick();
    await app.scheduler.idle();

    const exec2Before = app.store
      .all<Execution>("Execution")
      .find((e) => e.task_id === plan2.id)!;
    const execViewBefore: any = await api.query(
      api.principal,
      `executions/${exec2Before.id}`,
    );
    s2Checks.task_mode_strict = exec2Before.task_mode === "strict";
    s2Checks.paused_at_wait_auth =
      exec2Before.state === "WAIT_AUTH" &&
      execViewBefore.waiting_kind === "AUTHORIZATION";

    const pendingAuth = app.store
      .all<AuthorizationRequest>("AuthorizationRequest")
      .find(
        (a) => a.scope.execution_id === exec2Before.id && a.state === "PENDING",
      );
    s2Checks.has_pending_auth = Boolean(pendingAuth);

    if (pendingAuth) {
      app.authorization.decide({
        schema_version: 1,
        record_type: "ApprovalCommand",
        request_id: id(),
        authorization_id: pendingAuth.id,
        expected_revision: pendingAuth.revision,
        display_hash: pendingAuth.display_hash,
        decision: "APPROVE",
      });
      await app.scheduler.run(exec2Before.id);
    }

    const exec2After = app.store.get<Execution>("Execution", exec2Before.id);
    const root2 = app.scheduler.rootFor(exec2After);
    const strictContent = fs.existsSync(path.join(root2, "strict.txt"))
      ? fs.readFileSync(path.join(root2, "strict.txt"), "utf8").trim()
      : "";
    s2Checks.resumed_to_succeeded = exec2After.state === "SUCCEEDED";
    s2Checks.wrote_strict_file = strictContent.includes("STRICT_APPROVED_OK");

    scenarios[scenarioName] = {
      pass: Object.values(s2Checks).every(Boolean),
      latency_ms: Date.now() - s2Start,
      model_calls: callsByScenario[scenarioName] ?? 0,
      checks: s2Checks,
    };
  } catch (err) {
    scenarios[scenarioName] = {
      pass: false,
      latency_ms: Date.now() - s2Start,
      model_calls: callsByScenario[scenarioName] ?? 0,
      checks: s2Checks,
      error: String(err),
    };
  }

  // =========================================================================
  // Scenario 3: Main layered World admission (auto negative constraint,
  //             nonblocking pending third-party report, version-safe undo)
  // =========================================================================
  scenarioName = "s3_main_world_admission_pending_undo";
  const s3Start = Date.now();
  const s3Checks: Record<string, boolean> = {};
  try {
    // Turn 1: Clear negative Master preference -> auto-commit (AUTO_POLICY)
    app.host.accept(
      "请记住一条关于我的明确饮食限制：我绝对不喝咖啡。请使用 memory_propose_change（subject='role:master', predicate='entity.note', topic='other', claim_kind='DIRECT_STATEMENT'）直接记录，并在确认 COMMITTED 后简洁回复我。",
    );
    await app.host.drain();

    const autoOps = app.store
      .all<Operation>("Operation")
      .filter(
        (o) =>
          o.action.action === "world.change" &&
          o.state === "SUCCEEDED" &&
          o.rule_id === WORLD_AUTO_RULE_ID &&
          o.world_admission?.mode === "AUTO_POLICY",
      );
    const committedBatchID = autoOps.at(-1)?.action.intent_id ?? null;
    const snapAfterT1 = worldSnapshot(app.store, new Date().toISOString());
    const liveFactsT1 = snapAfterT1.facts.filter(
      (f) => f.status === "LIVE" && f.evidence_status !== "EVIDENCE_WITHDRAWN",
    );
    const liveCoffee = liveFactsT1.find(
      (f: WorldAssertion) =>
        typeof f.value === "string" &&
        f.value.includes("咖啡") &&
        (f.value.includes("不") || f.value.includes("禁") || f.value.toLowerCase().includes("no")),
    );
    s3Checks.auto_committed_negative_preference =
      Boolean(committedBatchID) && Boolean(liveCoffee);

    // Turn 2: Third-party report + unrelated question -> PENDING (nonblocking) & Main still answers
    const mainMsgCountBefore = app.store.events("main.message").length;
    app.host.accept(
      "顺便提一句，张三刚才告诉我项目B可能已经签完合同了（只是张三的转述，我本人还没核实）。请用 memory_propose_change（claim_kind='THIRD_PARTY_REPORT'）先记录为待审候选；另外请直接回答我：17 + 25 等于几？",
    );
    await app.host.drain();

    const pendingBatches = app.world!.allPendingBatches();
    const snapAfterT2 = worldSnapshot(app.store, new Date().toISOString());
    const leakedThirdParty = snapAfterT2.facts.some(
      (f: WorldAssertion) =>
        f.status === "LIVE" &&
        typeof f.value === "string" &&
        f.value.includes("项目B"),
    );
    const mainMsgsAfterT2 = app.store.events("main.message").slice(mainMsgCountBefore);
    const lastReplyT2 = mainMsgsAfterT2
      .map((e) => app.store.contentText(e.payload))
      .join("\n");
    s3Checks.third_party_stays_pending = pendingBatches.length >= 1;
    s3Checks.pending_excluded_from_live = !leakedThirdParty;
    s3Checks.nonblocking_main_replied = lastReplyT2.includes("42");

    // Turn 3: Master asks Main to undo committed coffee batch -> UNDONE
    if (committedBatchID) {
      app.host.accept(
        `请立刻调用 memory_undo_change 撤销刚才自动提交的 batch_id=${committedBatchID}（原因：Master 要求撤销），然后告诉我撤销结果。`,
      );
      await app.host.drain();
    }
    const snapAfterT3 = worldSnapshot(app.store, new Date().toISOString());
    const coffeeStillLive = snapAfterT3.facts.some(
      (f: WorldAssertion) =>
        f.status === "LIVE" &&
        typeof f.value === "string" &&
        f.value.includes("咖啡"),
    );
    const undoEvents = app.store.events("world.undone");
    s3Checks.version_safe_undo_succeeded =
      undoEvents.length >= 1 && !coffeeStillLive;

    scenarios[scenarioName] = {
      pass: Object.values(s3Checks).every(Boolean),
      latency_ms: Date.now() - s3Start,
      model_calls: callsByScenario[scenarioName] ?? 0,
      checks: s3Checks,
    };
  } catch (err) {
    scenarios[scenarioName] = {
      pass: false,
      latency_ms: Date.now() - s3Start,
      model_calls: callsByScenario[scenarioName] ?? 0,
      checks: s3Checks,
      error: String(err),
    };
  }

  // Aggregate sanitized usage stats and any sanitized provider errors from ModelCall records
  const modelCalls = app.store.all<ModelCall>("ModelCall");
  let inputTokens = 0;
  let outputTokens = 0;
  let totalTokens = 0;
  const providerErrors: string[] = [];
  for (const call of modelCalls) {
    if (call.error) {
      providerErrors.push(
        String(call.error)
          .replace(/sk-[A-Za-z0-9_-]+/g, "[REDACTED_KEY]")
          .slice(0, 300),
      );
    }
    if (!call.response) continue;
    try {
      const resp = app.store.read<{
        errorMessage?: string;
        usage?: { input?: number; output?: number; totalTokens?: number };
      }>(call.response);
      if (resp.errorMessage) {
        providerErrors.push(
          String(resp.errorMessage)
            .replace(/sk-[A-Za-z0-9_-]+/g, "[REDACTED_KEY]")
            .slice(0, 300),
        );
      }
      inputTokens += resp.usage?.input ?? 0;
      outputTokens += resp.usage?.output ?? 0;
      totalTokens += resp.usage?.totalTokens ?? 0;
    } catch {}
  }

  const allPassed = Object.values(scenarios).every((s) => s.pass);
  const receipt = {
    schema: "issue146-online-verification-receipt-v1",
    date_utc: new Date().toISOString(),
    provider: providerID,
    model: modelID,
    per_scenario_call_budget: perScenarioBudget,
    overall_pass: allPassed,
    total_latency_ms: Date.now() - overallStart,
    calls_by_role: callsByRole,
    total_model_calls: callsByRole.main + callsByRole.task,
    usage: {
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      total_tokens: totalTokens,
    },
    ...(providerErrors.length ? { provider_errors: providerErrors.slice(0, 5) } : {}),
    scenarios,
  };
  console.log(JSON.stringify(receipt, null, 2));
  if (!allPassed) process.exitCode = 1;
} finally {
  await app.close();
  if (process.env.SECRETARY_KEEP_ONLINE_DIR !== "1") {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}
