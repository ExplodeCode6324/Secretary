import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import { contentText } from "@earendil-works/pi-ai";
import {
  roleModel,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import { streamBudgets } from "../../../src/pi_secretary/src/budget.ts";
import { model } from "../issue144/workload.ts";
import {
  hash,
  read,
  seal,
  stamp,
  key,
  corpus,
  owned,
  Guard,
  digest,
} from "./common.ts";

export function parseSSE(body: string) {
  const lines = body
    .split(/\r?\n/)
    .filter((s) => s.startsWith("data:"))
    .map((s) => s.slice(5).trim());
  assert.equal(lines.pop(), "[DONE]", "INCOMPLETE_SSE");
  const chunks = lines.map((l) => JSON.parse(l));
  assert(
    chunks.length &&
      chunks.every(
        (c) =>
          c.id &&
          c.id === chunks[0].id &&
          c.model === corpus.requested &&
          Array.isArray(c.choices),
      ),
    "SSE_IDENTITY",
  );
  const choices = chunks.flatMap((c) => c.choices);
  assert.equal(choices[0].delta.role, "assistant");
  assert(
    choices.every(
      (c) => c.index === 0 && (!c.delta.role || c.delta.role === "assistant"),
    ),
  );
  const finished = choices.filter((c) => c.finish_reason != null);
  assert(finished.length === 1 && finished[0] === choices.at(-1));
  const usage = chunks.at(-1).usage;
  assert(
    Number.isSafeInteger(usage.prompt_tokens) &&
      Number.isSafeInteger(usage.completion_tokens) &&
      usage.total_tokens === usage.prompt_tokens + usage.completion_tokens,
    "SSE_USAGE",
  );
  return {
    id: chunks[0].id,
    model: chunks[0].model,
    finish: finished[0].finish_reason,
    usage,
    text: choices.map((c) => c.delta.content ?? "").join(""),
  };
}
export function fixture(text: string) {
  const data = {
    id: randomUUID(),
    created: 1,
    object: "chat.completion.chunk",
    model: corpus.requested,
    choices: [
      {
        index: 0,
        delta: { role: "assistant", content: text },
        finish_reason: "stop",
      },
    ],
    usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
  };
  return "data: " + JSON.stringify(data) + "\n\ndata: [DONE]\n\n";
}
function reply(role: string, payload: any) {
  let text = "OK";
  if (role === "extraction") text = '{"quotes":[]}';
  if (role === "summary")
    text = JSON.stringify({
      items: [
        {
          tier: "ACTIVE",
          summary: "Fixture",
          goals: [],
          constraints: [],
          decisions: [],
          open_questions: [],
          unfulfilled_commitments: [],
          task_refs: [],
          pending_owner: "MAIN",
        },
      ],
    });
  if (role === "alignment") {
    const packet = JSON.parse(contentText(payload.messages.at(-1).content));
    text = JSON.stringify({
      assessments: packet.sources.map((s: any) => ({
        id: s.key,
        verdict: "clear",
        reason: "fixture",
      })),
      proposals: [],
    });
  }
  return new Response(fixture(text), {
    headers: { "Content-Type": "text/event-stream" },
  });
}
export function reserve(root: string, record: any) {
  const file = root + "/" + record.call.id;
  seal(file + ".request", record);
  return file;
}
// Inspection only. A recorded rejection never turns into a successful
// completion and never qualifies for automatic transport resumption.
export function auditLedger(
  root: string,
  mode: "strict" | "archive" = "strict",
) {
  owned(root);
  const files = fs.readdirSync(root);
  const seen = new Set<string>();
  const rows = files
    .filter((f) => f.endsWith(".request"))
    .map((f) => {
      const file = root + "/" + f.slice(0, -8),
        q = read(file + ".request");
      assert.equal(hash(q.body), q.bodyHash);
      if (mode === "archive" && !fs.existsSync(file + ".result")) {
        const errors = files
          .filter((e) => e.endsWith(".error"))
          .map((e) => read(root + "/" + e))
          .filter(
            (e) =>
              (typeof e.file === "string" &&
                e.file.endsWith("/calls/" + q.call.id)) ||
              e.file === file,
          );
        assert.equal(errors.length, 1, "UNKNOWN_DEBIT_NO_RESUME");
        const error = errors[0];
        assert.equal(error.http, 402, "UNKNOWN_DEBIT_NO_RESUME");
        assert.equal(error.role, q.role);
        assert.equal(q.role, "alignment");
        const response = JSON.parse(error.wire).error;
        assert.equal(response.code, "insufficient_balance_error");
        assert.equal(response.type, response.code);
        assert.match(response.message, /request_id: [0-9a-f-]{36}/);
        return {
          q,
          r: {
            ...error,
            rejected: true,
            sha: hash(error.wire),
            code: response.code,
          },
        };
      }
      assert(fs.existsSync(file + ".result"), "UNKNOWN_DEBIT_NO_RESUME");
      const r = read(file + ".result");
      assert(!r.rejected);
      assert.equal(r.requestHash, digest(q));
      assert.equal(hash(r.wire), r.sha);
      assert.deepEqual(parseSSE(r.wire), r.parsed);
      assert.equal(r.http, 200);
      assert(!seen.has(r.parsed.id), "DUPLICATE_RESPONSE");
      seen.add(r.parsed.id);
      return { q, r };
    });
  assert.equal(files.length, rows.length * 2, "LEDGER_NOT_CLOSED");
  return rows.sort((a, b) => a.q.sequence - b.q.sequence);
}
export function capture(opts: {
  app: () => App;
  dir: string;
  live: boolean;
  step: () => number;
  binding: object;
  during: (job: any) => void;
  afterRejectedStep?: number;
}) {
  const root = owned(opts.dir + "/calls");
  const saved = auditLedger(
    root,
    opts.afterRejectedStep === undefined ? "strict" : "archive",
  );
  if (opts.afterRejectedStep !== undefined) {
    const denied = saved.filter(({ r }) => r.rejected);
    assert.equal(denied.length, 1);
    assert.equal(denied[0].q.step, opts.afterRejectedStep);
  }
  const slots = new Set(saved.map(({ q }) => q.call.logical_key));
  const base = roleModel(model, opts.live ? key() : "fixture");
  const guard = new Guard();
  let error: Error | undefined;
  function healthy() {
    if (error) throw error;
  }
  const stream: StreamFn = async (m, ctx, options) => {
    healthy();
    const { store } = opts.app();
    const role = streamBudgets.get(ctx)?.role;
    let request: any,
      file = "",
      final: any,
      received: Response | undefined,
      raw: Promise<Buffer> | undefined;
    try {
      assert(role && corpus.roles.includes(role));
      assert.equal(streamBudgets.get(ctx)!.effective_context_window, 65536);
      assert.equal(m.id, corpus.requested);
      const step = opts.step();
      if (opts.afterRejectedStep !== undefined)
        assert(step > opts.afterRejectedStep, "REJECTED_STEP_CLOSED");
      const out = await base.stream(m, ctx, {
        ...options,
        maxRetries: 0,
        onPayload: async (p, actual) => {
          final = (await options?.onPayload?.(p, actual)) ?? p;
          assert.equal(final.model, m.id);
          if (role === "alignment") {
            assert(!final.tools?.length);
            assert.equal(
              final.thinking?.type,
              "disabled",
              "ALIGNMENT_REASONING_PROFILE_DRIFT",
            );
            assert.equal(final.reasoning_effort, undefined);
            assert.equal(
              final.max_tokens,
              streamBudgets.get(ctx)?.effective_output_tokens,
            );
            assert(
              Number.isSafeInteger(final.max_tokens) &&
                final.max_tokens >= 4096 &&
                final.max_tokens <= 8192,
            );
          }
          return final;
        },
        fetch: async (url, init) => {
          healthy();
          const endpoint = new URL(
            url instanceof Request ? url.url : String(url),
          );
          assert(
            final &&
              !request &&
              init?.method === "POST" &&
              typeof init.body === "string" &&
              endpoint.origin === corpus.origin &&
              /^\/(?:v1\/)?chat\/completions$/.test(endpoint.pathname),
            "WIRE_REFUSED",
          );
          const body = init.body;
          assert.deepEqual(JSON.parse(body), JSON.parse(JSON.stringify(final)));
          const event = store.events("model.payload").at(-1)!;
          const payload = store.read<any>(event.payload);
          assert.equal(payload.role, role);
          const call = store.get<any>("ModelCall", payload.call_id);
          assert.equal(call.state, "IN_FLIGHT");
          assert(!slots.has(call.logical_key), "RESERVED_KEY");
          const job =
            role === "alignment"
              ? store
                  .all<any>("AlignmentJob")
                  .find((j: any) => j.call_id === call.id)
              : undefined;
          if (role === "alignment") assert(job);
          const selection = job && store.read<any>(job.selection_ref);
          const bodyHash = hash(body);
          guard.check(
            digest([step, role, bodyHash, selection?.sweep.id, job?.lane]),
          );
          slots.add(call.logical_key);
          request = {
            ...opts.binding,
            at: stamp(),
            pid: process.pid,
            epoch: store.epoch,
            sequence: store.sequence,
            step,
            role,
            call,
            job,
            selection,
            event: event.event_id,
            budget: streamBudgets.get(ctx),
            body,
            bodyHash,
          };
          file = reserve(root, request);
          const pending = opts.live
            ? options!.fetch!(url, { ...init, redirect: "error" })
            : Promise.resolve(reply(role, final));
          if (job) opts.during(job);
          received = await pending;
          raw = received
            .clone()
            .arrayBuffer()
            .then((b) => Buffer.from(b));
          void raw.catch(() => {});
          return received;
        },
      });
      const done = await out.result();
      assert(received && raw && request, "PRE_DISPATCH_REJECTED");
      const bytes = await raw;
      const wire = bytes.toString();
      assert(Buffer.from(wire).equals(bytes));
      const parsed = parseSSE(wire);
      assert.equal(received.status, 200);
      assert.equal(done.provider, corpus.provider);
      assert(!["error", "aborted"].includes(done.stopReason));
      seal(file + ".result", {
        at: stamp(),
        http: received.status,
        wire,
        sha: hash(bytes),
        parsed,
        done,
        requestHash: digest(request),
      });
      return out;
    } catch (e) {
      error = Error(
        file ? "DEBIT_REQUIRES_RECONCILIATION" : "PRE_SEND_REFUSAL",
      );
      seal(root + "/" + randomUUID() + ".error", {
        at: stamp(),
        role,
        file,
        message: String(e).slice(0, 300),
        stack: (e as Error).stack
          ?.split("\n")
          .filter((l) => l.trim().startsWith("at "))
          .slice(0, 6),
        http: received?.status,
        wire: await raw?.then((b) => b.toString()).catch(() => null),
      });
      throw error;
    }
  };
  return { stream, model, healthy };
}
