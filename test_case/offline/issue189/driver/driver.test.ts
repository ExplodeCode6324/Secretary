import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { testPostgres } from "../../helpers/postgres.ts";
import { requestBudget } from "../../../../src/pi_secretary/src/budget.ts";
import { sourceIdentity } from "../../../../src/pi_secretary/src/memory-sources.ts";
import { App } from "../../../../src/pi_secretary/src/app.ts";
import { canonicalHeader } from "../../../../src/pi_secretary/src/context-projection.ts";
import { hash } from "../../../online/issue145/common.ts";
import { audit, capture, parse } from "../../../online/issue125/wire.ts";
import { journal, projections } from "../../../online/issue125/report.ts";
import { fixture } from "../../../online/issue125/fixture.ts";
import { layout } from "../../../online/issue125/layout.ts";
import {
  generation,
  observation,
} from "../../../online/issue125/generation.ts";
import {
  admit,
  config,
  model,
  roles,
  plan,
} from "../../../online/issue125/plan.ts";
import { traceOriginal, rawTransition } from "../../../online/issue125/cold.ts";

function environment(t: import("node:test").TestContext) {
  const old = { ...process.env };
  Object.assign(process.env, config);
  t.after(() => {
    process.env = old;
  });
}
test("189 admission excludes old runs, quick timing and wider workloads", () => {
  for (const name of ["research", "strict", "T4", "world", "f01b", ""]) {
    assert.throws(() => admit(name, true), /OUTSIDE_ISSUE189/);
    assert.throws(() => admit(name, false), /OUTSIDE_ISSUE189/);
  }
  for (const name of ["cut", "checkpoint"]) {
    admit(name, false);
    assert.throws(() => admit(name, true));
  }
  for (const name of ["probe", "task", "cold"]) {
    admit(name, true);
    assert.throws(() => admit(name, true, true));
    assert.throws(() => admit(name, false, true));
  }
  assert.throws(() => admit("probe", false));
  assert.equal(
    plan("cold")
      .filter(([op]) => op === "inventory")
      .reduce((n, [, s]) => n + String(s).split("\n").length - 1, 0),
    880,
  );
});

test("189 independently checks each selected tier, fields, physical window and tool chain", (t) => {
  environment(t);
  for (const role of Object.keys(roles) as (keyof typeof roles)[]) {
    for (const tier of ["initial", "retry"] as const) {
      const n = roles[role][tier];
      if (!n) continue;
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
        stream: true,
        stream_options: { include_usage: true },
        max_tokens: n,
        messages: [{ role: "user", content: "hello" }],
        tools: tools.map((t) => ({ type: "function", function: t })),
        ...(role === "alignment"
          ? { thinking: { type: "disabled" } }
          : { thinking: { type: "enabled" }, reasoning_effort: "low" }),
      };
      generation(role, body, budget);
      for (const change of [
        { max_tokens: n + 1 },
        { max_output_tokens: n },
        { reasoning_effort: "high" },
        { thinking_budget: 1 },
        { thinking: { ...body.thinking, budget_tokens: 1 } },
        { messages: [{ role: "tool", tool_call_id: "missing" }] },
        {
          messages: [
            {
              role: "assistant",
              reasoning_content: "",
              tool_calls: [{ id: "missing" }],
            },
          ],
        },
      ])
        assert.throws(() => generation(role, { ...body, ...change }, budget));
      assert.throws(
        () => generation(role, body, { ...budget, estimated_tokens: 100000 }),
        /WIRE_INPUT_OVERFLOW/,
      );
      assert.throws(() => generation(role, body, { ...budget, role: "other" }));
    }
  }
});

test("SSE preserves reasoning exhaustion, zero, missing and contradictory counters", () => {
  const wire = (usages: unknown[], reasoning_content = "") =>
    usages
      .map(
        (usage, i) =>
          "data: " +
          JSON.stringify({
            id: "one",
            model: model.id,
            choices: i
              ? []
              : [
                  {
                    index: 0,
                    delta: { role: "assistant", reasoning_content },
                    finish_reason: "length",
                  },
                ],
            usage,
          }) +
          "\n\n",
      )
      .join("") + "data: [DONE]\n\n";
  const usage = {
    prompt_tokens: 8,
    completion_tokens: 4096,
    completion_tokens_details: { reasoning_tokens: 4096 },
  };
  const raw = wire([usage], "思考");
  assert.equal(parse(raw).finish, "length");
  assert.equal(parse(raw).text, "");
  assert.deepEqual(observation(raw), {
    counts: { prompt: 8, output: 4096, reasoning: 4096, cached: null },
    reasoningBytes: 6,
  });
  const zero = { ...usage, completion_tokens_details: { reasoning_tokens: 0 } };
  assert.equal(observation(wire([zero]), true).counts.reasoning, 0);
  for (const cases of [
    [{}],
    [usage, zero],
    [{ ...usage, opencode: { tokens: { reasoning: 0 } } }],
  ])
    assert.equal(observation(wire(cases)).counts.reasoning, null);
  assert.throws(
    () => observation(wire([usage, zero]), true),
    /UNEXPECTED_REASONING_USAGE/,
  );
  assert.throws(
    () => observation(wire([zero], "unwanted"), true),
    /UNEXPECTED_REASONING_CONTENT/,
  );
});

type Row = Record<string, any>;
function example(search: boolean) {
  const atom = "柘枝 Q8M-317 瓦青",
    original = "😀前文" + atom + "，流水号 HX6729。";
  const event = {
    event_id: "origin",
    frame: 3,
    payload: { sha256: "payload" },
  };
  const row = {
    kind: "input",
    provenance: "MASTER",
    original_event_ids: ["origin"],
    event_id: "origin",
    ref: {
      id: "origin",
      version: 1,
      revision: 1,
      domain: "domain",
      genesis: "genesis",
      source: "log",
      payload_hash: "payload",
      journal_sequence: 3,
    },
    offset: 3,
    body_hash: hash(original),
    total_length: [...original].length,
  };
  const result = search
    ? {
        logs: {
          status: "partial",
          indexed_journal_sequence: 9,
          hits: [
            {
              ...row,
              snippet: atom,
              match_field: "body",
              read_offset: 3,
              derived: false,
            },
          ],
        },
      }
    : { ...row, status: "sliced", body: atom, source: "log" };
  const name = search ? "memory_search" : "memory_read";
  const content = JSON.stringify(result);
  const tool = {
    role: "toolResult",
    toolName: name,
    toolCallId: "t1",
    content,
  };
  const call = (
    id: string,
    sequence: number,
    step: number,
    messages: Row[],
  ) => {
    const body = { messages };
    return {
      q: {
        step,
        sequence,
        role: "main",
        pid: step < 12 ? 1 : 2,
        session: "s",
        epoch: step < 12 ? 1 : 2,
        call: { id },
        body: JSON.stringify(body),
      },
      body,
      header: {
        inputPositions: id === "from" ? [{ id: "input", index: 0 }] : [],
      },
      payload: {
        resident_input_ids: id === "from" ? ["input"] : ([] as string[]),
      },
      r: {
        done: {
          content: id === "ask" ? [{ type: "toolCall", id: "t1", name }] : [],
        },
      },
    };
  };
  const calls = [
    call("from", 4, 2, [{ role: "user", content: original }]),
    call("to", 6, 5, [{ role: "user", content: "short" }]),
    call("ask", 11, 12, [{ role: "user", content: "where?" }]),
    call("next", 13, 12, [
      { role: "assistant", tool_calls: [{ id: "t1", function: { name } }] },
      { role: "tool", tool_call_id: "t1", content },
    ]),
  ];
  const restart = {
    domain: "domain",
    genesis: "genesis",
    pid: 2,
    epoch: 2,
    session: "s",
    sequence: 10,
    index: { status: "ready", indexed_journal_sequence: 10 },
  };
  const exit = {
    id: "input",
    frame: 5,
    to: "to",
    from: "from",
    pressure: "normal",
    considered: 4,
    index: { indexed_journal_sequence: 4 },
    fragmentCount: 0,
    ...rawTransition(calls[0], calls[1], "input", original),
  };
  return {
    calls,
    exit,
    restart,
    tools: [{ e: { event_id: "tool", frame: 12 }, m: tool }],
    step: 12,
    event,
    original,
    atom,
    answer: atom,
  };
}
for (const search of [true, false])
  test(
    (search ? "memory_search" : "memory_read") +
      " requires actual raw exit, a clean restart, exact Unicode slice and matching next result",
    () => {
      const ok = example(search);
      assert.equal(traceOriginal(ok).strictCandidate, true);
      assert.equal(traceOriginal({ ...ok, answer: "" }).retrieved, true);
      assert.equal(traceOriginal({ ...ok, answer: "" }).strictCandidate, false);
      for (const mutate of [
        (x: Row) => (x.exit.rawExit = false),
        (x: Row) => (x.exit.pressure = null),
        (x: Row) => (x.exit.index.indexed_journal_sequence = 3),
        (x: Row) => (x.restart.domain = "another"),
        (x: Row) => (x.exit.fragmentCount = 1),
        (x: Row) => (x.restart.epoch = 1),
        (x: Row) => (x.restart.index.indexed_journal_sequence = 6),
        (x: Row) => x.calls[1].payload.resident_input_ids.push("input"),
        (x: Row) =>
          x.calls[1].body.messages.push({ role: "user", content: x.original }),
        (x: Row) =>
          x.calls[2].body.messages.push({
            role: "system",
            content: "<derived-world-profile>Q8M-317",
          }),
        (x: Row) =>
          x.calls[2].body.messages.push({
            role: "user",
            content: "Working memory: 柘枝",
          }),
        (x: Row) =>
          x.calls[3].body.messages.splice(1, 0, {
            role: "tool",
            content: x.atom,
          }),
        (x: Row) => x.calls[3].body.messages.pop(),
        (x: Row) => (x.calls[3].body.messages[1].content = x.atom),
        (x: Row) => (x.calls[3].body.messages[1].tool_call_id = "wrong"),
        (x: Row) =>
          (x.calls[3].body.messages[0].tool_calls[0].function.name = "wrong"),
        (x: Row) => (x.calls[2].r.done.content = []),
        (x: Row) => (x.tools[0].m.isError = true),
        (x: Row) => (x.event.event_id = "same-text-other-event"),
      ]) {
        const x = example(search);
        mutate(x);
        assert.equal(traceOriginal(x).strictCandidate, false, String(mutate));
      }
      for (const bad of [
        { offset: 4 },
        { body_hash: "wrong" },
        { derived: true },
        { provenance: "MODEL" },
        { total_length: 3 },
      ]) {
        const x = example(search);
        const value = JSON.parse(x.tools[0].m.content);
        Object.assign(search ? value.logs.hits[0] : value, bad);
        x.calls[3].body.messages[1].content = x.tools[0].m.content =
          JSON.stringify(value);
        assert.equal(traceOriginal(x).strictCandidate, false);
      }
      const [prior, next] = ok.calls;
      const ambiguous = structuredClone(prior);
      ambiguous.header.inputPositions[0].id = "another";
      assert(!rawTransition(ambiguous, next, "input", ok.original).rawExit);
      assert(!rawTransition(prior, next, "different", ok.original).rawExit);
      assert(!rawTransition(next, next, "input", ok.original).rawExit);
      next.body.messages.push({ role: "user", content: ok.original });
      assert(!rawTransition(prior, next, "input", ok.original).rawExit);
    },
  );

testPostgres(
  "real Core search and read tools reach Pi with exact originals, retained inputs do not count as cold",
  async (dsn, t) => {
    environment(t);
    const dir = fs.mkdtempSync(
      path.join(fs.realpathSync(os.tmpdir()), "driver189-"),
    );
    fs.mkdirSync(dir + "/calls", { mode: 0o700 });
    let app: App,
      step = 0;
    const token = hash("fixture");
    const driver = capture({
      dir,
      freeze: token,
      scenario: "cold",
      step: () => step,
      app: () => app,
      during: async () => {},
      simulate: fixture,
    });
    app = await App.open(
      dir + "/core",
      { main: driver.main, task: driver.task },
      dsn,
    );
    try {
      const s = app.store;
      const same = canonicalHeader(
        s.get("Consciousness", app.host.session.consciousness_id),
        s,
      );
      const originals = [
        "😀档案号 H-73003 背签小字「柘枝 Q8M-317 瓦青」，流水号 HX6729。",
        "😀档案号 H-73448 旧签编号 NZ8P-519，角标刻字「朱砂印」。",
      ];
      for (const value of [
        same,
        ...originals,
        String(plan("cold").at(-1)![1]),
      ]) {
        app.host.accept(value);
        await app.host.drain();
        driver.healthy();
        assert.equal(app.host.session.state, "IDLE");
        await app.world!.memorySearch.catchUp();
        step++;
      }
      const calls = audit(dir + "/calls", token).map(({ q, r }) => {
        const body = JSON.parse(q.body);
        const payload = s.read<any>(s.eventById(q.event)!.payload);
        const ctx = s.get<any>("Context", q.call.context_id);
        const header = layout(
          ctx,
          s.get("Context", ctx.source_context_id),
          s.get("MainPromptSnapshot", ctx.loop_id),
          (ref) => s.read<any>(ref as any),
          body.messages,
          payload.evidence.blocks,
        );
        return { q, r, body, payload, header };
      });
      assert.equal(calls.length, 6);
      assert.equal(
        calls[0].body.messages.filter((m: Row) => m.content === same).length,
        2,
      );
      assert.equal(
        new Set(calls.slice(-3).map((c) => c.header.frozen)).size,
        1,
      );
      const frame = (id: string) =>
        s.projectionFrames.find((f) =>
          f.log_records.some((e) => e.event_id === id),
        )!.sequence;
      const tools = s.events("main.message").map((e) => ({
        e: { ...e, frame: frame(e.event_id) },
        m: s.read<any>(e.payload),
      }));
      for (const [i, original] of originals.entries()) {
        const e = s.events("input.accepted")[i + 1];
        const evidence = traceOriginal({
          event: { ...e, frame: frame(e.event_id) },
          calls,
          tools,
          step: 3,
          atom: i ? "NZ8P-519" : "HX6729",
          original,
          answer: calls.at(-1)!.r.parsed.text,
          restart: sourceIdentity(s),
        });
        assert.equal(evidence.reads.length, 1);
        assert.equal(
          evidence.reads[0].tool,
          i ? "memory_read" : "memory_search",
        );
        assert(evidence.reads[0].visible && evidence.answerPresent);
        assert(!evidence.strictCandidate);
      }
    } finally {
      await driver.close();
      await app.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  },
);

testPostgres(
  "two inventory volumes cause ordinary pressure, a committed proof and a raw exit in the next Main request",
  async (dsn, t) => {
    environment(t);
    const dir = fs.mkdtempSync(
      path.join(fs.realpathSync(os.tmpdir()), "pressure189-"),
    );
    fs.mkdirSync(dir + "/calls", { mode: 0o700 });
    let app: App,
      step = 0;
    const token = hash("fixture-pressure");
    const driver = capture({
      dir,
      freeze: token,
      scenario: "cold",
      step: () => step,
      app: () => app,
      during: async () => {},
      simulate: fixture,
    });
    app = await App.open(
      dir + "/core",
      { main: driver.main, task: driver.task },
      dsn,
    );
    try {
      const script = plan("cold");
      for (step of [0, 2, 3, 5]) {
        app.host.accept(String(script[step][1]));
        await app.host.drain();
        app.host.maintainIfNeeded();
        await app.host.settingsIdle();
        driver.healthy();
        assert.equal(app.host.session.state, "IDLE");
      }
      const j = journal(dir);
      const calls = audit(dir + "/calls", token)
        .filter(({ q }) => q.role === "main")
        .map(({ q, r }) => {
          const body = JSON.parse(q.body);
          const payload = j.get(
            j.events.find((e) => e.event_id === q.event)!.payload,
          );
          const ctx = j
            .latest("Context")
            .find((c) => c.id === q.call.context_id)!;
          const header = layout(
            ctx,
            j.latest("Context").find((c) => c.id === ctx.source_context_id)!,
            j.latest("MainPromptSnapshot").find((c) => c.id === ctx.loop_id)!,
            j.get,
            body.messages,
            payload.evidence.blocks,
          );
          return { q, r, body, payload, header };
        });
      assert.equal(calls.length, 4);
      const proof = projections(j, calls, true);
      assert(proof.cycles.length > 0);
      const exit = proof.exits.find(
        (x) => x.sha === hash(String(script[2][1])),
      );
      assert(exit?.pressure && exit.rawExit && exit.fragmentCount === 0);
      // The first 220 rows already cross 60% after Main's larger reserve.
      assert.equal(exit.from, calls[1].q.call.id);
      assert.equal(exit.to, calls[2].q.call.id);
      assert.equal(exit.fromStep, 2);
      assert.equal(exit.toStep, 3);
      assert(
        calls
          .slice(2)
          .every((c) => !c.payload.resident_input_ids.includes(exit.id)),
      );
      assert(
        exit.fromResident.includes(exit.id) &&
          !exit.toResident.includes(exit.id),
      );
      assert(!exit.window.includes(exit.id));
      assert(exit.index.indexed_journal_sequence >= exit.considered);
    } finally {
      await driver.close();
      await app.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  },
);
