import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCompaction,
  workingMemoryMessage,
} from "../../../src/pi_secretary/src/context-projection.ts";
import { historicalMasterText } from "../../../src/pi_secretary/src/historical-inputs.ts";
import type {
  Input,
  ObjectRef,
  SettingsApplication,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  applyInputProjection,
  inputMessage,
  selectInputProjection,
  type InputProjectionReceipt,
  type CoverageSnapshot,
} from "../../../src/pi_secretary/src/input-projection.ts";
import {
  completedProofs,
  cycleManifest,
  type CycleProof,
} from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import {
  fixtureModel,
  type AgentMessage,
} from "../../../src/pi_secretary/src/model.ts";
import {
  hash,
  id,
  revise,
  shapeDefinition,
} from "../../../src/pi_secretary/src/store.ts";
import {
  countStream,
  cycles,
  memory,
  textReply,
  withApp,
  advanceRetryClock,
  extractionReply,
} from "../issue147/helpers/regression-harness.ts";
import { apply, scenario } from "../issue28/helpers.ts";
import { testPostgres } from "../helpers/postgres.ts";

const text = "Archive clipping. " + "Five blue parcels. ".repeat(700);
const makeScript = () =>
  countStream({ main: (_, n) => textReply("Received " + n + ".") });
test("frozen v1/v2 snapshots stay MASTER-only on restart and throughout a mixed v3 ancestry", async () => {
  const script = makeScript();
  await withApp("s125a-replay-", script.stream, async (f) => {
    const { store, host } = f.app;
    const master = host.accept("Historical Master goal");
    const hostText = host.accept(text, id(), "ENVIRONMENT");
    await host.drain();
    await host.compact();
    assert.equal(cycles(f.app)[0].state, "COMPLETE");
    const raw = [master, hostText].map((i) => inputMessage(store, i));
    const view = () => applyInputProjection(f.app.store, memory(f.app), raw);
    const publish = (ref: ObjectRef) =>
      f.app.store.commit([
        revise(memory(f.app), { input_projection_ref: ref }),
      ]);
    const legacy = (version: 1 | 2, prev?: ObjectRef, kept: string[] = []) => {
      const s = f.app.store;
      const snapshot: CoverageSnapshot = {
        version,
        session_id: host.sessionID,
        journal_sequence: s.sequence,
        journal_digest: s.digest,
        ...(version === 2
          ? { cycle_proof_refs: completedProofs(s, host.sessionID) }
          : {}),
      };
      const value: InputProjectionReceipt = {
        version,
        session_id: host.sessionID,
        policy_id: hash("prior policy " + version),
        considered_journal_sequence: s.sequence,
        coverage_ref: s.put(snapshot),
        window_input_ids: kept,
        ...(version === 2 ? { previous_receipt_ref: prev ?? null } : {}),
      };
      const ref = s.put(value);
      publish(ref);
      return ref;
    };
    const v1 = legacy(1);
    assert.deepEqual(view(), [raw[1]]);
    legacy(2, v1, [master.id]);
    await f.restart();
    assert.deepEqual(
      view(),
      [raw[1]],
      "v2 proof includes HOST but the old rule never considered it",
    );
    const s = f.app.store;
    const prior = memory(f.app);
    const select = (searchReady: boolean, protectedFromIndex: number) =>
      selectInputProjection({
        store: s,
        consciousness: prior,
        messages: raw,
        model: fixtureModel,
        protectedFromIndex,
        searchReady,
      });
    const offline = select(false, 2);
    assert.deepEqual(offline.messages, [raw[1]]);
    assert.equal(
      offline.receiptRef?.sha256,
      prior.input_projection_ref!.sha256,
    );
    const protectedView = select(true, 1);
    assert.deepEqual(protectedView.messages, [raw[1]]);
    const selected = select(true, 2);
    assert.deepEqual(selected.messages, []);
    const receipt = s.read<InputProjectionReceipt>(selected.receiptRef!);
    const snapshot = s.read<CoverageSnapshot>(receipt.coverage_ref);
    assert.equal(receipt.version, 2);
    assert.equal(
      receipt.previous_receipt_ref?.sha256,
      prior.input_projection_ref!.sha256,
    );
    assert.equal(snapshot.version, 3);
    assert.deepEqual(snapshot.environment_input_ids, [hostText.id]);
    const replay = (value: InputProjectionReceipt) =>
      applyInputProjection(
        s,
        { ...prior, input_projection_ref: s.put(value) },
        raw,
      );
    const { previous_receipt_ref: _parent, ...common } = receipt;
    assert.throws(
      () => replay({ ...common, version: 1 }),
      /INPUT_PROJECTION_SOURCE_MISMATCH/,
    );
    assert.throws(
      () =>
        replay({
          ...receipt,
          considered_journal_sequence: snapshot.journal_sequence + 1,
        }),
      /INPUT_PROJECTION_SOURCE_MISMATCH/,
    );
    const change = (patch: Partial<CoverageSnapshot>) =>
      replay({ ...receipt, coverage_ref: s.put({ ...snapshot, ...patch }) });
    assert.throws(
      () =>
        shapeDefinition("InputCoverageSnapshot", { ...snapshot, version: 2 }),
      /INVALID_InputCoverageSnapshot/,
    );
    assert.throws(
      () =>
        shapeDefinition("InputCoverageSnapshot", {
          ...snapshot,
          environment_input_ids: [],
        }),
      /INVALID_InputCoverageSnapshot/,
    );
    assert.deepEqual(
      change({ cycle_proof_refs: [] }),
      [raw[1]],
      "an allowlist cannot stand in for a complete proof",
    );
    assert.deepEqual(change({ environment_input_ids: [id()] }), [raw[1]]);
    assert.throws(
      () => change({ session_id: id() }),
      /INPUT_PROJECTION_SOURCE_MISMATCH/,
    );
    const proof = s.read<CycleProof>(snapshot.cycle_proof_refs![0]);
    assert.throws(
      () => change({ cycle_proof_refs: [s.put({ ...proof, cycle_id: id() })] }),
      /MAINTENANCE_PROOF_UNPUBLISHED/,
    );
    assert.throws(
      () =>
        change({
          cycle_proof_refs: [
            s.put({ ...proof, journal_sequence: s.sequence + 1 }),
          ],
        }),
      /MAINTENANCE_PROOF_BOUNDARY/,
    );
    assert.throws(
      () =>
        replay({ ...receipt, previous_receipt_ref: protectedView.receiptRef }),
      /INPUT_PROJECTION_ANCESTRY_UNPUBLISHED/,
    );
    publish(selected.receiptRef!);
    assert.deepEqual(view(), []);
    legacy(2, selected.receiptRef, [master.id, hostText.id]);
    await f.restart();
    assert.deepEqual(
      view(),
      [],
      "a v2 child cannot resurrect the verified exits",
    );
    assert.equal(f.app.store.bytes(hostText.payload).toString(), text);
  });
});

test("a failed required extraction keeps the whole ordinary HOST input until merge and publication", async () => {
  const script = makeScript();
  script.script.extraction = () => textReply("invalid");
  await withApp("s125a-unmerged-", script.stream, async (f) => {
    const { host, store } = f.app;
    const input = host.accept(text, id(), "ENVIRONMENT");
    await host.drain();
    await host.compact();
    const messages = [inputMessage(store, input)];
    const select = () =>
      selectInputProjection({
        store,
        consciousness: memory(f.app),
        messages,
        model: fixtureModel,
        protectedFromIndex: 1,
        searchReady: true,
      });
    assert.notEqual(cycles(f.app)[0].state, "COMPLETE");
    assert.deepEqual(select().messages, messages);
    assert.equal(cycles(f.app)[0].proof_ref, null);
    script.script.extraction = () => extractionReply([]);
    await advanceRetryClock(f.app, 600);
    await host.extractPending();
    assert.equal(cycles(f.app)[0].state, "COMPLETE");
    assert.deepEqual(select().messages, []);
  });
});

testPostgres(
  "Settings retains the pending raw source until its published cycle, then preserves that exit across recovery",
  async (dsn) => {
    const script = makeScript();
    await scenario(
      dsn,
      async (app, reopen) => {
        await app.world!.migrate();
        const input = app.host.accept(
          "Host note: future work is only an example.",
          id(),
          "ENVIRONMENT",
        );
        await app.host.drain();
        const raw = inputMessage(app.store, input);
        const first = await apply(app);
        const firstCycle = cycles(app).find((c) => c.owner_id === first.id)!;
        assert.equal(firstCycle.state, "COMPLETE", firstCycle.reason ?? "");
        const manifest = cycleManifest(app.store, firstCycle);
        const source = manifest.sources.find(
          (s) => s.message_ref.sha256 === hash(JSON.stringify(raw)),
        )!;
        assert.equal(source.extraction_key, null);
        assert.match(source.id, /^[a-f0-9]{64}:[1-9]/);
        assert.deepEqual(
          app.store.read<{ anchors: unknown[] }>(first.source_ref!).anchors,
          [],
        );
        assert.deepEqual(applyInputProjection(app.store, memory(app), [raw]), [
          raw,
        ]);
        assert(
          app.host
            .previewContext()
            .some((m) => m.role === "user" && m.content === raw.content),
        );
        const after = await reopen();
        const second = await apply(after);
        const proof = after.store.read<InputProjectionReceipt>(
          second.input_projection_ref!,
        );
        assert.equal(
          proof.previous_receipt_ref?.sha256,
          first.input_projection_ref?.sha256,
        );
        const snapshot = after.store.read<CoverageSnapshot>(proof.coverage_ref);
        assert.equal(snapshot.version, 3);
        assert(
          snapshot.cycle_proof_refs!.some(
            (ref) => ref.sha256 === firstCycle.proof_ref!.sha256,
          ),
        );
        assert.equal(
          proof.considered_journal_sequence,
          snapshot.journal_sequence,
        );
        assert(
          after.world!.memorySearch.indexedSequence >=
            proof.considered_journal_sequence,
        );
        assert(
          !after.host
            .previewContext()
            .some((m) => m.role === "user" && m.content === raw.content),
        );
        const last = await reopen();
        assert.equal(
          last.store.get<SettingsApplication>("SettingsApplication", second.id)
            .state,
          "APPLIED",
        );
        assert.deepEqual(
          applyInputProjection(last.store, memory(last), [raw]),
          [],
        );
        assert.equal(
          last.store.get<Input>("Input", input.id).producer,
          "ENVIRONMENT",
        );
        assert.equal(last.store.bytes(input.payload).toString(), raw.content);
      },
      script.stream,
    );
  },
);

testPostgres(
  "a HOST payload byte-equal to a historical Master wrapper has no wrapper authority",
  async (dsn) => {
    await scenario(
      dsn,
      async (app, reopen) => {
        await app.world!.migrate();
        const body = historicalMasterText([]);
        const input = app.host.accept(body, id(), "ENVIRONMENT");
        await app.host.drain();
        const applied = await apply(app);
        const exact = inputMessage(app.store, input);
        const source = app.store.read<
          import("../../../src/pi_secretary/src/settings-memory.ts").SettingsSource
        >(applied.source_ref!);
        assert(source.retained_ref);
        const untagged: AgentMessage = {
          role: "user",
          content: body,
          timestamp: exact.timestamp,
        };
        const pending = selectInputProjection({
          store: app.store,
          consciousness: memory(app),
          messages: [untagged],
          model: fixtureModel,
          protectedFromIndex: 1,
          searchReady: true,
          pending: { id: applied.id, source },
        });
        assert.deepEqual(pending.messages, [untagged]);
        const check = (view: ReturnType<typeof app.host.previewContext>) =>
          assert(
            view.some((m) => JSON.stringify(m) === JSON.stringify(exact)),
            "keep the tagged raw occurrence until a published proof authorizes an exit",
          );
        check(app.host.previewContext());
        const after = await reopen();
        check(after.host.previewContext());
      },
      makeScript().stream,
    );
  },
);

testPostgres(
  "a lagging real index pins covered originals and crop respects the recent window and a straddling tool group",
  async (dsn, t) => {
    const previous = process.env.SECRETARY_RECENT_INPUT_MAX_COUNT;
    process.env.SECRETARY_RECENT_INPUT_MAX_COUNT = "1";
    t.after(() => {
      if (previous === undefined)
        delete process.env.SECRETARY_RECENT_INPUT_MAX_COUNT;
      else process.env.SECRETARY_RECENT_INPUT_MAX_COUNT = previous;
    });
    await scenario(
      dsn,
      async (app) => {
        await app.world!.migrate();
        const { store, host } = app;
        const early = host.accept("First clipping", id(), "ENVIRONMENT");
        const recent = host.accept("Last clipping", id(), "ENVIRONMENT");
        await host.drain();
        await host.compact();
        const views = [early, recent].map((input) =>
          inputMessage(store, input),
        );
        const selected = selectInputProjection({
          store,
          consciousness: memory(app),
          messages: views,
          model: fixtureModel,
          protectedFromIndex: 2,
          searchReady: true,
        });
        assert.deepEqual(selected.messages, [views[1]]);
        const assistant = store
          .events("main.message")
          .map((e) => store.read<AgentMessage>(e.payload))
          .find((m) => m.role === "assistant")!;
        const call = id();
        const messages: AgentMessage[] = [
          views[0],
          {
            ...assistant,
            stopReason: "toolUse",
            content: [
              {
                type: "toolCall",
                name: "memory_read",
                id: call,
                arguments: { source: "log" },
              },
            ],
          },
          views[1],
          {
            role: "toolResult",
            toolName: "memory_read",
            toolCallId: call,
            content: [{ type: "text", text: "response ".repeat(6600) }],
            timestamp: Date.now(),
            isError: false,
          },
        ];
        const index = app.world!.memorySearch;
        await index.catchUp();
        store.commit([], [store.event("test.watermark", {})]);
        assert.equal(index.state, "ready");
        assert(index.indexedSequence < store.sequence);
        const before = memory(app).input_projection_ref;
        // A frozen cut across a tool group or an interleaved input is
        // invalid even with a current index. Neither may publish an exit.
        assert.throws(
          () => host["crop"](messages, 3),
          /PROMPT_CHECKPOINT_MISMATCH/,
        );
        assert.throws(
          () => host["crop"](messages, messages.length),
          /PROMPT_CHECKPOINT_MISMATCH: tool boundary/,
        );
        assert.deepEqual(memory(app).input_projection_ref, before);
        const complete = [views[0], views[1], messages[1], messages[3]];
        const pinned = host["crop"](complete, complete.length);
        assert.deepEqual(memory(app).input_projection_ref, before);
        assert(pinned.includes(views[0]));
        await index.catchUp();
        // With a valid active boundary the recent input and its entire
        // tool group must survive even when the group exceeds the target.
        const header = workingMemoryMessage(memory(app), store);
        const candidate = buildCompaction({
          store,
          sessionID: host.sessionID,
          consciousness: memory(app),
          messages: complete,
          model: host.model,
          protectedFromIndex: 1,
          layout: { header, protectedFromIndex: 1 },
          searchReady:
            index.state === "ready" && index.indexedSequence >= store.sequence,
        });
        assert(candidate?.inputProjectionRef);
        assert.deepEqual(candidate.projected, [header, ...complete.slice(1)]);
        assert.equal(candidate.targetReached, false);
        const receipt = store.read<InputProjectionReceipt>(
          candidate.inputProjectionRef,
        );
        assert(receipt.window_input_ids.includes(recent.id));
        assert(!receipt.window_input_ids.includes(early.id));
        // Idle publication has no protected input. The oversized group is
        // still unprocessed, so it consumes the entire optional input window.
        const result = host["crop"](complete, complete.length);
        assert(memory(app).input_projection_ref);
        assert.deepEqual(result.slice(0, -1), complete.slice(2));
        assert("secretary_memory_header" in result.at(-1)!);
      },
      makeScript().stream,
      { ...fixtureModel, contextWindow: 100000 },
    );
  },
);
