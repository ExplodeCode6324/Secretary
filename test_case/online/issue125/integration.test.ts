import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  budgetConfig,
  requestBudget,
} from "../../../src/pi_secretary/src/budget.ts";
import { digest, read, seal, manifest } from "../issue145/common.ts";
import { freeze, verify, identityOf, checkDispatch } from "./control.ts";
import { pressure, summarizePressure } from "./pressure.ts";
import { accountBlocked, serviceMetadata } from "./wire.ts";
import { report } from "./report.ts";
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
  assert.equal(branch, "codex/benchmark8-p8-operations");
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

for (const window of [128000, 128001, 1000000])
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
  const token = freeze(dir, "cold", false);
  const value = verify(dir, token);
  const old = {
    ...value.snapshot,
    profile,
    env: { ...config, SECRETARY_MODE: "fixture" },
  };
  delete old.window;
  delete old.configuration;
  for (const [name, snapshot] of Object.entries({
    legacy: { ...old, profile: undefined },
    prior: old,
    unknown: { ...old, profile: "future" },
    drift: { ...value.snapshot, window: 64000 },
    priorPair: {
      ...value.snapshot,
      profile: priorIntegration,
      window: 100000,
      configuration: digest(readMatrix(100000)),
      env: { ...readMatrix(100000).env, SECRETARY_MODE: "fixture" },
    },
    crossPair: { ...value.snapshot, profile: priorIntegration },
    current: value.snapshot,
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
    if (["drift", "unknown", "crossPair"].includes(name))
      assert.throws(() => report(at, digest(closed)));
    else {
      const result = report(at, digest(closed));
      assert.equal(result.status, "INCOMPLETE");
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
    configuration: digest(matrix(firstWindow)),
    window: firstWindow,
    variant: "original",
    servedVersion: "UNKNOWN",
    materials: digest("materials"),
    opportunities: opportunityHash(deadline),
    decision: digest("decision"),
    evidence: { secretary: digest("source"), prokbot: digest("control") },
    candidates: [firstWindow],
    expansion: null,
    excluded: [],
    coreCapacity: { label: "positive", closed: digest("closed") },
  };
  assert.equal(checkSelection(record, core), 128000);
  const excluded = [
    {
      window: firstWindow,
      reason: "FORMAL_CAP_UNKNOWN",
      evidence: digest("rejection"),
    },
  ];
  checkSelection({ ...record, variant: "native-budget-v1", excluded }, core);
  for (const change of [
    { purpose: "F" },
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
  assert.throws(
    () => checkDispatch({ deadline: "2000-01-01T00:00:00.000Z" }),
    /W_EXPIRED/,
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
  checkSelection(larger, core);
  const revised = {
    ...larger,
    variant: "native-budget-v1",
    excluded: [prior, { ...excluded[0], window }],
  };
  checkSelection(revised, core);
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
    window: firstWindow,
    scenario: "cold",
    configuration: record.configuration,
    profile: integration,
    candidates: [firstWindow],
    expansion: null,
    workPolicy,
    workload,
    campaign,
    opportunityPolicy,
    branch,
  };
  checkApproval(snapshot, approval);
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
    { branch: "codex/benchmark8-p4-window" },
    { branch: "codex/benchmark8-p5-summary" },
    { profile: priorIntegration },
    { campaign: "old" },
    { workPolicy: "low-v1" },
  ])
    assert.throws(() => checkApproval({ ...snapshot, ...change }, approval));
  const result = {
    ...snapshot,
    status: "FIXTURE_ONLY",
    live: false,
    projection: { actualBoundaries: [12, 34] },
    starts: [{}, {}],
    gap: [],
    pressure: { peak: { headroom: 1 }, blocked: [] },
  };
  checkCapacity(record, result);
  for (const change of [
    { live: true },
    { window: 64000 },
    { head: benchmark },
    { scenario: "task" },
    { status: "INCOMPLETE" },
    { gap: [{}] },
    { starts: [{}] },
    { projection: { actualBoundaries: [12] } },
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

test("one evidenced expansion is shared by new labels, variants and restart", (t) => {
  const root = fs.mkdtempSync(
    path.join(fs.realpathSync(os.tmpdir()), "i125-expansion-"),
  );
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const fresh = (label: string) => {
    const dir = path.join(root, label);
    fs.mkdirSync(dir, { mode: 0o700 });
    return dir;
  };
  const expansion = {
    reason: "HEALTHY_CAPACITY_OVERFLOW",
    arm: "prokbot",
    x: 129000,
    limit: 140000,
    evidence: digest("test-only"),
  } as const;
  const first = fresh("first");
  assert.throws(
    () => freeze(first, "cold", false, undefined, false, 129000),
    /W_CANDIDATE_ORDER/,
  );
  const token = freeze(first, "cold", false, undefined, false, 129000, {
    expansion,
  });
  verify(first, token);
  assert.throws(
    () =>
      freeze(fresh("second"), "cold", false, undefined, false, 129001, {
        expansion: { ...expansion, x: 129001 },
      }),
    /W_EXPANSION_ALREADY_PINNED/,
  );
  fs.writeFileSync(
    path.join(root, ".p4-expansion.json"),
    JSON.stringify({ ...expansion, x: 129001 }),
  );
  assert.throws(() => verify(first, token), /W_EXPANSION_ALREADY_PINNED/);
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
