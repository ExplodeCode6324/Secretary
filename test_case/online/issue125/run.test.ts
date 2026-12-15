import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { randomUUID } from "node:crypto";
import { digest, hash, seal } from "../issue145/common.ts";
import {
  parse,
  audit,
  strictTool,
  localNotice,
  DispatchBarrier,
  verifyThinking,
} from "./wire.ts";
import { normalizeContext } from "@earendil-works/pi-ai/utils/transcript";
import { roleModel } from "../../../src/pi_secretary/src/model.ts";
import {
  requestBudget,
  assertFinalPayload,
  streamHooks,
  streamBudgets,
} from "../../../src/pi_secretary/src/budget.ts";
import { resumable } from "./recovery.ts";
import { guard } from "../issue127/control.ts";
import { rulesOf, questions } from "../issue127/oracle.ts";
import { proposal } from "../../offline/issue127/d/samples.ts";
import {
  model,
  endpoint,
  scenarios,
  plan,
  oracle,
  config,
  execution,
} from "./plan.ts";
import { consume, freeze } from "./control.ts";

function privateFolder(t: import("node:test").TestContext) {
  const dir = fs.mkdtempSync(
    path.join(fs.realpathSync(os.tmpdir()), "i125-fixture-"),
  );
  t.after(() => fs.rmSync(dir, { recursive: true }));
  return dir;
}
function envelope() {
  const frame = (
    id: string,
    delta: object,
    finish_reason: string | null = null,
  ) => ({ id, model: model.id, choices: [{ index: 0, delta, finish_reason }] });
  return [
    frame("outer", { role: "assistant", content: "" }),
    frame(
      "inner",
      { content: "OK", role: null, reasoning_content: null },
      "stop",
    ),
    {
      id: "outer",
      model: model.id,
      choices: [],
      usage: {
        prompt_tokens: 3,
        completion_tokens: 1,
        opencode: { billing_source: "go" },
      },
    },
  ];
}
const wire = (data: any[]) =>
  data.map((f) => "data: " + JSON.stringify(f) + "\n\n").join("") +
  "data: [DONE]\n\n";
test("Go stream identity permits an empty envelope with stable inner id only", () => {
  assert.deepEqual(parse(wire(envelope())).ids, ["outer", "inner"]);
  assert.throws(
    () => parse(wire(envelope()).replace("[DONE]", "")),
    /INCOMPLETE_SSE/,
  );
  assert.throws(
    () => parse(wire(envelope()).replace(model.id, "another")),
    /SERVICE_IDENTITY/,
  );
  assert.throws(
    () => parse(wire(envelope()).replace('"content":""', '"content":"hidden"')),
    /UNSTABLE_RESPONSE/,
  );
  assert.throws(
    () => parse(wire(envelope()).replace('"go"', '"unexpected"')),
    /UNEXPECTED_BILLING_ROUTE/,
  );
});
test("pending reservations stop recovery, duplicates and altered bodies fail closed", (t) => {
  const dir = privateFolder(t),
    token = hash("freeze");
  const body = JSON.stringify({ model: model.id });
  const make = (key: string) => ({
    freeze: token,
    endpoint,
    body,
    bodyHash: hash(body),
    call: { id: randomUUID(), logical_key: key },
  });
  const write = (q: ReturnType<typeof make>) => {
    seal(dir + "/" + q.call.id + ".request", q);
    const raw = wire(envelope());
    return () =>
      seal(dir + "/" + q.call.id + ".result", {
        http: 200,
        requestHash: digest(q),
        wire: raw,
        sha: hash(raw),
        parsed: parse(raw),
      });
  };
  const result = write(make("slot"));
  assert.throws(() => audit(dir, token), /UNKNOWN_DEBIT_NO_RESUME/);
  result();
  assert.equal(audit(dir, token).length, 1);
  assert.throws(() => audit(dir, hash("different")));
  const slot = path.join(
    dir,
    fs.readdirSync(dir).find((f) => f.endsWith(".request"))!,
  );
  const bytes = fs.readFileSync(slot);
  fs.writeFileSync(
    slot,
    JSON.stringify({ ...JSON.parse(bytes.toString()), body: "{}" }),
  );
  assert.throws(() => audit(dir, token));
  fs.writeFileSync(slot, bytes);
  write(make("slot"))();
  assert.throws(() => audit(dir, token), /DUPLICATE_SLOT/);
});
test("all trajectories and independent keys are stable, protected cold details exist only in one source", () => {
  for (const id of scenarios) {
    assert.deepEqual(plan(id), plan(id));
    assert(oracle(id));
  }
  for (const atom of (oracle("cold") as string[]).slice(0, 4)) {
    const occurrences = plan("cold").filter(([, value]) =>
      String(value).includes(atom),
    );
    assert.equal(occurrences.length, 1);
    assert.equal(occurrences[0][0], "inventory");
  }
  assert.equal(config.SECRETARY_ALIGNMENT_PERIOD_SECONDS, "120");
  assert.equal(config.SECRETARY_MEMORY_MIN_INTERVAL_SECONDS, "120");
  for (const [op, value] of plan("T4"))
    if (op === "pressure") assert(Buffer.byteLength(String(value)) > 15000);
});
test("one-shot simulated freeze, unknown token, accelerated or crash live modes rejected", (t) => {
  const dir = privateFolder(t);
  const token = freeze(dir, "cut", false, execution);
  assert.throws(() => consume(dir, hash("other")), /FREEZE_MISMATCH/);
  consume(dir, token);
  assert.throws(() => consume(dir, token), /RUN_ALREADY_RESERVED/);
  assert.throws(() => freeze(dir, "cut", true, execution));
  assert.throws(() => freeze(dir, "cold", true, execution, {}, true));
});

test("strict write is exact and local notification cannot target an external channel", () => {
  const a = { path: "strict.txt", content: "STRICT_APPROVED_OK" };
  strictTool("write", a);
  assert.throws(() => strictTool("write", { ...a, path: "other.txt" }));
  assert.throws(() => strictTool("write", { ...a, content: a.content + "\n" }));
  assert.throws(() => strictTool("bash", a));
  const message = { message: "Need UI approval" };
  localNotice("main", message, 0, 0);
  assert.throws(() => localNotice("task", message, 0, 0));
  assert.throws(() =>
    localNotice("main", { ...message, channel: "external" }, 0, 0),
  );
  assert.throws(() => localNotice("main", message, 1, 0));
  assert.throws(() => localNotice("main", message, 0, 1));
});

test("research can admit partial checks without relaxing final scoring or public search", () => {
  const partial = structuredClone(proposal);
  partial.acceptance_checks[0].coverage = "partial";
  assert.throws(
    () => guard()("main", "task_propose", partial),
    /INCOMPLETE_CHECKS/,
  );
  const admit = guard({ allowPartial: true });
  admit("main", "task_propose", partial);
  assert.throws(() => admit("main", "task_propose", partial), /ONE_AGENT_TASK/);
  assert.throws(() => rulesOf(partial), /INCOMPLETE_CHECKS/);
  const other = structuredClone(partial);
  other.acceptance_checks[0].checks = [
    { kind: "rfc_page_contains", text: "Retry-After", query: "Not authorized" },
  ];
  assert.throws(
    () => guard({ allowPartial: true })("main", "task_propose", other),
    /UNAPPROVED_SEARCH/,
  );
  assert.equal(plan("research")[0][1], questions[0]);
  assert.equal(
    plan("research-full")[0][1]?.toString().startsWith(questions[0]),
    true,
  );
  assert.deepEqual(plan("research-full").slice(1), plan("research").slice(1));
  assert.deepEqual(oracle("research-full"), oracle("research"));
  assert(!resumable("research-full"));
});

test("closing stops admission, waits for both response and timeout, never retries", async () => {
  const barrier = new DispatchBarrier();
  let resolveFirst!: (n: number) => void, rejectSecond!: (e: Error) => void;
  const received = barrier.track(
    () =>
      new Promise<number>((resolve) => {
        resolveFirst = resolve;
      }),
  );
  const timedOut = barrier.track(
    () =>
      new Promise<never>((_, reject) => {
        rejectSecond = reject;
      }),
  );
  let done = false,
    extra = 0;
  const close = barrier.close().then(() => {
    done = true;
  });
  await assert.rejects(
    barrier.track(() => ++extra),
    /DISPATCH_CLOSED/,
  );
  assert.throws(() => barrier.accepting(), /DISPATCH_CLOSED/);
  assert.equal(extra, 0);
  resolveFirst(4);
  assert.equal(await received, 4);
  assert(!done);
  rejectSecond(new Error("TIMEOUT"));
  await assert.rejects(timedOut, /TIMEOUT/);
  await close;
  assert(done);
});

test("F2 adapter disables thinking only on alignment and leaves F1 receipts readable", async () => {
  const low = { thinking: { type: "enabled" }, reasoning_effort: "low" };
  const off = { thinking: { type: "disabled" } };
  verifyThinking("alignment", low, false);
  assert.throws(() => verifyThinking("alignment", off, false));
  assert.throws(() => verifyThinking("alignment", low, true));
  assert.throws(() =>
    verifyThinking("alignment", { ...off, reasoning_effort: "none" }, true),
  );
  assert.throws(() =>
    verifyThinking("alignment", { ...off, tools: [{}] }, true),
  );
  assert.throws(() => verifyThinking("main", off, true));
  assert.throws(
    () =>
      parse(
        wire(envelope()).replace(
          '"reasoning_content":null',
          '"reasoning_content":"reason"',
        ),
        true,
      ),
    /UNEXPECTED_REASONING_CONTENT/,
  );
  assert.throws(
    () =>
      parse(
        wire(envelope()).replace(
          '"billing_source":"go"',
          '"billing_source":"go","tokens":{"reasoning":1}',
        ),
        true,
      ),
    /UNEXPECTED_REASONING_USAGE/,
  );
  for (const role of [
    "main",
    "task",
    "summary",
    "extraction",
    "alignment",
  ] as const) {
    const ctx = normalizeContext({
      messages: [{ role: "user", content: "OK", timestamp: 1 }],
    });
    streamBudgets.set(
      ctx,
      requestBudget(model, ctx.messages, { role, maxTokens: 4096 }),
    );
    // A managed request requires the final payload hook supplied by durableStream.
    streamHooks.set(ctx, { capture() {} });
    const adapter = roleModel(
      model,
      "fixture",
      role === "task" ? "task" : "main",
    );
    const bodies: Record<string, any>[] = [];
    const stream = await adapter.stream(model, ctx, {
      sessionId: "fixture",
      onPayload: (body, actualModel) => {
        assertFinalPayload(
          actualModel,
          body,
          { ...streamBudgets.get(ctx)! },
          ctx,
        );
        streamHooks.get(ctx)!.payloadHash = digest(body);
      },
      fetch: async (url, init) => {
        assert.equal(String(url), endpoint);
        bodies.push(JSON.parse(String(init?.body)));
        return new Response(wire(envelope()), {
          headers: { "content-type": "text/event-stream" },
        });
      },
    });
    assert.equal((await stream.result()).stopReason, "stop");
    assert.equal(bodies.length, 1);
    verifyThinking(role, bodies[0], true);
    assert.equal(bodies[0].model, model.id);
    assert.equal(bodies[0].max_tokens, 4096);
  }
});

for (const window of [128000, 200000, 300000])
  test(`Pi adapter emits seven exact disabled-thinking tiers at ${window} with real request hooks, no provider`, async (t) => {
    const { matrix } = await import("./plan.ts");
    const { generation, observation } = await import("./generation.ts");
    const { Type } = await import("@earendil-works/pi-ai");
    const old = process.env,
      config = matrix(window);
    t.after(() => {
      process.env = old;
    });
    process.env = { ...old, ...config.env };
    let checked = 0;
    for (const role of Object.keys(
      config.roles,
    ) as (keyof typeof config.roles)[]) {
      const adapter = roleModel(
        model,
        "fixture",
        role === "task" ? "task" : "main",
      );
      for (const tier of ["initial", "retry"] as const) {
        const tokens = config.roles[role][tier];
        if (!tokens) continue;
        const tools = ["task", "main"].includes(role)
          ? [
              {
                name: "read",
                description: "fixture",
                parameters: Type.Object({}),
              },
            ]
          : [];
        const ctx = normalizeContext({
          messages: [{ role: "user", content: "ok", timestamp: 1 }],
          tools,
        });
        const budget = requestBudget(model, ctx.messages, {
          role,
          tier,
          tools,
        });
        streamBudgets.set(ctx, budget);
        streamHooks.set(ctx, { capture() {} });
        const bodies: Record<string, any>[] = [];
        const stream = await adapter.stream(model, ctx, {
          sessionId: "fixture",
          onPayload: (body, actual) => {
            assertFinalPayload(actual, body, budget, ctx);
            streamHooks.get(ctx)!.payloadHash = digest(body);
          },
          fetch: async (url, init) => {
            assert.equal(String(url), endpoint);
            bodies.push(JSON.parse(String(init?.body)));
            return new Response(wire(envelope()), {
              headers: { "content-type": "text/event-stream" },
            });
          },
        });
        assert.equal((await stream.result()).stopReason, "stop");
        assert.equal(bodies.length, 1);
        verifyThinking(role, bodies[0], true, true);
        generation(role, bodies[0], budget, window);
        assert.equal(bodies[0].max_tokens, tokens);
        checked++;
      }
    }
    assert.equal(checked, 7);
    const response = wire(envelope());
    assert.equal(observation(response, true).counts.reasoning, null);
    for (const key of ["reasoning", "reasoning_text", "reasoning_content"])
      assert.throws(
        () =>
          observation(
            response.replace(
              '"reasoning_content":null',
              JSON.stringify(key) + ':"reason"',
            ),
            true,
          ),
        /UNEXPECTED_REASONING_CONTENT/,
      );
    assert.throws(
      () =>
        observation(
          response.replace(
            '"completion_tokens":1',
            '"completion_tokens":1,"completion_tokens_details":{"reasoning_tokens":1}',
          ),
          true,
        ),
      /UNEXPECTED_REASONING_USAGE/,
    );
  });
