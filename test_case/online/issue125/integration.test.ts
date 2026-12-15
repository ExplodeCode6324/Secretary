import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  budgetConfig,
  requestBudget,
} from "../../../src/pi_secretary/src/budget.ts";
import { digest, hash, read, seal, manifest } from "../issue145/common.ts";
import { freeze, verify, identityOf, checkDispatch } from "./control.ts";
import { pressure, summarizePressure } from "./pressure.ts";
import { accountBlocked, serviceMetadata } from "./wire.ts";
import { report, type journal } from "./report.ts";
import { bindTurns, continuation, scanCrops } from "./continuation.ts";
import { checkColdExit } from "./selection.ts";
import { generation } from "./generation.ts";
import { exposureBeforeRead } from "./cold.ts";
import { frozenTurns } from "./layout.ts";
import {
  admitIntegration,
  asWindow,
  config,
  integration,
  matrix,
  model,
  oracle,
  plan,
  profile,
  scenarios,
  firstWindow,
  fixedWindow,
  execution,
  windowPolicy,
  announced,
  priorIntegration,
  priorWindows,
  readMatrix,
  branch,
  workload,
  opportunityPolicy,
  workPolicy,
  endpoint,
} from "./plan.ts";

test("integration admission and fixed neutral control preserve original sources and independent answers", () => {
  assert.equal(branch, "codex/benchmark8-p16-feedback");
  for (const name of scenarios) {
    if (["cut", "checkpoint"].includes(name))
      assert.throws(() => admitIntegration(name, true, false));
    else admitIntegration(name, true, false);
    if (name === "probe")
      assert.throws(() => admitIntegration(name, false, false));
    else admitIntegration(name, false, false);
    assert.throws(() => admitIntegration(name, false, true));
  }
  for (const bad of ["", "quick", "T3UE", profile])
    assert.throws(() => admitIntegration(bad, true, false));
  for (const bad of [
    "128000",
    0,
    65536,
    ...priorWindows,
    127999,
    1000001,
    undefined,
    null,
    128000.1,
  ])
    assert.throws(() => asWindow(bad));
  const old = plan("cold"),
    alternate = plan("cold-neutral");
  assert.equal(old[10][1], "请只给青山二字加引号。");
  assert.notDeepEqual(old[10], alternate[10]);
  alternate[10] = old[10];
  assert.deepEqual(alternate, old);
  assert.deepEqual(oracle("cold"), oracle("cold-neutral"));
  assert(plan("T5").some(([op, n]) => op === "quiet" && n === 2));
});

test("P13 grows only simulated cold, preserving original volumes, answers and read offsets", () => {
  const original = plan("cold");
  const mode = { live: false, window: fixedWindow };
  const script = plan("cold", mode);
  assert.equal(
    digest(original),
    "78e1470d9427ba735ab6ab7ba6722182092bb132888ee366a4d3a99123ea1b0e",
  );
  assert.equal(
    digest(oracle("cold")),
    "75f223af9648cf531880c8be31605406c1e6c56e5046b0ce3e3695069566bfc9",
  );
  assert.equal(
    digest(script),
    "98a5bff6497b2622893a14d76b09076367741059b76a01716f91a27fa1e86575",
  );
  assert.deepEqual(plan("cold", { ...mode, live: true }), original);
  assert.deepEqual(plan("cold", { ...mode, window: 200000 }), original);
  assert.deepEqual(plan("cold", { live: false }), original);
  assert.deepEqual(plan("cold-neutral", mode), plan("cold-neutral"));
  const ids = new Set<string>();
  const bytes: number[] = [];
  assert.equal(script.length, original.length);
  for (const [step, [op, value]] of script.entries()) {
    if (op !== "inventory") {
      assert.deepEqual(script[step], original[step]);
      continue;
    }
    const lines = String(value).split("\n");
    assert.equal(lines.length, 331);
    assert.equal(lines.slice(0, 221).join("\n"), original[step][1]);
    bytes.push(Buffer.byteLength(JSON.stringify(value)));
    for (const line of lines.slice(1)) {
      const id = /^档案号 (H-\d+)，/.exec(line)?.[1];
      assert(id && !ids.has(id));
      ids.add(id);
    }
  }
  assert.deepEqual(bytes, [30976, 31122, 31172, 31117]);
  assert.equal(ids.size, 1320);
  for (const [i, atom] of (oracle("cold") as string[]).slice(0, 4).entries()) {
    const at = i < 2 ? 2 : 7;
    assert.equal(
      script
        .map(([, v]) => String(v))
        .join("\n")
        .split(atom).length,
      2,
    );
    assert(
      Array.from(String(script[at][1])).slice(0, 760).join("").includes(atom),
    );
  }
});

for (const window of [128000, 128001, 200000, 300000, 1000000])
  test(
    "Core " +
      window +
      " has seven exact role tiers and no cross-profile wire fallback",
    (t) => {
      const old = process.env;
      t.after(() => {
        process.env = old;
      });
      const c = matrix(window);
      process.env = { ...old, ...c.env };
      assert.equal(c.safety, Math.ceil(window / 20));
      let cases = 0;
      for (const role of Object.keys(c.roles) as (keyof typeof c.roles)[]) {
        const expected = c.roles[role],
          policy = budgetConfig(role);
        assert.equal(policy.inputLimit, window);
        assert.equal(policy.outputLimit, expected.limit);
        assert.equal(policy.reasoning, "off");
        if (role === "summary") assert.equal(policy.retryOutputTokens, 16384);
        for (const tier of ["initial", "retry"] as const) {
          const tokens = expected[tier];
          if (!tokens) continue;
          cases++;
          const tools = ["main", "task"].includes(role)
            ? [
                {
                  name: "check",
                  description: "check",
                  parameters: { type: "object" as const, properties: {} },
                },
              ]
            : [];
          const budget = requestBudget(model, [], { role, tier, tools });
          const body = {
            model: model.id,
            messages: [{ role: "user", content: "test" }],
            max_tokens: tokens,
            stream: true,
            stream_options: { include_usage: true },
            tools: tools.map((tool) => ({ type: "function", function: tool })),
            thinking: { type: "disabled" },
          };
          generation(role, body, budget, window);
          assert.throws(() =>
            generation(
              role,
              {
                ...body,
                thinking: { type: "enabled" },
                reasoning_effort: "low",
              },
              budget,
              window,
            ),
          );
          assert.equal(
            budget.usable_input_tokens,
            window - c.safety - (tools.length ? 4096 : 0) - tokens,
          );
          const bound = {
            ...budget,
            estimated_tokens: budget.usable_input_tokens,
            occupancy: 1,
          };
          generation(role, body, bound, window);
          assert.equal(
            pressure(bound, bound, JSON.stringify(body), null).headroom,
            0,
          );
          assert.throws(
            () =>
              generation(
                role,
                body,
                { ...bound, estimated_tokens: budget.usable_input_tokens + 1 },
                window,
              ),
            /WIRE_INPUT_OVERFLOW/,
          );
          assert.throws(() => generation(role, body, budget));
          assert.throws(() =>
            generation(role, body, budget, window === 100000 ? 64000 : 100000),
          );
          assert.throws(() =>
            generation(
              role,
              { ...body, max_tokens: tokens + 1 },
              budget,
              window,
            ),
          );
          assert.throws(() =>
            generation(role, { ...body, budget_tokens: 300 }, budget, window),
          );
          assert.throws(
            () =>
              generation(
                role,
                body,
                { ...budget, world_reserve_tokens: 1 },
                window,
              ),
            /WORLD_RESERVE/,
          );
          assert.throws(() =>
            generation(
              role,
              body,
              {
                ...budget,
                generation_policy: {
                  ...budget.generation_policy,
                  input_limit_tokens: null,
                },
              },
              window,
            ),
          );
        }
      }
      assert.equal(cases, 7);
    },
  );

test("stopped #189 and #125 reports remain read-only; historical or drifted snapshots cannot resume", (t) => {
  const root = fs.mkdtempSync(
    path.join(fs.realpathSync(os.tmpdir()), "stage2-fixture-"),
  );
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, "source");
  fs.mkdirSync(dir, { mode: 0o700 });
  const token = freeze(dir, "cold", false, execution);
  const value = verify(dir, token);
  const current = value.snapshot;
  assert.equal(current.transport.announced, announced);
  assert.equal(current.transport.id, "deepseek-v4.1-flash");
  const old = {
    ...value.snapshot,
    profile,
    script: plan("cold"),
    env: { ...config, SECRETARY_MODE: "fixture" },
  };
  delete old.campaign;
  delete old.windowPolicy;
  delete old.window;
  delete old.configuration;
  for (const [name, snapshot] of Object.entries({
    legacy: { ...old, profile: undefined },
    prior: old,
    unknown: { ...old, profile: "future" },
    drift: { ...value.snapshot, window: 64000 },
    priorPair: {
      ...old,
      profile: priorIntegration,
      window: 100000,
      configuration: digest(readMatrix(100000)),
      env: { ...readMatrix(100000).env, SECRETARY_MODE: "fixture" },
    },
    crossPair: { ...value.snapshot, profile: priorIntegration },
    oldScript: { ...current, script: old.script },
    expandedPrior: { ...old, script: current.script },
    previousV2: {
      ...current,
      window: firstWindow,
      candidates: [firstWindow],
      configuration: digest(matrix(firstWindow)),
      windowPolicy: undefined,
      env: { ...matrix(firstWindow).env, SECRETARY_MODE: "fixture" },
    },
    missing: { ...current, windowPolicy: undefined },
    disguisedV2: { ...old, campaign: current.campaign },
    wrongBranch: { ...current, branch: "codex/benchmark8-p8-operations" },
    announcement: {
      ...current,
      transport: {
        ...current.transport,
        announced: "DeepSeek V4.1 Flash 1017",
      },
    },
    wrongId: { ...current, transport: { ...current.transport, id: announced } },
    expanded: {
      ...current,
      expansion: { reason: "HEALTHY_CAPACITY_OVERFLOW" },
    },
    wrongRole: {
      ...current,
      env: { ...current.env, SECRETARY_MAIN_REQUEST_OUTPUT_TOKENS: "16384" },
    },
    current,
  })) {
    const at = path.join(root, name);
    fs.mkdirSync(at, { mode: 0o700 });
    const f = { ...value, snapshot };
    const frozen = digest(f);
    seal(at + "/freeze.json", f);
    seal(at + "/expected.json", read(dir + "/expected.json"));
    seal(at + "/reserved.json", { token: frozen });
    const closed = { token: frozen, exit: 1, files: manifest(at) };
    seal(at + "/closed.json", closed);
    const before = manifest(at);
    assert.throws(() => report(at, "other"), /RECEIPT_HASH/);
    if (name !== "current") assert.throws(() => verify(at, frozen));
    if (!["legacy", "prior", "priorPair", "current"].includes(name))
      assert.throws(() => report(at, digest(closed)));
    else {
      const result = report(at, digest(closed));
      assert.equal(result.status, "INCOMPLETE");
      if (name === "current") {
        assert.equal(result.windowPolicy, windowPolicy);
        assert.equal(result.announced, announced);
      }
      assert.equal(
        result.profile,
        name === "legacy"
          ? undefined
          : name === "prior"
            ? profile
            : name === "priorPair"
              ? priorIntegration
              : integration,
      );
    }
    assert.deepEqual(manifest(at), before);
  }
});

test("tool continuations retain loop, input, host and working memory together", () => {
  const a = {
    loop: "a",
    inputs: ["x"],
    snapshot: "memory",
    frozen: "header",
    host: "context",
    revision: 1,
  };
  const b = { ...a, loop: "b", inputs: ["y"], host: "next" };
  assert.deepEqual(frozenTurns([a, a, b]), { turns: 2, continuations: 1 });
  for (const field of ["host", "snapshot", "frozen", "revision", "inputs"])
    assert.throws(
      () => frozenTurns([a, { ...a, [field]: "wrong" }]),
      /TURN_SNAPSHOT_DRIFT/,
    );
  assert.throws(
    () => frozenTurns([a, { ...b, inputs: ["x"] }]),
    /INPUT_LOOP_DRIFT/,
  );
});

test("pointer, retained answer, visible target and complete row are separate observations", () => {
  const input = "H-73003 test answer Q8M-317";
  const scan = (content: string, state: unknown = "") =>
    exposureBeforeRead("Q8M-317", input, [{ content }], [{ state }]);
  assert(scan("H-73003").pointerOnly);
  assert(scan("", { commitment: "Q8M 317" }).retained);
  assert(scan("H-73003 Q8M-317").visible);
  assert(!scan("H-73003 Q8M-317").row);
  assert(scan(input).row);
  assert(!scan(input).pointerOnly);
});

test("W binds private off policy, same candidate, account, deadlines, exclusions and capacity", async () => {
  const {
    checkSelection,
    checkP4Candidates,
    checkApproval,
    checkCapacity,
    campaign,
    candidates,
    lowerBound,
    opportunityHash,
  } = await import("./selection.ts");
  const core = "1".repeat(40),
    benchmark = "2".repeat(40);
  const deadline = "2030-01-01T00:00:00.000Z";
  const record = {
    version: campaign,
    workload,
    opportunityPolicy,
    workPolicy,
    identity: digest("identity"),
    deadline,
    purpose: "W",
    track: "private",
    run: "pair-fixture",
    core,
    benchmark,
    configuration: digest(matrix(fixedWindow)),
    ...execution,
    variant: "original",
    servedVersion: "UNKNOWN",
    materials: digest("materials"),
    opportunities: opportunityHash(deadline),
    decision: digest("decision"),
    evidence: { secretary: digest("source"), prokbot: digest("control") },
    excluded: [],
    coreCapacity: { label: "positive", closed: digest("closed") },
  };
  assert.equal(checkSelection(record, core), 300000);
  const { windowPolicy: _, ...missingPolicy } = record;
  assert.throws(() => checkSelection(missingPolicy, core), /W_FIELDS/);
  const excluded = [
    {
      window: fixedWindow,
      reason: "FORMAL_CAP_UNKNOWN",
      evidence: digest("rejection"),
    },
  ];
  checkSelection({ ...record, variant: "native-budget-v1", excluded }, core);
  for (const change of [
    { purpose: "F" },
    { windowPolicy: "legacy" },
    { windowPolicy: "issue8-fixed-200000-v2" },
    { window: 200000, candidates: [200000] },
    {
      configuration:
        "052827124c6b1f40edf58e7cad803be4606f22b34d6b47c9700120ec04c88721",
    },
    {
      window: firstWindow,
      candidates: [firstWindow],
      configuration: digest(matrix(firstWindow)),
    },
    {
      window: 500000,
      candidates: [500000],
      configuration: digest(matrix(500000)),
    },
    {
      configuration: digest({
        ...matrix(fixedWindow),
        prokbotThreshold: 87040,
      }),
    },
    {
      variant: "native-budget-v1",
      excluded: [{ ...excluded[0], window: firstWindow }],
    },
    { variant: "native-budget-v1", excluded: [...excluded, ...excluded] },
    { version: "issue8-private-pair-v1" },
    { track: "public" },
    { core: benchmark },
    { benchmark: "dirty" },
    { run: "../run" },
    { window: 100000 },
    { variant: "native-budget-v1" },
    {
      variant: "native-budget-v1",
      excluded: [{ ...excluded[0], reason: "NETWORK_ERROR" }],
    },
    { workPolicy: "low-v1" },
    { workload: "issue8-private-window-v3" },
    { opportunityPolicy: "legacy" },
    { identity: null },
    { deadline: "2031-01-01T00:00:00.000Z" },
    { opportunities: digest("ordinary") },
    { evidence: { ...record.evidence, pi: digest("other") } },
    { evidence: { secretary: digest("one") } },
    { evidence: { ...record.evidence, secretary: record.evidence.prokbot } },
    { coreCapacity: null },
    { candidates: [128000, 128001] },
    { candidates: [] },
    { excluded },
    { inputs: digest("other") },
  ])
    assert.throws(() => checkSelection({ ...record, ...change }, core));
  // The disabled target takes precedence over any deadline on offline reads.
  if (process.env.BENCHMARK_DISABLE_TARGET)
    assert.throws(() => checkDispatch({ deadline }), /TARGET_DISABLED/);
  assert.throws(
    () => checkDispatch({ deadline: "2000-01-01T00:00:00.000Z" }),
    process.env.BENCHMARK_DISABLE_TARGET ? /TARGET_DISABLED/ : /W_EXPIRED/,
  );
  const expansion = {
    arm: "secretary",
    reason: "HEALTHY_CAPACITY_OVERFLOW",
    x: 122000,
    limit: 1000000,
    evidence: digest("healthy"),
  } as const;
  const window = lowerBound(expansion.x);
  assert.equal(lowerBound(104637 + 8192 + 4096), 123079);
  assert.deepEqual(
    candidates({ ...expansion, arm: "prokbot", x: 140000 }),
    [128000, 140000],
  );
  const prior = {
    window: firstWindow,
    reason: expansion.reason,
    evidence: expansion.evidence,
  };
  const larger = {
    ...record,
    expansion,
    window,
    candidates: [firstWindow, window],
    configuration: digest(matrix(window)),
    excluded: [prior],
  };
  checkP4Candidates({
    window: firstWindow,
    candidates: [firstWindow],
    expansion: null,
  });
  checkP4Candidates(larger);
  assert.throws(() => checkSelection(larger, core), /W_EXPANSION_DISABLED/);
  const revised = {
    ...larger,
    variant: "native-budget-v1",
    excluded: [prior, { ...excluded[0], window }],
  };
  checkP4Candidates(revised);
  assert.throws(() => checkSelection(revised, core), /W_EXPANSION_DISABLED/);
  for (const change of [
    { candidates: [window, firstWindow] },
    { candidates: [firstWindow, window, window + 1] },
    { expansion: null },
    { expansion: { ...expansion, x: 1000 } },
    { expansion: { ...expansion, limit: window - 1 } },
    { expansion: { ...expansion, reason: "SUMMARY_REPAIR_REQUIRED" } },
    { window: window + 1 },
  ])
    assert.throws(() => checkP4Candidates({ ...larger, ...change }));
  for (const change of [
    { excluded: [] },
    { excluded: revised.excluded.toReversed() },
    { excluded: [prior, prior] },
    {
      excluded: [{ ...prior, evidence: digest("other") }, revised.excluded[1]],
    },
    { candidates: [window, firstWindow] },
    { candidates: [firstWindow, window, window + 1] },
    { expansion: null },
    { expansion: { ...expansion, x: 1000 } },
    { expansion: { ...expansion, limit: window - 1 } },
    { expansion: { ...expansion, reason: "SUMMARY_REPAIR_REQUIRED" } },
    { window: window + 1, configuration: digest(matrix(window + 1)) },
  ])
    assert.throws(() => checkSelection({ ...revised, ...change }, core));
  const selectionHash = digest(record);
  const approval = {
    selection: record,
    benchmark,
    selectionHash,
    before: { identity: record.identity },
    probe: { selection: selectionHash, benchmark, identity: record.identity },
  };
  const snapshot = {
    head: core,
    ...execution,
    scenario: "cold",
    configuration: record.configuration,
    profile: integration,
    transport: { announced, id: model.id },
    workPolicy,
    workload,
    campaign,
    opportunityPolicy,
    branch,
  };
  checkApproval(snapshot, approval);
  for (const previous of [
    "codex/benchmark8-p13-hard-cap",
    "codex/benchmark8-p14-citations",
    "codex/benchmark8-p15-edits",
  ])
    assert.throws(
      () => checkApproval({ ...snapshot, branch: previous }, approval),
      /W_BRANCH/,
    );
  assert.throws(() =>
    checkApproval(snapshot, {
      ...approval,
      probe: { ...approval.probe, selection: digest("other") },
    }),
  );
  assert.throws(() =>
    checkApproval(snapshot, {
      ...approval,
      selection: { ...record, run: "other" },
    }),
  );
  assert.throws(() =>
    checkApproval(snapshot, {
      ...approval,
      before: { identity: digest("other") },
    }),
  );
  for (const change of [
    { branch: "codex/benchmark8-integration" },
    { branch: "codex/benchmark8-p12-summary" },
    { branch: "codex/benchmark8-p8-operations" },
    { windowPolicy: undefined },
    { transport: { announced: model.id, id: model.id } },
    { branch: "codex/benchmark8-p4-window" },
    { branch: "codex/benchmark8-p5-summary" },
    { profile: priorIntegration },
    { campaign: "old" },
    { workPolicy: "low-v1" },
  ])
    assert.throws(() => checkApproval({ ...snapshot, ...change }, approval));
  const result = {
    ...snapshot,
    announced,
    status: "FIXTURE_ONLY",
    ...coldFixture().report,
    gap: [],
  };
  checkCapacity(record, result);
  const recovered = {
    recovered: true,
    successor: result.pressure.requests[0].id,
    crops: [3],
  };
  const recovery = (blocked: object[]) => ({
    pressure: { ...result.pressure, blocked },
  });
  checkCapacity(record, { ...result, ...recovery([recovered]) });
  for (const blocked of [
    [{ ...recovered, crops: [] }],
    [{ ...recovered, successor: null }],
    [{ ...recovered, successor: "unknown" }],
    [recovered, recovered],
  ])
    assert.throws(
      () => checkCapacity(record, { ...result, ...recovery(blocked) }),
      /W_CORE_CAPACITY/,
    );
  assert.throws(() => checkCapacity(missingPolicy, result), /W_WINDOW_POLICY/);
  for (const change of [
    { windowPolicy: undefined },
    { branch: "codex/benchmark8-p8-operations" },
    { candidates: [firstWindow, fixedWindow] },
    { expansion: undefined },
    { announced: "DeepSeek V4.1 Flash 1017" },
  ])
    assert.throws(() => checkCapacity(record, { ...result, ...change }));
  for (const change of [
    { live: true },
    { window: 64000 },
    { head: benchmark },
    { scenario: "task" },
    { status: "INCOMPLETE" },
    { gap: [{}] },
    { starts: [{}] },

    { pressure: { peak: { headroom: 0 } } },
    { pressure: { peak: { headroom: 1 }, blocked: [{ recovered: false }] } },
  ])
    assert.throws(
      () => checkCapacity(record, { ...result, ...change }),
      /W_CORE_CAPACITY/,
    );
});

test("P3 matrices remain byte-exact readers only", () => {
  assert.deepEqual(
    priorWindows.map((w) => digest(readMatrix(w))),
    [
      "0d163eac87620e74c0c6a1cfe98c15a733455cc92f0e291b2226fc4e3fb698dc",
      "c327083a7bd3f98e931e0448e4955dae6d4d530e1ff826711befbbd4a381013a",
      "dea157bd2233009e43b92b5be52d846db652cb10c4187e29ac1007d28abd94ed",
    ],
  );
  for (const w of priorWindows) assert.throws(() => matrix(w));
});
test("P4 reuses a verified account without checking funds", () => {
  const raw = {
    workspace: "local fixture",
    account: "work",
    source: "fixture",
    at: "2026-01-01T00:00:00Z",
    endpoint,
    model: model.id,
    sameHermesGo: true,
  };
  const key = digest("inert");
  assert.deepEqual(
    identityOf(raw, key),
    identityOf(
      { ...raw, balance: "UNKNOWN", fundsConfirmed: false, quota: "none" },
      key,
    ),
  );
  assert.notDeepEqual(identityOf(raw, key), identityOf(raw, digest("other")));
  for (const change of [
    { account: "UNKNOWN" },
    { workspace: "" },
    { endpoint: "other" },
    { model: "other" },
    { sameHermesGo: false },
  ])
    assert.throws(() => identityOf({ ...raw, ...change }, key));
  assert(accountBlocked(402));
  assert(accountBlocked(429, '{"error":"insufficient_quota"}'));
  assert(!accountBlocked(429, "rate limited"));
  assert(!accountBlocked(200, 'data: {"text":"insufficient_quota"}'));
});

test("model version is never inferred from the stream fingerprint", () => {
  const data = (version?: string) =>
    "data: " +
    JSON.stringify({ model_version: version, system_fingerprint: "routing" });
  assert.deepEqual(serviceMetadata(data()), {
    returnedVersion: "UNKNOWN",
    serviceFingerprints: ["routing"],
  });
  assert.equal(serviceMetadata(data("one"), "one").returnedVersion, "one");
  for (const raw of [data(), data("two"), data("one") + "\n" + data("two")])
    assert.throws(() => serviceMetadata(raw, "one"), /SERVICE_VERSION_DRIFT/);
});

test("D9 binds the policy and announcement inside the configuration digest", () => {
  assert.equal(fixedWindow, 300000);
  const config = matrix(fixedWindow);
  assert.equal(windowPolicy, "issue8-fixed-300000-v1");
  assert.equal(announced, "DeepSeek V4.1 Flash 1214");
  assert.equal(config.windowPolicy, windowPolicy);
  assert.equal(config.announced, announced);
  assert.equal(config.prokbotThreshold, 204000);
  assert.equal(config.safety, 15000);
  assert.equal(matrix(200000).windowPolicy, undefined);
  const usable = (w: number) => w - Math.ceil(w / 20) - 8192 - 4096;
  const u = usable(fixedWindow);
  assert.equal(u, 272712);
  assert.equal(Math.ceil(0.6 * u), 163628);
  assert.equal(Math.floor(0.3 * u), 81813);
  assert.equal(Math.floor((35 * u) / 100), 95449);
  for (const [pct, min] of [
    [30, 296866],
    [35, 256304],
  ]) {
    assert.equal(Math.floor((pct * usable(min)) / 100), 80920);
    assert.equal(Math.floor((pct * usable(min - 1)) / 100), 80919);
  }
  assert.equal(config.model, "deepseek-v4.1-flash");
  assert.equal(config.catalogWindow, 1000000);
  assert.equal(config.catalogOutput, 384000);
  assert.equal(
    digest(config),
    "fddf14d50b0faa0fa85537ff969686889c0d8d5962209dccbed99d717f4e1337",
  );
  assert.equal(
    digest(matrix(firstWindow)),
    "f919e231360ed1b2ebc0824992dffa671f7f6d8772039e42be6d2f5d56192a10",
  );
});

test("D9 cannot consume a P4 expansion or change window on a fresh label", (t) => {
  const root = fs.mkdtempSync(
    path.join(fs.realpathSync(os.tmpdir()), "i125-expansion-"),
  );
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const expansion = {
    reason: "HEALTHY_CAPACITY_OVERFLOW",
    arm: "prokbot",
    x: 200000,
    limit: 1000000,
    evidence: digest("test-only"),
  } as const;
  seal(path.join(root, ".p4-expansion.json"), expansion);
  const before = manifest(root);
  for (const change of [
    { expansion },
    { windowPolicy: "" },
    { windowPolicy: "issue8-fixed-200000-v1" },
    { windowPolicy: "issue8-fixed-200000-v2" },
    { window: 200000, candidates: [200000] },
    { windowPolicy: "issue8-fixed-500000-v1" },
    { candidates: [128000, 200000] },
    { window: 128000 },
    { window: 500000 },
  ])
    assert.throws(
      () => freeze(root, "cold", false, { ...execution, ...change }),
      /W_/,
    );
  assert.deepEqual(manifest(root), before);
});

test("pressure counts World once and separates an unsent refusal from an unresolved request", () => {
  const b = {
    role: "main",
    generation_policy: { tier: "initial" },
    effective_context_window: 128000,
    estimated_tokens: 104637,
    safety_margin_tokens: 6400,
    world_reserve_tokens: 6000,
    effective_output_tokens: 8192,
    tool_reserve_tokens: 4096,
    usable_input_tokens: 109312,
  };
  const observed = pressure({ ...b, estimated_tokens: 104630 }, b, "{}", null);
  assert.equal(observed.x, 116925);
  assert.equal(observed.lowerBound, 123079);
  assert.equal(observed.headroom, 4675);
  const prompt = pressure(b, b, "{}", 109313);
  assert.equal(prompt.headroom, -1);
  const refusal = {
    event_type: "model.capacity_blocked",
    event_id: "first",
    payload: {
      sent: false,
      loop_id: "same",
      request_budget: { ...b, estimated_tokens: 111000 },
    },
  };
  const result = summarizePressure(
    [
      {
        q: {
          call: { id: "second" },
          role: "main",
          body: "{}",
          budget: b,
          preflight: b,
        },
        r: null,
      },
    ],
    true,
    [refusal],
    (v) => v,
  );
  assert.equal(result.blocked[0].estimate?.headroom, -1688);
  assert.equal(result.blocked[0].recovered, false);
  assert.equal(result.requests[0].transport, "UNKNOWN");
  assert.equal(result.requests[0].prompt, null);
});

// Small synthetic journal and wire ledger. Keep all native cold input steps,
// including an optional successful tool round after the planned restart.
type Entry = Record<string, any>;
function coldFixture(
  second = false,
  live = false,
  window: number = fixedWindow,
) {
  const script = plan("cold", { live, window }),
    session = "s";
  const index = { status: "ready", indexed_journal_sequence: 120 };
  const starts = [1, 2].map((n) => ({
    session,
    domain: "d",
    epoch: n,
    pid: n + 10,
    sequence: n === 1 ? 0 : 112,
    index,
  }));
  const input: Entry[] = [],
    main: Entry[] = [],
    events: Entry[] = [],
    files: Entry = {},
    checkpoints: Entry[] = [];
  const requests = script.map((_, step) => "cmd" + step);
  const event = (type: string, frame: number, payload: Entry) =>
    events.push({
      event_type: type,
      event_id: "e" + frame,
      frame,
      payload,
      scope: { session_id: session },
    });
  for (const [step, [op, value]] of script.entries()) {
    const frame = step * 10;
    for (const [name, n] of [
      ["before", 1],
      ["after", 9],
    ] as const)
      checkpoints.push({
        name: name + "-" + step + ".json",
        sequence: frame + n,
      });
    if (!["main", "inventory", "ask"].includes(op)) continue;
    const sha = hash(String(value)),
      id = "i" + step,
      after = step === 12;
    const row = {
      id,
      producer: "MASTER",
      payload: { sha256: sha },
      session_id: session,
      dedupe_key: requests[step],
    };
    input.push({ ...row, state: "HANDLED", frame: frame + 8 });
    event("input.accepted", frame + 2, row);
    files["input-" + step] = { sha, input: id, ids: ["e" + (frame + 2)] };
    const positions = input.filter(
      (i) =>
        !((step > 4 && i.id === "i0") || (second && step > 9 && i.id === "i2")),
    );
    const resident = positions.map((i) => i.id),
      ids: string[] = [];
    const answer = "answer" + step;
    for (const tool of after ? [true, false] : [false]) {
      const call = { id: "m" + step + (tool ? "t" : "") },
        sequence = frame + (after && !tool ? 6 : 3);
      ids.push(call.id);
      const content = tool
        ? [{ type: "toolCall", id: "t", name: "memory_search" }]
        : [{ type: "text", text: answer }];
      const messages: Entry[] = positions.map((i) => ({
        role: "user",
        content: script[Number(i.id.slice(1))][1],
      }));
      if (after && !tool)
        messages.push(
          {
            role: "assistant",
            tool_calls: [{ id: "t", function: { name: "memory_search" } }],
          },
          { role: "tool", tool_call_id: "t", content: "result" },
        );
      event("main.message", sequence + 1, {
        display_call_id: call.id,
        role: "assistant",
        stopReason: tool ? "toolUse" : "stop",
        content,
      });
      if (tool)
        event("main.message", sequence + 2, {
          role: "toolResult",
          toolName: "memory_search",
          toolCallId: "t",
          isError: false,
          content: "result",
        });
      main.push({
        q: {
          call,
          step,
          sequence,
          session,
          index,
          epoch: after ? 2 : 1,
          pid: after ? 12 : 11,
          body: JSON.stringify({ messages }),
        },
        payload: { resident_input_ids: resident },
        header: {
          inputs: [id],
          inputPositions: resident.map((id, index) => ({ id, index })),
        },
        body: { messages },
        r: {
          parsed: {
            finish: tool ? "tool_calls" : "stop",
            text: tool ? "" : answer,
          },
          done: { content },
        },
      });
    }
    event("input.handled", frame + 8, { inputs: [id] });
    files["reply-" + step] = { input: id, answer, ids };
  }
  const covered: Entry[] = [0, 2].map((step, n) => ({
    id: "i" + step,
    cycle: "c" + n,
    upper: 12 + n * 22,
    completed: 38 + n * 50,
    original: script[step][1],
    sha: hash(String(script[step][1])),
    proof: hash("proof" + n),
  }));
  const cycles = () =>
    covered.map((c) => ({
      id: c.cycle,
      upper: c.upper,
      frame: c.completed,
      originals: [c.id],
    }));
  const crops = (second ? [44, 94] : [44]).map((frame, i) => ({
    frame,
    job: "j" + i,
    before: { occupancy: 0.7, estimated_tokens: 10 },
    after: { estimated_tokens: 5 },
  }));
  const chain = Array.from({ length: 130 }, (_, i) => hash(String(i)));
  const states: Entry[] = crops.map(({ frame, job }, n) => ({
    frame,
    session_id: session,
    context_compaction: { job_id: job },
    input_projection_ref: {
      sha256: hash(job),
      version: 2,
      session_id: session,
      considered_journal_sequence: frame - 1,
      previous_receipt_ref: n ? { sha256: hash("j0") } : null,
      window_input_ids: [],
      coverage_ref: {
        session_id: session,
        journal_sequence: frame - 1,
        journal_digest: chain[frame - 1],
        cycle_proof_refs: [{ sha256: covered[n].proof }],
      },
    },
  }));
  const j = {
    events,
    chain,
    // Synthetic receipt index only. No storage mutations or crop jobs.
    history: [],
    frames: [],
    changes: (type: string) => (type === "Consciousness" ? states : []),
    latest: () => input,
    get: (r: Entry) => r,
  } as unknown as ReturnType<typeof journal>;
  const run = () => {
    const observations = scanCrops(j, main, crops, covered);
    const turns = bindTurns(j, main, requests, (k) => files[k], live, window);
    const metrics = main.map(({ q, payload, header, r }) => ({
      role: "main",
      id: q.call.id,
      step: q.step,
      goSession: q.session,
      phase: q.epoch,
      pid: q.pid,
      index: q.index,
      header: [header],
      resident: payload.resident_input_ids,
      finish: r.parsed.finish,
      piStop: r.parsed.text ? "stop" : "toolUse",
      emptyText: !r.parsed.text,
      tools: r.parsed.text ? [] : ["memory_search"],
    }));
    const pressure = {
      peak: { headroom: 1 },
      blocked: [],
      requests: main.map(({ q }) => ({
        role: "main",
        id: q.call.id,
        sequence: q.sequence,
        step: q.step,
        transport: "RESULT",
      })),
    };
    const base = {
      live,
      window,
      pressure,
      projection: {
        crops,
        cycles: cycles(),
        actualBoundaries: [],
        hardLimits: [],
      },
      starts,
      metrics,
      input,
      checkpoints,
    };
    return {
      ...base,
      scenario: "cold",
      windowPolicy,
      coldContinuation: continuation(base, observations, turns),
    };
  };
  return { report: run(), run, events, input, main, states, covered, files };
}

test("P13 replay binds live and simulated inventory hashes independently", () => {
  const live = coldFixture(false, true).report;
  const simulated = coldFixture().report;
  checkColdExit(live);
  checkColdExit(simulated);
  assert.throws(() => checkColdExit({ ...live, live: false }));
  assert.throws(() => checkColdExit({ ...simulated, live: true }));
  assert.throws(() => checkColdExit({ ...simulated, live: undefined }));
  assert.throws(() => checkColdExit({ ...simulated, window: 200000 }));
  for (const window of [100000, 200000]) {
    const old = coldFixture(false, false, window).report;
    assert(old.coldContinuation.witness);
    assert.deepEqual(old.coldContinuation.turns, live.coldContinuation.turns);
    assert.notDeepEqual(
      old.coldContinuation.turns,
      simulated.coldContinuation.turns,
    );
    assert.throws(() => checkColdExit(old));
    assert.throws(() => checkColdExit({ ...old, window: fixedWindow }));
  }
});

test("one cold exit, two exits and a retained source on the first crop", () => {
  const one = coldFixture().report;
  checkColdExit(one);
  assert.deepEqual(one.coldContinuation.uppers, [12]);
  assert.equal(one.coldContinuation.witness?.work.step, 7);
  const pair = coldFixture(true);
  checkColdExit(pair.report);
  assert.deepEqual(pair.report.coldContinuation.events, [44, 94]);
  assert.deepEqual(pair.report.coldContinuation.uppers, [12, 34]);
  assert.equal(pair.report.coldContinuation.repeats, 1);
  const first = pair.states[0].input_projection_ref;
  first.window_input_ids = ["i2"];
  pair.covered[1].completed = 38;
  first.coverage_ref.cycle_proof_refs.push({ sha256: pair.covered[1].proof });
  const kept = pair.run();
  assert.equal(kept.coldContinuation.observations[1].status, "RETAINED");
  checkColdExit(kept);
  assert.deepEqual(kept.coldContinuation.exits, ["i0", "i2"]);
  const { turns, observations } = kept.coldContinuation;
  const gap = { ...observations[1], status: "NO_PRIOR", from: null };
  const later = continuation(kept, [gap, ...observations.slice(2)], turns);
  checkColdExit({ ...kept, coldContinuation: later });
  assert.equal(later.witness?.id, "i2");
});

test("same crop counts once, earliest exit wins in fixed source order", () => {
  const f = coldFixture();
  const x = f.covered[1];
  x.completed = 38;
  f.states[0].input_projection_ref.coverage_ref.cycle_proof_refs.push({
    sha256: x.proof,
  });
  for (const c of f.main.filter((c) => c.q.step > 4)) {
    c.payload.resident_input_ids = c.payload.resident_input_ids.filter(
      (id: string) => id !== x.id,
    );
    c.header.inputPositions = c.header.inputPositions.filter(
      (p: Entry) => p.id !== x.id,
    );
    c.body.messages[0] = { role: "user", content: "other" };
    c.q.body = JSON.stringify(c.body);
  }
  f.covered.reverse();
  const v = f.run();
  checkColdExit(v);
  assert.equal(v.coldContinuation.witness?.id, "i0");
  assert.deepEqual(v.coldContinuation.events, [44]);
  assert.deepEqual(v.coldContinuation.exits, ["i0", "i2"]);
});

test("no exit from missing neighbors, reused receipts, residual copies, late exit or raw return", () => {
  for (const change of [
    (f: ReturnType<typeof coldFixture>) => {
      f.main.splice(0, 3);
    },
    (f: ReturnType<typeof coldFixture>) => {
      f.main.splice(3);
    },
    (f: ReturnType<typeof coldFixture>) => {
      f.states.unshift({ ...f.states[0], frame: 40 });
    },
    (f: ReturnType<typeof coldFixture>) => {
      f.states[0].input_projection_ref.window_input_ids = ["i0"];
    },
    (f: ReturnType<typeof coldFixture>) => {
      f.main[3].body.messages.push({
        role: "user",
        content: f.covered[0].original,
      });
    },
    (f: ReturnType<typeof coldFixture>) => {
      f.main.at(-1)!.payload.resident_input_ids = ["i0"];
    },
    (f: ReturnType<typeof coldFixture>) => {
      f.main.at(-1)!.header.inputPositions.push({ id: "i0", index: 0 });
    },
    (f: ReturnType<typeof coldFixture>) => {
      f.main[3].q.index = { status: "building" };
    },
  ]) {
    const f = coldFixture();
    change(f);
    const v = f.run();
    assert.equal(v.coldContinuation.witness, null);
    assert.throws(() => checkColdExit(v), /W_COLD_EXIT/);
  }
});

test("only fresh, completed work counts, including a sole post-restart answer after successful tool use", () => {
  const f = coldFixture();
  for (const step of [7, 8, 10]) f.files["reply-" + step].answer = " ";
  const v = f.run();
  checkColdExit(v);
  assert.equal(v.coldContinuation.witness?.work.step, 12);
  const tool = f.events.find((e) => e.payload.role === "toolResult")!.payload;
  tool.isError = true;
  assert.throws(() => checkColdExit(f.run()));
  tool.isError = false;
  f.files["reply-12"].ids = ["m0"];
  assert.throws(() => checkColdExit(f.run()));
  f.files["reply-12"].ids = ["m12t", "m12"];
  f.files["reply-12"].answer = f.files["reply-0"].answer;
  assert.throws(() => checkColdExit(f.run()));
  f.files["reply-12"].answer = "answer12";
  f.files["input-12"].sha = f.files["input-0"].sha;
  assert.throws(() => checkColdExit(f.run()));
});

test("cold witness rejects missing and inconsistent links independent of legacy upper counts", () => {
  type Mutation = (v: Entry, e: Entry) => void;
  const changes: Mutation[] = [
    (v, e) => {
      e.witness = null;
    },
    (v, e) => {
      e.uppers.push(12);
    },
    (v, e) => {
      e.observations.push(e.observations[0]);
    },
    (v, e) => {
      e.observations[0].upper = 77;
    },
    (v, e) => {
      e.observations[0].from = "m0";
    },
    (v, e) => {
      e.observations[0].to = "m12";
    },
    (v, e) => {
      e.witness.work.final = "m0";
    },
    (v, e) => {
      e.turns[4].accepted = 53;
    },
    (v, e) => {
      e.turns[4].handled = null;
    },
    (v) => {
      v.projection.cycles = [];
    },
    (v) => {
      v.projection.crops[0].after.estimated_tokens = 10;
    },
    (v) => {
      v.metrics[4].emptyText = true;
    },
    (v) => {
      v.metrics[4].finish = "length";
    },
    (v) => {
      v.metrics.splice(5, 1);
    },
    (v) => {
      v.starts[1].domain = "new";
    },
    (v) => {
      v.starts[1].sequence = 53;
    },
    (v) => {
      v.windowPolicy = "issue8-fixed-200000-v1";
    },
    (v) => {
      v.windowPolicy = "issue8-fixed-200000-v2";
    },
    (v) => {
      v.projection.hardLimits = [
        { session: "s", frame: 37, inputs: [{ input_id: "i0" }] },
      ];
    },
  ];
  for (const mutate of changes) {
    const v = coldFixture().report;
    mutate(v, v.coldContinuation);
    assert.throws(() => checkColdExit(v), String(mutate));
  }
});
