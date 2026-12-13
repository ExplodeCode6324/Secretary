import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { contentText, type AssistantMessage } from "@earendil-works/pi-ai";
import {
  roleModel,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type {
  ModelCall,
  ObjectRef,
} from "../../../src/pi_secretary/src/contracts.ts";
import { streamBudgets } from "../../../src/pi_secretary/src/budget.ts";
import { model } from "../issue144/workload.ts";
import { loadProviderKey } from "../issue144/facility.ts";
import {
  hash,
  stamp,
  digest,
  seal,
  corpus,
  owned,
  Guard,
  run,
} from "../issue145/common.ts";
import { auditLedger, reserve, parseSSE } from "../issue145/wire.ts";

// The primary checkout itself is on the candidate branch. #145 key() is
// specific to a linked worktree with its credentials in another checkout.
function testKey() {
  const root = process.cwd();
  assert.equal(
    run("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"]),
    root + "/.git",
  );
  assert.equal(
    run("git", ["check-ignore", ".local/test-credentials/"]),
    ".local/test-credentials/",
  );
  assert.equal(
    fs.lstatSync(root + "/.local/test-credentials/.env.Secretary_test_deepseek")
      .nlink,
    1,
  );
  return loadProviderKey(root);
}
export type Binding = { freezeHash: string; run: string };
export type Fixture = (role: string) => string;
export function capture(
  app: () => App,
  dir: string,
  binding: Binding,
  fixture?: Fixture,
) {
  const root = owned(dir + "/calls");
  assert.deepEqual(fs.readdirSync(root), []);
  const base = roleModel(model, fixture ? "synthetic" : testKey());
  const slots = new Set<string>(),
    guard = new Guard();
  const stream: StreamFn = async (m, ctx, options) => {
    const { store } = app();
    const budget = streamBudgets.get(ctx),
      role = budget?.role;
    assert(role && corpus.roles.includes(role));
    assert.equal(budget.effective_context_window, 65536);
    assert.equal(m.id, corpus.requested);
    assert.equal(m.provider, corpus.provider);
    let file = "",
      request: unknown,
      raw: Promise<Buffer> | undefined,
      http: number | undefined;
    try {
      const out = await base.stream(m, ctx, {
        ...options,
        maxRetries: 0,
        fetch: async (url, init) => {
          options?.signal?.throwIfAborted();
          const endpoint = new URL(
            url instanceof Request ? url.url : String(url),
          );
          assert(
            !file &&
              init?.method === "POST" &&
              typeof init.body === "string" &&
              endpoint.origin === corpus.origin &&
              /^\/(?:v1\/)?chat\/completions$/.test(endpoint.pathname) &&
              !endpoint.username &&
              !endpoint.password &&
              !endpoint.search &&
              !endpoint.hash,
            "WIRE_REFUSED",
          );
          const body = init.body;
          const event = store.events("model.payload").at(-1)!;
          const payload = store.read<{
            role: string;
            call_id: string;
            payload_ref: ObjectRef;
          }>(event.payload);
          assert.equal(payload.role, role);
          const payloadBody = JSON.parse(body);
          assert.equal(payloadBody.model, m.id);
          if (role === "alignment")
            assert.equal(payloadBody.thinking?.type, "disabled");
          else assert.equal(payloadBody.reasoning_effort, "low");

          assert.deepEqual(store.read(payload.payload_ref), JSON.parse(body));
          const call = store.get<ModelCall>("ModelCall", payload.call_id);
          assert.equal(call.state, "IN_FLIGHT");
          assert.equal(call.transport_attempt, 1);
          assert(
            call.logical_key && !slots.has(call.logical_key),
            "RESERVED_KEY",
          );
          const bodyHash = hash(body),
            step = store.events("input.accepted").length;
          guard.check(digest([step, role, bodyHash]));
          slots.add(call.logical_key);
          request = {
            ...binding,
            at: stamp(),
            endpoint: endpoint.href,
            sequence: store.sequence,
            step,
            role,
            call,
            event: event.event_id,
            budget,
            body,
            bodyHash,
          };
          file = reserve(root, request);
          const response = fixture
            ? new Response(fixture(role), {
                headers: { "Content-Type": "text/event-stream" },
              })
            : await options!.fetch!(url, {
                ...init,
                redirect: "error",
                signal: AbortSignal.any([
                  options!.signal!,
                  ...(init.signal ? [init.signal] : []),
                ]),
              });
          http = response.status;
          raw = response
            .clone()
            .arrayBuffer()
            .then((b) => Buffer.from(b));
          void raw.catch(() => {});
          return response;
        },
      });
      const done = await out.result();
      assert(raw && file, "PRE_DISPATCH_REJECTED");
      const bytes = await raw,
        wire = bytes.toString();
      assert(Buffer.from(wire).equals(bytes));
      const parsed = parseSSE(wire);
      assert.equal(http, 200);
      assert.equal(done.provider, corpus.provider);
      assert(["stop", "toolUse"].includes(done.stopReason));
      seal(file + ".result", {
        at: stamp(),
        http,
        wire,
        sha: hash(bytes),
        parsed,
        done,
        requestHash: digest(request),
      });
      return out;
    } catch (e) {
      seal(root + "/" + randomUUID() + ".error", {
        at: stamp(),
        role,
        file,
        message: String(e).slice(0, 300),
        http,
        wire: await raw?.then((b) => b.toString()).catch(() => null),
      });
      throw Error(file ? "DEBIT_REQUIRES_RECONCILIATION" : "PRE_SEND_REFUSAL");
    }
  };
  return { stream, model };
}
export function audit(
  dir: string,
  { freezeHash: token, run: label }: Binding,
  { store }: Pick<App, "store">,
  finalCalls: (string | null)[],
) {
  const rows = auditLedger(dir + "/calls");
  assert.equal(rows.length, store.events("model.payload").length);
  assert.equal(rows.length, store.all("ModelCall").length);
  assert(rows.some((row) => row.q.role === "task"));
  assert.equal(new Set(rows.map(({ q }) => q.call.id)).size, rows.length);
  const metrics = rows.map(({ q, r }) => {
    assert.equal(q.freezeHash, token);
    assert.equal(q.run, label);
    const call = store.get<ModelCall>("ModelCall", q.call.id);
    assert.equal(call.state, "RESPONSE_SAVED");
    assert.equal(call.transport_attempt, 1);
    const payload = store.read<{
      role: string;
      call_id: string;
      payload_ref: ObjectRef;
    }>(store.eventById(q.event)!.payload);
    assert.equal(payload.role, q.role);
    assert.equal(payload.call_id, call.id);
    assert.deepEqual(store.read(payload.payload_ref), JSON.parse(q.body));
    const saved = store.read<AssistantMessage>(call.response!);
    assert.equal(saved.provider, corpus.provider);
    assert.equal(saved.model, corpus.requested);
    assert.deepEqual(saved.content, r.done.content);
    // Bind the actual SSE function arguments to the accepted Pi calls.
    assert.deepEqual(
      toolCalls(r.wire),
      saved.content
        .filter((c) => c.type === "toolCall")
        .map(({ id, name, arguments: args }) => ({ id, name, args })),
    );
    if (finalCalls.includes(call.id)) {
      assert.equal(q.role, "main");
      assert.equal(r.parsed.finish, "stop");
      assert.equal(r.parsed.text, contentText(saved.content));
      assert.equal(
        saved.content.some((c) => c.type === "toolCall"),
        false,
      );
    }
    return {
      call: call.id,
      role: q.role,
      at: q.at,
      ms: Date.parse(r.at) - Date.parse(q.at),
      provider: saved.provider,
      model: r.parsed.model,
      providerID: r.parsed.id,
      usage: r.parsed.usage,
      reasoning_effort: JSON.parse(q.body).reasoning_effort,
      thinking: JSON.parse(q.body).thinking,
      body: q.bodyHash,
      wire: r.sha,
    };
  });
  assert.equal(new Set(finalCalls).size, 2);
  assert(finalCalls.every((id) => metrics.some((m) => m.call === id)));

  return metrics;
}

export function toolCalls(wire: string) {
  const calls = new Map<number, { id: string; name: string; json: string }>();
  for (const line of wire.split(/\r?\n/)) {
    if (!line.startsWith("data:") || line.slice(5).trim() === "[DONE]")
      continue;
    const chunk = JSON.parse(line.slice(5));
    for (const choice of chunk.choices) {
      for (const delta of choice.delta?.tool_calls ?? []) {
        const prior = calls.get(delta.index) ?? { id: "", name: "", json: "" };
        if (delta.id) prior.id = delta.id;
        if (delta.function?.name) prior.name = delta.function.name;
        prior.json += delta.function?.arguments ?? "";
        calls.set(delta.index, prior);
      }
    }
  }
  return [...calls.values()].map(({ id, name, json }) => ({
    id,
    name,
    args: JSON.parse(json || "{}"),
  }));
}
