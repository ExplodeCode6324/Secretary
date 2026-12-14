import assert from "node:assert/strict";
import fs from "node:fs";
import { randomUUID } from "node:crypto";
import type {
  AuthorizationRequest,
  Execution,
  ObjectRef,
  Operation,
} from "../../../src/pi_secretary/src/contracts.ts";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import {
  roleModel,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { streamBudgets } from "../../../src/pi_secretary/src/budget.ts";
import {
  corpus,
  digest,
  Guard,
  hash,
  owned,
  read,
  seal,
  stamp,
} from "../issue145/common.ts";
import { reserve } from "../issue145/wire.ts";
import { guard } from "../issue127/control.ts";
import { pressure } from "./pressure.ts";
import { generation, observation } from "./generation.ts";
import {
  model,
  endpoint,
  profile,
  integration,
  asWindow,
  readWindow,
  secondStage,
  admit,
  admitIntegration,
  type Window,
  type Scenario,
} from "./plan.ts";
import type { fixture } from "./fixture.ts";

export function verifyThinking(
  role: string,
  body: Record<string, any>,
  alignmentOff: boolean,
  allOff = false,
) {
  if (allOff || (alignmentOff && role === "alignment")) {
    assert.equal(body.thinking?.type, "disabled");
    assert(!("reasoning_effort" in body), "DISABLED_EFFORT");
    if (role === "alignment") assert(!body.tools?.length);
  } else {
    assert.equal(body.thinking?.type, "enabled");
    assert.equal(body.reasoning_effort, "low");
  }
}
// model_version is distinct from a routing fingerprint and the public name.
// Keep legacy parse() unchanged for byte-for-byte historical observations.
export function serviceMetadata(wire: string, expectedVersion = "UNKNOWN") {
  const versions = new Set<string>();
  const fingerprints = new Set<string>();
  for (const line of wire.split(/\r?\n/)) {
    if (!line.startsWith("data:") || line.slice(5).trim() === "[DONE]")
      continue;
    const frame = JSON.parse(line.slice(5));
    if (frame.model_version != null) {
      assert(
        typeof frame.model_version === "string" && frame.model_version.trim(),
        "INVALID_SERVICE_VERSION",
      );
      versions.add(frame.model_version);
    }
    if (
      typeof frame.system_fingerprint === "string" &&
      frame.system_fingerprint
    )
      fingerprints.add(frame.system_fingerprint);
  }
  const returnedVersion = [...versions][0] ?? "UNKNOWN";
  assert(
    versions.size <= 1 &&
      (expectedVersion === "UNKNOWN" || returnedVersion === expectedVersion),
    "SERVICE_VERSION_DRIFT",
  );
  return { returnedVersion, serviceFingerprints: [...fingerprints] };
}
export function parse(wire: string, disabled = false) {
  const data = wire
    .split(/\r?\n/)
    .filter((l) => l.startsWith("data:"))
    .map((l) => l.slice(5).trim());
  assert.equal(data.pop(), "[DONE]", "INCOMPLETE_SSE");
  const frames = data.map((d) => JSON.parse(d));
  assert(
    frames.length &&
      frames.every(
        (f) =>
          !f.error &&
          typeof f.id === "string" &&
          f.id &&
          f.model === model.id &&
          Array.isArray(f.choices),
      ),
    "SERVICE_IDENTITY",
  );
  const ids = [...new Set<string>(frames.map((f) => f.id))];
  // Go can wrap a stable inner stream with an empty header and a usage trailer.
  if (ids.length !== 1) {
    const header = frames[0].choices[0]?.delta;
    assert(
      ids.length === 2 &&
        header?.role === "assistant" &&
        !header.content &&
        !header.tool_calls &&
        !header.reasoning_content &&
        frames[0].choices.length === 1 &&
        !frames.at(-1).choices.length &&
        frames.at(-1).id === ids[0] &&
        frames.slice(1, -1).every((f) => f.id === ids[1]),
      "UNSTABLE_RESPONSE",
    );
  }
  const choices = frames.flatMap((f) => f.choices);
  const finish = choices.filter((c) => c.finish_reason != null);
  assert(
    choices.every(
      (c) => c.index === 0 && (!c.delta?.role || c.delta.role === "assistant"),
    ) &&
      finish.length === 1 &&
      finish[0] === choices.at(-1),
    "SSE_CHOICES",
  );
  const usage = frames.at(-1).usage ?? null;
  if (disabled) {
    assert(
      choices.every((c) => !c.delta?.reasoning_content),
      "UNEXPECTED_REASONING_CONTENT",
    );
    for (const value of [
      usage?.completion_tokens_details?.reasoning_tokens,
      usage?.opencode?.tokens?.reasoning,
    ])
      if (value != null) assert.equal(value, 0, "UNEXPECTED_REASONING_USAGE");
  }
  if (usage?.opencode?.billing_source != null)
    assert(
      ["go", "balance"].includes(usage.opencode.billing_source),
      "UNEXPECTED_BILLING_ROUTE",
    );
  return {
    ids,
    model: frames[0].model,
    usage,
    finish: finish[0].finish_reason,
    text: choices.map((c) => c.delta?.content ?? "").join(""),
  };
}

export function audit(root: string, token: string, frozenEndpoint = endpoint) {
  const files = fs.readdirSync(owned(root));
  const business = new Set<string>(),
    logical = new Set<string>(),
    seen = new Set<string>();
  const calls = files
    .filter((f) => f.endsWith(".request"))
    .map((f) => {
      const file = root + "/" + f.slice(0, -8);
      const q = read(file + ".request");
      assert.equal(f, q.call.id + ".request");
      assert.equal(q.freeze, token);
      assert.equal(q.endpoint, frozenEndpoint);
      assert.equal(q.bodyHash, hash(q.body));
      assert.equal(JSON.parse(q.body).model, model.id);
      assert(!logical.has(q.call.logical_key), "DUPLICATE_SLOT");
      logical.add(q.call.logical_key);
      if (q.profile === profile || secondStage(q.profile)) {
        assert(
          q.call.request_slot_id && !business.has(q.call.request_slot_id),
          "DUPLICATE_BUSINESS_SLOT",
        );
        business.add(q.call.request_slot_id);
        generation(
          q.role,
          JSON.parse(q.body),
          q.budget,
          secondStage(q.profile) ? readWindow(q.window, q.profile) : undefined,
        );
      }
      assert(fs.existsSync(file + ".result"), "UNKNOWN_DEBIT_NO_RESUME");
      const r = read(file + ".result");
      assert.equal(r.requestHash, digest(q));
      assert.equal(r.http, 200);
      assert.equal(hash(r.wire), r.sha);
      assert.deepEqual(parse(r.wire), r.parsed);
      if (q.profile === profile || secondStage(q.profile))
        assert.deepEqual(
          observation(
            r.wire,
            q.profile === integration || q.role === "alignment",
          ),
          r.observation,
        );
      for (const id of r.parsed.ids) {
        assert(!seen.has(id), "REPLAYED_RESPONSE");
        seen.add(id);
      }
      return { q, r };
    });
  assert.equal(files.length, 2 * calls.length, "UNCLOSED_LEDGER");
  return calls.sort((a, b) => a.q.sequence - b.q.sequence);
}

export function localNotice(
  role: string,
  args: Record<string, unknown>,
  targets: number,
  dispatches: number,
) {
  assert.equal(role, "main");
  assert.equal(targets, 0, "EXTERNAL_PUSH_TARGET");
  assert.equal(dispatches, 0, "EXTERNAL_PUSH_DISPATCH");
  assert.deepEqual(Object.keys(args), ["message"]);
  assert(typeof args.message === "string" && args.message.trim());
}

const strictWrite = { path: "strict.txt", content: "STRICT_APPROVED_OK" };

export function strictTool(
  name: string,
  args: Record<string, unknown>,
  app?: App,
  execution?: string,
) {
  if (name === "write") {
    assert.deepEqual(args, strictWrite);
    if (app) assert.equal(app.store.all("Operation").length, 0, "REPEAT_WRITE");
    return;
  }
  if (name === "read") assert.deepEqual(args, { path: strictWrite.path });
  else {
    assert.equal(name, "submit_result");
    assert.deepEqual(args.artifacts, [strictWrite.path]);
  }
  // The fixture grants one exact creation only. Leave any read to the normal
  // Task sandbox, after the same execution has consumed that grant.
  assert(app && execution, "MISSING_STRICT_EXECUTION");
  const { store } = app;
  const operations = store.all<Operation>("Operation");
  const grants = store.all<AuthorizationRequest>("AuthorizationRequest");
  assert.equal(operations.length, 1);
  assert.equal(grants.length, 1);
  const [op] = operations,
    [grant] = grants;
  const e = store.get<Execution>("Execution", execution);
  assert.equal(e.task_mode, "strict");
  assert.equal(op.scope.execution_id, e.id);
  assert.equal(op.scope.task_id, e.task_id);
  assert.equal(op.action.action, "file.write");
  assert.equal(op.action.expected_resource_revision, "ABSENT");
  assert.deepEqual(store.read(op.action.parameters_ref), strictWrite);
  assert.equal(op.authorization_id, grant.id);
  assert.equal(grant.operation_id, op.id);
  assert.deepEqual(grant.scope, op.scope);
  assert.deepEqual(grant.action, op.action);
  assert.equal(grant.state, "CONSUMED");
  assert.equal(grant.decided_by, "MASTER_UI");
  assert(
    op.state === "SUCCEEDED" && op.effect === "APPLIED" && op.receipt,
    "STRICT_WRITE_UNRESOLVED",
  );
  const { evidence } = store.read<{ evidence: ObjectRef }>(op.receipt);
  assert.equal(store.contentText(evidence), strictWrite.content);
}

// App.close aborts the model lifetime. On failure, first close admission
// and let each already dispatched stream seal its response or original timeout.
export class DispatchBarrier {
  private closing = false;
  private readonly active = new Set<Promise<unknown>>();
  accepting() {
    assert(!this.closing, "DISPATCH_CLOSED");
  }
  async track<T>(fn: () => T | Promise<T>): Promise<T> {
    this.accepting();
    const work = Promise.resolve(fn());
    this.active.add(work);
    try {
      return await work;
    } finally {
      this.active.delete(work);
    }
  }
  async close() {
    this.closing = true;
    await Promise.allSettled([...this.active]);
  }
}

export function capture(args: {
  app: () => App;
  dir: string;
  freeze: string;
  scenario: Scenario;
  step: () => number;
  during: (role: string) => Promise<void>;
  key?: string;
  window?: Window;
  beforeSend?: () => void;
  expectedVersion?: string;
  simulate?: typeof fixture;
}) {
  const selected = args.window === undefined ? profile : integration;
  if (selected === profile) {
    assert(!args.key, "OLD_PROFILE_READ_ONLY");
    admit(args.scenario, false);
  } else {
    asWindow(args.window);
    admitIntegration(args.scenario, Boolean(args.key), false);
    if (args.key) assert(args.beforeSend, "MISSING_SEND_GUARD");
  }
  assert.notEqual(args.scenario, "probe");
  const root = owned(args.dir + "/calls"),
    saved = audit(root, args.freeze);
  assert(Boolean(args.key) !== Boolean(args.simulate));
  assert(
    saved.every(({ q }) => q.profile === selected && q.window === args.window),
    "CROSS_PROFILE_LEDGER",
  );
  const slots = new Set(saved.map((x) => x.q.call.logical_key));
  const business = new Set(saved.map((x) => x.q.call.request_slot_id));
  const responseIDs = new Set(saved.flatMap(({ r }) => r.parsed.ids));
  let expectedVersion = args.expectedVersion ?? "UNKNOWN";
  if (selected === integration)
    for (const { r } of saved) {
      expectedVersion = serviceMetadata(
        r.wire,
        expectedVersion,
      ).returnedVersion;
    }
  // Product admission permits partial checks. The independent final oracle
  // still requires full coverage and both VERIFIED results.
  const check = guard({ allowPartial: true }),
    progress = new Guard();
  const barrier = new DispatchBarrier();
  let stopped = false;
  const healthy = () => assert(!stopped, "TRANSPORT_STOPPED");
  const driver = (channel: "main" | "task") => {
    const base = roleModel(model, args.key ?? "fixture", channel);
    const stream: StreamFn = async (m, ctx, opts) => {
      healthy();
      let file = "",
        request: any,
        raw: Promise<Buffer> | undefined,
        http: number | undefined,
        first: number | undefined;
      const budget = streamBudgets.get(ctx),
        role = budget?.role;
      try {
        assert(
          role &&
            corpus.roles.includes(role) &&
            (role === "task") === (channel === "task"),
        );
        if (args.scenario === "task")
          assert(role === "task" && slots.size === 0, "ONLY_ONE_TASK_SEND");
        assert.equal(budget.effective_context_window, args.window ?? 100000);
        assert.equal(m.id, model.id);
        const store = args.app().store;
        const out = await base.stream(m, ctx, {
          ...opts,
          maxRetries: 0,
          fetch: async (url, init) => {
            healthy();
            barrier.accepting();
            opts?.signal?.throwIfAborted();
            assert(
              !file &&
                String(url instanceof Request ? url.url : url) === endpoint &&
                init?.method === "POST" &&
                typeof init.body === "string",
              "WIRE_REFUSED",
            );
            const body = init.body,
              p = JSON.parse(body);
            assert.equal(p.model, model.id);
            assert.equal(p.stream, true);
            assert.equal(p.stream_options?.include_usage, true);
            verifyThinking(role, p, true, selected === integration);
            const headers = new Headers(init.headers);
            if (args.key)
              assert(
                headers.get("authorization") === "Bearer " + args.key,
                "CREDENTIAL_DRIFT",
              );
            assert.equal(
              headers.get("x-opencode-session"),
              opts?.sessionId,
              "GO_SESSION",
            );
            assert(
              headers.get("authorization")?.startsWith("Bearer "),
              "MISSING_BEARER",
            );
            const session = opts?.sessionId;
            assert(session && session.length > 0);
            generation(role, p, budget, args.window);
            const matches = store.events("model.payload").filter((e) => {
              const t = store.read<any>(e.payload);
              return (
                t.role === role &&
                store.get<any>("ModelCall", t.call_id).state === "IN_FLIGHT" &&
                digest(store.read(t.payload_ref)) === digest(p)
              );
            });
            assert.equal(matches.length, 1, "PAYLOAD_NOT_UNIQUELY_BOUND");
            const [event] = matches;
            const payload = store.read<any>(event.payload);
            const call = store.get<any>("ModelCall", payload.call_id);
            const context = store.get<any>("Context", call.context_id);
            assert.equal(context.id, payload.context_id);
            assert.equal(
              session,
              call.scope.execution_id ??
                call.scope.session_id ??
                context.loop_id,
            );
            assert.deepEqual(context.request_budget, budget);
            const final = { ...budget, ...payload.budget_override };
            if (!payload.budget_override.baseline_call_id)
              delete final.baseline_call_id;
            generation(role, p, final, args.window);
            if (selected === integration)
              assert(
                pressure(final, budget, body, null).headroom > 0,
                "P4_INPUT_HEADROOM",
              );
            assert.equal(final.estimated_tokens, payload.inputTokens);
            assert.equal(final.effective_output_tokens, payload.outputTokens);
            assert(
              call.request_slot_id && !business.has(call.request_slot_id),
              "DUPLICATE_BUSINESS_SLOT",
            );
            business.add(call.request_slot_id);
            assert(
              call.transport_attempt === 1 &&
                call.logical_key &&
                !slots.has(call.logical_key),
              "RESERVED_KEY",
            );
            const bodyHash = hash(body);
            progress.check(digest([args.step(), role, bodyHash]));
            slots.add(call.logical_key);
            request = {
              at: stamp(),
              mono: performance.now(),
              pid: process.pid,
              epoch: store.epoch,
              sequence: store.sequence,
              event: event.event_id,
              freeze: args.freeze,
              step: args.step(),
              endpoint,
              channel,
              session,
              role,
              call,
              profile: selected,
              window: args.window,
              preflight: budget,
              budget: final,
              index: args.app().world!.memorySearch.status(),
              body,
              bodyHash,
            };
            if (args.key) args.beforeSend!();
            file = reserve(root, request);
            // The immutable slot precedes fetch. No SDK retry, redirect or alternate route.
            const pending = args.simulate
              ? Promise.resolve(
                  args.simulate(args.app(), args.scenario, role, p),
                )
              : opts!.fetch!(url, {
                  ...init,
                  redirect: "error",
                  signal: AbortSignal.any([
                    opts!.signal!,
                    ...(init.signal ? [init.signal] : []),
                  ]),
                });
            const incoming = pending.then((response) => {
              first = performance.now();
              http = response.status;
              raw = response
                .clone()
                .arrayBuffer()
                .then((b) => Buffer.from(b));
              void raw.catch(() => {});
              return response;
            });
            await Promise.all([incoming, args.during(role)]);
            return incoming;
          },
        });
        const done = await out.result();
        assert(file && raw, "NO_DISPATCH");
        const bytes = await raw,
          wire = bytes.toString();
        assert(Buffer.from(wire).equals(bytes));
        assert.equal(http, 200);
        const disabled = selected === integration || role === "alignment";
        const parsed = parse(wire, disabled);
        const observed = observation(wire, disabled);
        if (selected === integration) {
          expectedVersion = serviceMetadata(
            wire,
            expectedVersion,
          ).returnedVersion;
          if (args.key && observed.counts.prompt !== null)
            assert(
              observed.counts.prompt < request.budget.usable_input_tokens,
              "PROVIDER_INPUT_HEADROOM",
            );
        }
        for (const id of parsed.ids) {
          assert(!responseIDs.has(id), "REPLAYED_RESPONSE");
          responseIDs.add(id);
        }
        assert(
          observed.counts.output === null ||
            observed.counts.output <= request.budget.effective_output_tokens,
          "PROVIDER_OVERFLOW",
        );
        assert.equal(done.provider, model.provider);
        assert.equal(done.model, model.id);
        assert(!["error", "aborted"].includes(done.stopReason));
        seal(file + ".result", {
          at: stamp(),
          mono: performance.now(),
          first,
          http,
          wire,
          sha: hash(bytes),
          parsed,
          observation: observed,
          done,
          requestHash: digest(request),
        });
        if (role === "task" && args.scenario === "strict")
          assert(
            done.content.filter(
              (c) => c.type === "toolCall" && c.name === "write",
            ).length <= 1,
            "REPEAT_WRITE",
          );
        for (const item of done.content)
          if (item.type === "toolCall") {
            if (
              item.name === "MasterInteract" &&
              ["strict", "world", "task"].includes(args.scenario)
            )
              localNotice(
                role,
                item.arguments,
                store.all("PushTarget").length,
                store.all("PushDispatch").length,
              );
            else if (
              args.scenario === "research" ||
              args.scenario === "research-full"
            )
              check(role, item.name, item.arguments);
            else if (role === "task" && args.scenario === "task") {
              assert.equal(item.name, "submit_result", "TASK_EFFECT_FORBIDDEN");
              assert.deepEqual(item.arguments.artifacts, []);
            } else if (role === "task" && args.scenario === "strict")
              strictTool(
                item.name,
                item.arguments,
                args.app(),
                request.call.scope.execution_id,
              );
            else
              assert(
                role === "main" &&
                  [
                    "memory_state",
                    "memory_update",
                    "memory_candidate_resolve",
                    "memory_read",
                    "memory_search",
                    "memory_list",
                    "memory_propose_change",
                    "memory_undo_change",
                    "task_query",
                    "scope_query",
                  ].includes(item.name),
                "OUT_OF_SCOPE_TOOL:" + item.name,
              );
          }
        healthy();
        return out;
      } catch (e) {
        stopped = true;
        const wire = await raw?.then((b) => b.toString()).catch(() => null);
        const blocked = accountBlocked(http, wire);
        seal(root + "/" + randomUUID() + ".error", {
          accountBlocked: blocked,
          at: stamp(),
          file,
          role,
          http,
          error: String(e).slice(0, 250),
          wire,
        });
        if (blocked) {
          console.error("PROVIDER_ACCOUNT_BLOCKED");
          throw Error("PROVIDER_ACCOUNT_BLOCKED");
        }
        throw Error(
          file ? "STOP_RECONCILE_BEFORE_DISPATCH" : "PRE_SEND_REFUSED",
        );
      }
    };
    const tracked: StreamFn = (...args) => barrier.track(() => stream(...args));
    return { model, stream: tracked };
  };
  return {
    main: driver("main"),
    task: driver("task"),
    healthy,
    close: () => barrier.close(),
  };
}

// Only provider failures may indicate depleted balance or quota. A temporary
// rate limit alone is ambiguous. Never probe billing or infer it from usage.
export function accountBlocked(status?: number, body?: string | null) {
  if (status === 402) return true;
  if (!body) return false;
  const errors =
    status === 200
      ? body
          .split(/\r?\n/)
          .filter((l) => l.startsWith("data:") && /"error"\s*:/.test(l))
          .join("\n")
      : body;
  return /insufficient[_ -](?:quota|balance|credits?|funds)|(?:quota|balance|credits?)[_ -](?:exceeded|exhausted|depleted)|out of credits|余额不足|额度不足/i.test(
    errors,
  );
}
