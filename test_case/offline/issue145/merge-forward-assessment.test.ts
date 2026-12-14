import assert from "node:assert/strict";
import test from "node:test";
import { contentText } from "@earendil-works/pi-ai";
import {
  fixtureModel,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import {
  budgetConfig,
  requestBudget,
} from "../../../src/pi_secretary/src/budget.ts";
import { withApp, cycles } from "../issue147/helpers/regression-harness.ts";
import {
  create,
  deltas,
  findings,
  input,
  reviews,
  rule,
  Script,
  tick,
  until,
  type Packet,
} from "./helpers/wp4.ts";

process.env.SECRETARY_ALIGNMENT_PERIOD_SECONDS = "10";
process.env.SECRETARY_MEMORY_UPDATE_SECONDS = "3600";

test("forward checks explicitly account for every source and reject a missing array and a non-verdict across restarts", async () => {
  const script = new Script();
  script.propose = (packet) => create(packet);
  const reversal = "Discard the earlier instruction.";
  const systems: string[] = [];
  const users: string[] = [];
  const stream: StreamFn = (model, context, options) => {
    const system = contentText(context.messages[0].content);
    if (!system.startsWith("ALIGNMENT_V1."))
      return script.stream(model, context, options);
    const user = contentText(context.messages.at(-1)!.content);
    const packet = JSON.parse(user) as Packet;
    if (packet.lane !== "forward-check")
      return script.stream(model, context, options);
    systems.push(system);
    users.push(user);
    const n = systems.length;
    const assessments = packet.sources.map((s) => ({
      id: s.key,
      verdict:
        n === 2
          ? "unrelated"
          : n === 3 && s.body === reversal
            ? "superseded"
            : "clear",
      reason: "fixture comparison",
    }));
    const response = { assessments, proposals: n === 1 ? undefined : [] };
    return replyStream(
      [{ type: "text", text: JSON.stringify(response) }],
      model,
    );
  };
  // Replace the 707 units consumed by the new empty header at 60%
  // normal pressure after safety, including on both restarts.
  const model = {
    ...fixtureModel,
    contextWindow: fixtureModel.contextWindow + Math.ceil(707 / (0.95 * 0.6)),
  };
  const run: Parameters<typeof withApp>[2] = async (f) => {
    await input(f.app, rule);
    await input(f.app, "A separate topic.");
    await input(f.app, reversal);
    assert(
      requestBudget(model, f.app.host.previewContext()).occupancy <
        budgetConfig().normal,
    );
    await until(f.app, () => systems.length === 1);
    const forward = () =>
      reviews(f.app).filter((j) => j.lane === "forward-check");
    const [first] = forward();
    assert.match(first.first_error!, /JUDGMENT_INVALID:JSON$/);
    await tick(await f.restart());
    const second = forward()[1];
    assert.match(second.first_error!, /JUDGMENT_INVALID:ASSESSMENT$/);
    for (const job of [first, second]) {
      assert.equal(job.state, "STALE");
      assert(job.result_ref && !job.candidate_ref && !job.publication_ref);
    }
    assert.equal(findings(f.app)[0].state, "PENDING_FORWARD_CHECK");
    assert.equal(deltas(f.app).length, 0);
    await tick(await f.restart());
    const third = forward()[2];
    assert.equal(third.state, "NO_CHANGE", third.last_error ?? "");
    assert.equal(findings(f.app)[0].state, "SUPERSEDED");
    assert.equal(deltas(f.app).length, 0);
    for (const job of [second, third]) {
      assert.deepEqual(job.due, first.due);
      assert.deepEqual(job.read_ref, first.read_ref);
      assert.deepEqual(job.selection_ref, first.selection_ref);
    }
    assert.equal(cycles(f.app).length, 0);
    assert.equal(systems.length, 3);
    assert.equal(new Set(users).size, 1);
    const ids = (JSON.parse(users[0]) as Packet).sources.map((s) => s.key);
    assert(ids.length > 1);
    for (const [i, system] of systems.entries()) {
      assert.doesNotMatch(
        system,
        /Include unrelated sources|clear\|superseded\|uncertain/,
      );
      const format = i ? system.split("Previous format invalid. ")[1] : system;
      assert(format.includes(JSON.stringify(ids)));
      assert(
        format.includes('"verdict" ("clear", "superseded" or "uncertain")'),
      );
      assert(format.includes('"proposals":[]'));
      assert.match(format, /Use "clear".*no bearing.*only in "reason"/);
    }
  };
  await withApp("issue145-forward-retry-", stream, run, { model });
});
