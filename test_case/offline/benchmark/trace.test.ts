import test from "node:test";
import assert from "node:assert/strict";
import {
  traced,
  tracedSync,
  withTrace,
  type TraceEvent,
} from "../../online/benchmark/trace.ts";

test("trace isolates concurrent invocations and never publishes operation payloads", async () => {
  const one: TraceEvent[] = [],
    two: TraceEvent[] = [];
  await Promise.all([
    withTrace({ trace: (e) => one.push(e) }, () =>
      traced("first", async () => {
        await new Promise((r) => setTimeout(r, 5));
        assert.throws(() =>
          tracedSync("failure", () => {
            throw Error("private path/token");
          }),
        );
      }),
    ),
    withTrace({ trace: (e) => two.push(e) }, () =>
      traced("second", async () => 2),
    ),
  ]);
  assert(!JSON.stringify(one).includes("private"));
  assert(!one.some((e) => e.phase === "second"));
  assert(!two.some((e) => e.phase === "first"));
  assert(one.some((e) => e.phase === "failure" && e.status === "error"));
  for (const events of [one, two]) {
    assert.equal(events.at(-1)?.phase, "self-check");
    assert.equal(events.at(-1)?.status, "leave");
    assert(
      events.every((e, i) => !i || e.elapsed_ms >= events[i - 1].elapsed_ms),
    );
  }
});

test("abort records active phase and late cleanup without cancelling resource returns", async () => {
  const events: TraceEvent[] = [],
    controller = new AbortController();
  const resource = await withTrace(
    { signal: controller.signal, trace: (e) => events.push(e) },
    async () => {
      const value = await traced("allocation", async () => {
        controller.abort();
        return { owned: true };
      });
      await traced("cleanup", async () => undefined);
      return value;
    },
  );
  assert(resource.owned);
  assert(events.some((e) => e.status === "abort" && e.phase === "allocation"));
  assert(
    events.filter((e) => e.phase === "cleanup").every((e) => e.after_timeout),
  );
  const count = events.length;
  controller.abort();
  assert.equal(events.length, count);
});

test("trace sink failure cannot hide allocation or replace an operation error", async () => {
  const failure = Error("original");
  const value = await withTrace(
    {
      trace: () => {
        throw Error("sink");
      },
    },
    async () => {
      await assert.rejects(
        () =>
          traced("failed", async () => {
            throw failure;
          }),
        (error) => error === failure,
      );
      return tracedSync("allocated", () => 42);
    },
  );
  assert.equal(value, 42);
  assert.equal(
    tracedSync("without-context", () => 17),
    17,
  );
});
