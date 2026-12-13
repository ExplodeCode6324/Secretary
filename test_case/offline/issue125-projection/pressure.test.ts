import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { contentText } from "@earendil-works/pi-ai";
import { testPostgres } from "../helpers/postgres.ts";
import { scenario } from "../issue21/helpers.ts";
import {
  countStream,
  memory,
  textReply,
  workingCycles,
} from "../issue147/helpers/regression-harness.ts";
import {
  fixtureModel,
  type AgentMessage,
} from "../../../src/pi_secretary/src/model.ts";
import type { Input } from "../../../src/pi_secretary/src/contracts.ts";
import { readSource } from "../../../src/pi_secretary/src/memory-sources.ts";
import { selectMainLogRecall } from "../../../src/pi_secretary/src/main-memory.ts";
import { SEARCH_POLICY } from "../../../src/pi_secretary/src/memory-search.ts";
import {
  type InputProjectionReceipt,
  type CoverageSnapshot,
} from "../../../src/pi_secretary/src/input-projection.ts";
import { hash, id } from "../../../src/pi_secretary/src/store.ts";

const texts = (messages: unknown[]) =>
  (messages as AgentMessage[])
    .filter((m) => m.role === "user")
    .map((m) => contentText(m.content));

testPostgres(
  "ordinary ENVIRONMENT history at 100k relieves pressure while preserving the current turn",
  async (dsn, t) => {
    const script = countStream({
      main: (_, n) => textReply("Recorded " + n + "."),
    });
    const model = { ...fixtureModel, contextWindow: 100_000 };
    await scenario(
      dsn,
      async (app, reopen) => {
        await app.world!.migrate();
        const { store, host } = app;
        const history = Array.from(
          { length: 10 },
          (_, n) => "Archive " + n + "\n" + "reference material. ".repeat(600),
        );
        const inputs: Input[] = [];
        for (const text of history) {
          const input = host.accept(text, id(), "ENVIRONMENT");
          inputs.push(input);
          await host.drain();
          assert.equal(
            host.session.state,
            "IDLE",
            host.session.recovery_error ?? "",
          );
          assert.equal(store.get<Input>("Input", input.id).state, "HANDLED");
          assert(
            texts(
              script.calls.filter((c) => c.role === "main").at(-1)!.messages,
            ).includes(text),
          );
        }
        const latest = memory(app).input_projection_ref!;
        const receipt = store.read<InputProjectionReceipt>(latest);
        const coverage = store.read<CoverageSnapshot>(receipt.coverage_ref);
        assert.equal(coverage.version, 3);
        const cycles = workingCycles(app);
        assert(cycles.filter((c) => c.state === "COMPLETE").length >= 2);
        assert(store.events("context.compacted").length >= 2);
        const seen = script.calls
          .filter((c) => c.role === "main")
          .map((c) =>
            texts(c.messages).filter((text) => history.includes(text)),
          );
        assert.equal(seen.length, 10);
        assert(!seen.at(-1)!.includes(history[0]));
        for (const [index, request] of seen.entries()) {
          assert.deepEqual(
            request,
            history.slice(0, index + 1).filter((m) => request.includes(m)),
            "each surviving original is whole, unique and in order",
          );
        }
        t.diagnostic(
          JSON.stringify({
            handled: inputs.length,
            cycles: cycles.length,
            complete: cycles.filter((c) => c.state === "COMPLETE").length,
            decisions: store.events("context.maintenance_decision").length,
            crops: store.events("context.compacted").length,
            resident: seen.map((r) => r.length),
          }),
        );
        const ids = inputs.map(
          (input) => store.inputAcceptedEventIDs(input.id)[0],
        );
        const index = app.world!.memorySearch;
        await index.catchUp();
        assert.equal(index.state, "ready");
        assert(index.indexedSequence >= receipt.considered_journal_sequence);
        const rows = await app.world!.pool.query(
          "SELECT event_id,body_hash,journal_sequence FROM mem.document WHERE event_id=ANY($1::uuid[]) ORDER BY log_sequence",
          [ids],
        );
        assert.deepEqual(
          rows.rows.map((row) => row.event_id),
          ids,
        );
        assert.deepEqual(
          rows.rows.map((row) => row.body_hash),
          inputs.map((i) => i.payload.sha256),
        );
        assert(
          Number(rows.rows[0].journal_sequence) <=
            receipt.considered_journal_sequence,
        );
        const next = await reopen();
        assert.equal(memory(next).input_projection_ref?.sha256, latest.sha256);
        const search = next.world!.memorySearch;
        await search.catchUp();
        const result = await search.search({
          query: "Archive 0",
          kinds: ["input"],
        });
        assert.equal(result.status, "ready");
        assert.deepEqual(
          result.hits.map((h) => h.event_id),
          [ids[0]],
        );
        const first = result.hits[0];
        assert.equal(first.provenance, "ENVIRONMENT");
        let reconstructed = "";
        for (let offset: number | null = 0; offset !== null;) {
          const slice = readSource(next.store, first.ref, offset, 4000);
          assert.equal(slice.body_hash, hash(history[0]));
          assert.equal(slice.provenance, "ENVIRONMENT");
          reconstructed += slice.body;
          offset = slice.next_offset ?? null;
        }
        assert.equal(reconstructed, history[0]);
        const automatic = await selectMainLogRecall(
          next.store,
          search,
          "remember Archive 0",
          "",
          [],
        );
        assert.match(automatic.text, /"provenance":"ENVIRONMENT"/);
        const call = id();
        script.script.main = (_, n) =>
          n === 11
            ? [
                {
                  type: "toolCall",
                  id: call,
                  name: "memory_read",
                  arguments: { source: "log", ref: first.ref, length: 100 },
                },
              ]
            : textReply("Rechecked.");
        next.host.accept("Read the earliest archive entry.");
        await next.host.drain();
        assert.equal(
          next.host.session.state,
          "IDLE",
          next.host.session.recovery_error ?? "",
        );
        const requests = script.calls
          .filter((c) => c.role === "main")
          .slice(10);
        assert.equal(requests.length, 2);
        assert(!JSON.stringify(requests[0].messages).includes("Archive 0"));
        const resultMessage = (requests[1].messages as AgentMessage[]).find(
          (m) => m.role === "toolResult" && m.toolCallId === call,
        );
        assert(resultMessage?.role === "toolResult" && !resultMessage.isError);
        const read = JSON.parse(contentText(resultMessage.content));
        assert.equal(read.provenance, "ENVIRONMENT");
        assert.equal(read.body_hash, first.body_hash);
        assert.equal(read.body, history[0].slice(0, 100));
        assert.equal(read.next_offset, 100);
      },
      script.stream,
      model,
    );
  },
);

testPostgres(
  "acceptance alone is invisible to PG, delivery indexes one original and policy-2 rebuild retains its actual visibility watermark",
  async (dsn) => {
    const script = countStream({ main: () => textReply("Received.") });
    await scenario(
      dsn,
      async (app) => {
        await app.world!.migrate();
        const index = app.world!.memorySearch;
        const query = "marker 1088 — Жёлтый цвет";
        const input = app.host.accept(query, id(), "ENVIRONMENT");
        await index.catchUp();
        assert.equal((await index.search({ query })).status, "no_hit");
        const accepted = app.store.inputAcceptedEventIDs(input.id)[0];
        const prior = index.indexedSequence;
        await app.host.drain();
        assert.equal(app.host.session.state, "IDLE");
        const frame = app.store.projectionFrames.find((f) =>
          f.log_records.some((e) => e.event_type === "input.handled"),
        )!;
        assert(frame.sequence > prior);
        const check = async () => {
          await index.catchUp();
          const result = await index.search({ query });
          assert.equal(result.status, "ready");
          assert.equal(result.policy, SEARCH_POLICY);
          assert.deepEqual(
            result.hits.map((h) => [h.event_id, h.provenance, h.body_hash]),
            [[accepted, "ENVIRONMENT", hash(query)]],
          );
          const row = await app.world!.pool.query(
            "SELECT journal_sequence FROM mem.document WHERE event_id=$1",
            [accepted],
          );
          assert.equal(Number(row.rows[0].journal_sequence), frame.sequence);
        };
        await check();
        await index.idle();
        await app.world!.pool.query(
          "UPDATE mem.checkpoint SET policy_version=2",
        );
        index.invalidate();
        assert.equal((await index.search({ query })).status, "rebuilding");
        await check();
      },
      script.stream,
    );
  },
);

testPostgres(
  "missing HOST original during indexing cannot grant a caught-up watermark",
  async (dsn) => {
    await scenario(
      dsn,
      async (app) => {
        await app.world!.migrate();
        const index = app.world!.memorySearch;
        const query = "old copper sample";
        const input = app.host.accept(query, id(), "ENVIRONMENT");
        await app.host.drain();
        const handled = app.store.projectionFrames.find((f) =>
          f.log_records.some((e) => e.event_type === "input.handled"),
        )!;
        const file = path.join(app.store.dir, input.payload.path);
        const bytes = fs.readFileSync(file);
        try {
          fs.unlinkSync(file);
          await index.catchUp();
          assert.equal(index.state, "unavailable");
          assert(index.indexedSequence < handled.sequence);
        } finally {
          fs.writeFileSync(file, bytes);
        }
        await index.catchUp();
        assert.equal(index.state, "ready");
        assert.equal(
          (await index.search({ query })).hits[0].event_id,
          app.store.inputAcceptedEventIDs(input.id)[0],
        );
      },
      countStream({ main: () => textReply("Received.") }).stream,
      { ...fixtureModel, contextWindow: 100_000 },
    );
  },
);
