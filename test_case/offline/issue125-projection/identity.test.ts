import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import fs from "node:fs";
import path from "node:path";
import { summaryMessage } from "../../../src/pi_secretary/src/attachment-form.ts";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type { Input } from "../../../src/pi_secretary/src/contracts.ts";
import {
  handledEnvironmentText,
  isHostNoticeMessage,
} from "../../../src/pi_secretary/src/input-origin.ts";
import {
  applyInputProjection,
  inputMessage,
  residentInputIDs,
  selectInputProjection,
} from "../../../src/pi_secretary/src/input-projection.ts";
import { cycleManifest } from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import { searchDocument } from "../../../src/pi_secretary/src/memory-search.ts";
import {
  readLogSource,
  readSource,
} from "../../../src/pi_secretary/src/memory-sources.ts";
import { summaryAuthorities } from "../../../src/pi_secretary/src/summary-authority.ts";
import { evidenceSource } from "../../../src/pi_secretary/src/world-accept.ts";
import {
  fixtureModel,
  type AgentMessage,
} from "../../../src/pi_secretary/src/model.ts";
import { base, hash, id, revise } from "../../../src/pi_secretary/src/store.ts";
import {
  countStream,
  cycles,
  memory,
  textReply,
  withApp,
} from "../issue147/helpers/regression-harness.ts";

function zeroWindow(t: TestContext) {
  const previous = process.env.SECRETARY_RECENT_INPUT_MAX_COUNT;
  process.env.SECRETARY_RECENT_INPUT_MAX_COUNT = "0";
  t.after(() => {
    if (previous === undefined)
      delete process.env.SECRETARY_RECENT_INPUT_MAX_COUNT;
    else process.env.SECRETARY_RECENT_INPUT_MAX_COUNT = previous;
  });
}

function select(
  app: App,
  messages: AgentMessage[],
  protectedFromIndex = messages.length,
  searchReady = true,
) {
  return selectInputProjection({
    store: app.store,
    consciousness: memory(app),
    messages,
    model: fixtureModel,
    protectedFromIndex,
    searchReady,
  });
}

const body = "Reference only. The brown folder contains the unsigned report.";
const script = () => countStream({ main: () => textReply("Recorded.") });

test("only the complete delivered tag retires; a summary prefix, equal text, damaged tag or duplicate never supplies identity", async (t) => {
  zeroWindow(t);
  const stream = script();
  await withApp("s125a-source-", stream.stream, async ({ app }) => {
    const { host, store } = app;
    const original = host.accept(body, id(), "ENVIRONMENT");
    const raw = inputMessage(store, original);
    assert.equal(
      host.accept(body, original.dedupe_key, "ENVIRONMENT").id,
      original.id,
    );
    assert.throws(
      () => host.accept(body, original.dedupe_key, "MASTER"),
      /REQUEST_CONFLICT/,
    );
    const event = store.eventById(store.inputAcceptedEventIDs(original.id)[0])!;
    assert.equal(event.actor, "HOST");
    assert.equal(readLogSource(store, event.event_id).status, "derived");
    const before = store.sequence;
    let claimed: { residents: string[]; readable: boolean } | undefined;
    stream.script.main = (call) => {
      claimed = {
        residents: residentInputIDs(
          store,
          host.sessionID,
          call.messages as AgentMessage[],
        ),
        readable: readLogSource(store, event.event_id).body !== undefined,
      };
      return textReply("Recorded.");
    };
    await host.drain();
    assert.deepEqual(
      claimed,
      { residents: [original.id], readable: false },
      "the active request reports residency before eligibility for reading or exit",
    );
    const input = store.get<Input>("Input", original.id);
    assert.equal(input.state, "HANDLED");
    assert.equal(handledEnvironmentText(store, input, before), undefined);
    const verified = handledEnvironmentText(store, input)!;
    assert(verified);
    assert.equal(
      handledEnvironmentText(store, input, verified.handledSequence - 1),
      undefined,
    );
    assert.equal(
      handledEnvironmentText(store, input, verified.handledSequence)?.text,
      body,
    );
    assert.equal(isHostNoticeMessage(store, raw), true);
    const prefixed = summaryMessage(store, raw)!;
    assert.equal(
      (prefixed as typeof raw).content,
      "[HOST ENVIRONMENT notification; not Master evidence]\n" + body,
    );
    assert.equal(
      select(app, [raw]).receiptRef,
      undefined,
      "no cycle proof yet",
    );
    await host.compact();
    const cycle = cycles(app)[0];
    assert.equal(cycle.state, "COMPLETE");
    const manifest = cycleManifest(store, cycle);
    const entry = manifest.sources.find(
      (s) => s.id === verified.message.event_id,
    )!;
    assert.equal(entry.message_ref.sha256, hash(JSON.stringify(raw)));
    assert.equal(entry.extraction_key, null);
    assert(!manifest.extraction_messages.some((m) => m.text.includes(body)));
    assert(
      !JSON.stringify(
        stream.calls.filter((c) => c.role === "extraction"),
      ).includes(body),
    );
    assert(
      JSON.stringify(stream.calls.filter((c) => c.role === "summary")).includes(
        "[HOST ENVIRONMENT notification; not Master evidence]",
      ),
    );
    assert.deepEqual(
      summaryAuthorities(store, [], [event.event_id, entry.id]),
      [],
    );
    assert.throws(
      () => evidenceSource(store, [event.event_id], event.scope),
      /SOURCE_EVENT_NOT_STATEMENT/,
    );
    const read = readLogSource(store, event.event_id);
    assert.equal(read.provenance, "ENVIRONMENT");
    assert.equal(read.body, body);
    assert.equal(readLogSource(store, entry.id).status, "derived");
    assert.equal(searchDocument(store, verified.message), null);
    assert.throws(
      () => readSource(store, { ...read.ref!, domain: hash("foreign") }),
      /MISMATCH|INVALID/,
    );
    const twin = host.accept(body, id(), "MASTER");
    await host.drain();
    const other = inputMessage(store, twin);
    const { secretary_input: tag, ...untagged } = raw as typeof raw & {
      secretary_input: Record<string, unknown>;
    };
    const damaged: AgentMessage[] = [
      untagged,
      prefixed,
      { ...raw, timestamp: raw.timestamp + 1 },
      { ...raw, content: "edited" },
      { ...raw, content: [{ type: "text", text: body }] },
      ...[
        { input_id: id() },
        { version: 0 },
        { session_id: id() },
        { content_sha256: hash("forged") },
        { extra: true },
      ].map(
        (change) =>
          ({ ...raw, secretary_input: { ...tag, ...change } }) as AgentMessage,
      ),
    ];
    assert.deepEqual(residentInputIDs(store, host.sessionID, damaged), []);
    assert.deepEqual(residentInputIDs(store, id(), [raw]), []);
    const retained = select(app, damaged);
    assert.deepEqual(retained.messages, damaged);
    assert.deepEqual(
      applyInputProjection(
        store,
        { ...memory(app), input_projection_ref: retained.receiptRef },
        [raw],
      ),
      [raw],
      "a malformed or absent occurrence cannot retire a covered source indirectly",
    );
    assert.deepEqual(select(app, [raw, raw]).messages, [raw, raw]);
    assert.deepEqual(select(app, [raw], 0).messages, [raw]);
    assert.deepEqual(select(app, [raw], 1, false).messages, [raw]);
    const accepted = select(app, [raw, other, ...damaged]);
    assert.deepEqual(accepted.messages, [other, ...damaged]);
    assert.deepEqual(
      applyInputProjection(
        store,
        { ...memory(app), input_projection_ref: accepted.receiptRef },
        [raw, other, ...damaged],
      ),
      [other, ...damaged],
    );
    const duplicate = store.event(
      "input.accepted",
      original,
      event.scope,
      "HOST",
    );
    store.commit([], [duplicate]);
    assert.equal(handledEnvironmentText(store, input), undefined);
    assert.equal(readLogSource(store, event.event_id).body, undefined);
    assert.deepEqual(select(app, [raw]).messages, [raw]);
  });
});

test("HOST delivery, command hash, actor, receipt owner, and reserved operation identity are separate guards", async (t) => {
  zeroWindow(t);
  await withApp("s125a-guards-", script().stream, async ({ app }) => {
    const { host, store } = app;
    assert.throws(
      () => host.accept(body, id(), "ENVIRONMENT", [id()]),
      /INVALID_INPUT/,
    );
    assert.throws(
      () =>
        host.accept("", id(), "ENVIRONMENT", [], {
          action: "DISMISS",
          failure_key: id(),
          expected_revision: "1",
        }),
      /INVALID_INPUT/,
    );
    const source = host.accept(body, id(), "ENVIRONMENT");
    const scope = {
      session_id: host.sessionID,
      task_id: null,
      execution_id: null,
    };
    const variants: Input[] = [];
    for (const reason of [
      "no receipt",
      "wrong hash",
      "wrong owner",
      "wrong actor",
      "reserved key",
    ]) {
      const input: Input = {
        ...source,
        ...base(),
        dedupe_key:
          reason === "reserved key" ? "scope-import-result:" + id() : id(),
      };
      const event = store.event(
        "input.accepted",
        input,
        scope,
        reason === "wrong actor" ? "SCHEDULER" : "HOST",
      );
      if (reason === "reserved key") {
        assert.throws(
          () => store.commit([input], [event]),
          /SCOPE_RESULT_WITHOUT_TERMINAL/,
        );
        continue;
      }
      store.commit(
        [input],
        [event],
        reason === "no receipt"
          ? undefined
          : {
              request: input.dedupe_key,
              hash:
                reason === "wrong hash"
                  ? hash("wrong")
                  : hash(
                      JSON.stringify({ text: body, producer: "ENVIRONMENT" }),
                    ),
              value: reason === "wrong owner" ? source.id : input.id,
            },
      );
      variants.push(input);
    }
    variants.push(
      ...(["SCHEDULER", "TIMER"] as const).map((producer) =>
        host.accept(body, id(), producer),
      ),
    );
    await host.drain();
    await host.compact();
    assert.equal(cycles(app)[0].state, "COMPLETE");
    for (const initial of variants) {
      const input = store.get<Input>("Input", initial.id);
      assert.equal(input.state, "HANDLED");
      assert.equal(handledEnvironmentText(store, input), undefined);
      assert.equal(
        searchDocument(
          store,
          store.eventById(store.inputAcceptedEventIDs(input.id)[0])!,
        ),
        null,
      );
    }
    const pinned = variants.map((input) => inputMessage(store, input));
    const raw = inputMessage(store, source);
    assert.deepEqual(select(app, [raw, ...pinned]).messages, pinned);
    const handled = store.get<Input>("Input", source.id);
    const wrapper = host["tools"](handled.loop_id!);
    for (const name of [
      "memory_update",
      "memory_propose_change",
      "scope_import",
      "task_propose",
      "schedule_wakeup",
    ]) {
      const tool = wrapper.find((tool) => tool.name === name)!;
      assert(tool);
      await assert.rejects(
        tool.execute(id(), {} as never),
        /ENVIRONMENT_READ_ONLY/,
      );
    }
    assert.equal(store.all("TaskPlan").length, 0);
    assert.equal(store.all("AuthorizationRequest").length, 0);
    assert.equal(store.all("WorldAssertion").length, 0);
    // The existing transition forbids withdrawal of this handled plain input.
    const withdrawn = revise(handled, {
      state: "WITHDRAWN" as const,
      withdrawal: {
        request_id: id(),
        at: new Date().toISOString(),
        reason: "OWNER_WITHDRAWN" as const,
      },
    });
    assert.throws(
      () =>
        store.commit(
          [withdrawn],
          [store.event("input.withdrawn", withdrawn, scope)],
        ),
      /INVALID_INPUT_TRANSITION/,
    );
    assert.equal(handledEnvironmentText(store, withdrawn), undefined);
  });
});

test("an accepted event owned by another session blocks Main before dispatch and cannot authorize exit", async (t) => {
  zeroWindow(t);
  const stream = script();
  await withApp("s125a-foreign-", stream.stream, async ({ app }) => {
    const { host, store } = app;
    const input = {
      ...host.accept(body, id(), "ENVIRONMENT"),
      ...base(),
      dedupe_key: id(),
    };
    await host.drain();
    assert.equal(host.session.state, "IDLE");
    const before = store.all("ModelCall");
    const sends = stream.calls.length;
    const event = store.event(
      "input.accepted",
      input,
      {
        session_id: id(),
        task_id: null,
        execution_id: null,
      },
      "HOST",
    );
    store.commit([input], [event], {
      request: input.dedupe_key,
      hash: hash(JSON.stringify({ text: body, producer: "ENVIRONMENT" })),
      value: input.id,
    });
    await host.drain();
    assert.equal(host.session.state, "RECOVERY_BLOCKED");
    assert.match(
      host.session.recovery_error ?? "",
      /INPUT_CHECKPOINT_MISMATCH/,
    );
    assert.equal(stream.calls.length, sends);
    assert.deepEqual(store.all("ModelCall"), before);
    const saved = store.get<Input>("Input", input.id);
    assert.equal(saved.state, "CLAIMED");
    assert.equal(handledEnvironmentText(store, saved), undefined);
    assert.equal(searchDocument(store, event), null);
    const raw = inputMessage(store, saved);
    assert.deepEqual(select(app, [raw]).messages, [raw]);
  });
});

test("lost original CAS cannot be recovered from text in a checkpoint or a previously verified cycle", async () => {
  await withApp("s125a-corrupt-", script().stream, async ({ app, dir }) => {
    const input = app.host.accept(body, id(), "ENVIRONMENT");
    await app.host.drain();
    await app.host.compact();
    const msg = inputMessage(app.store, input);
    const file = path.join(dir, input.payload.path);
    const bytes = fs.readFileSync(file);
    try {
      fs.writeFileSync(file, "corrupted");
      assert.equal(
        readLogSource(app.store, app.store.inputAcceptedEventIDs(input.id)[0])
          .status,
        "corrupt_cas",
      );
      assert.throws(() => select(app, [msg]), /INTEGRITY|CORRUPT|digest|hash/i);
    } finally {
      fs.writeFileSync(file, bytes);
    }
  });
});
