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
import { freeze, verify } from "./control.ts";
import { serviceMetadata } from "./wire.ts";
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
  windows,
} from "./plan.ts";

test("integration admission and fixed neutral control preserve original sources and independent answers", () => {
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
  for (const bad of ["100000", 0, 65536, undefined, null, 32768.1])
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

for (const window of windows)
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
      assert.equal(
        c.safety,
        window === 100000 ? 5000 : window === 64000 ? 3200 : 2048,
      );
      let cases = 0;
      for (const role of Object.keys(c.roles) as (keyof typeof c.roles)[]) {
        const expected = c.roles[role],
          policy = budgetConfig(role);
        assert.equal(policy.inputLimit, window);
        assert.equal(policy.outputLimit, expected.limit);
        assert.equal(policy.reasoning, role === "alignment" ? "off" : "low");
        if (role === "summary")
          assert.equal(
            policy.retryOutputTokens,
            window === 32768 ? 15360 : 16384,
          );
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
            ...(role === "alignment"
              ? { thinking: { type: "disabled" } }
              : { thinking: { type: "enabled" }, reasoning_effort: "low" }),
          };
          generation(role, body, budget, window);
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
    if (["drift", "unknown"].includes(name))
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

test("W binds the private pair, stock exclusions, same candidate and workload capacity", async () => {
  const { checkSelection, checkApproval, checkCapacity, campaign } =
    await import("./selection.ts");
  const core = "1".repeat(40),
    benchmark = "2".repeat(40);
  const record = {
    version: campaign,
    purpose: "W",
    track: "private",
    run: "pair-fixture",
    core,
    benchmark,
    configuration: digest(matrix(100000)),
    window: 100000,
    variant: "original",
    servedVersion: "UNKNOWN",
    materials: digest("materials"),
    opportunities: digest("opportunities"),
    decision: digest("decision"),
    evidence: { secretary: digest("source"), prokbot: digest("control") },
    excluded: [],
    coreCapacity: { label: "positive", closed: digest("closed") },
  };
  assert.equal(checkSelection(record, core), 100000);
  const excluded = windows.map((window) => ({
    window,
    reason: "unverified",
    evidence: digest(window),
  }));
  checkSelection({ ...record, variant: "native-budget-v1", excluded }, core);
  for (const change of [
    { purpose: "F" },
    { version: profile },
    { track: "public" },
    { core: benchmark },
    { benchmark: "dirty" },
    { run: "../run" },
    { window: 64000 },
    { variant: "native-budget-v1" },
    { variant: "native-budget-v1", excluded: excluded.toReversed() },
    { evidence: { ...record.evidence, pi: digest("other") } },
    { evidence: { secretary: digest("one") } },
    { evidence: { ...record.evidence, secretary: record.evidence.prokbot } },
    { coreCapacity: null },
    { opportunities: "" },
    { inputs: digest("other") },
  ])
    assert.throws(() => checkSelection({ ...record, ...change }, core));
  const selectionHash = digest(record);
  const approval = {
    selection: record,
    benchmark,
    selectionHash,
    probe: { selection: selectionHash, benchmark },
  };
  const snapshot = {
    head: core,
    window: 100000,
    scenario: "cold",
    configuration: record.configuration,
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
  const result = {
    ...snapshot,
    status: "FIXTURE_ONLY",
    profile: integration,
    live: false,
    projection: { actualBoundaries: [12, 34] },
    starts: [{}, {}],
    gap: [],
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
  ])
    assert.throws(
      () => checkCapacity(record, { ...result, ...change }),
      /W_CORE_CAPACITY/,
    );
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
