import assert from "node:assert/strict";
import { testPostgres } from "../helpers/postgres.ts";
import { scenario } from "../issue21/helpers.ts";
import {
  countStream,
  textReply,
  extractionReply,
  memory,
  cycles,
  jobs,
} from "../issue147/helpers/regression-harness.ts";
import {
  Script,
  create,
  input,
  rule,
  until,
  findings,
  at,
} from "./helpers/wp4.ts";
import { alignmentDiagnostics } from "../../../src/pi_secretary/src/alignment-diagnostics.ts";
import { unprocessedMessages } from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import type { AgentMessage } from "../../../src/pi_secretary/src/model.ts";

testPostgres(
  "published alignment, summary, complete processing and SQL search advance independently through a retry and restart",
  async (dsn) => {
    process.env.SECRETARY_ALIGNMENT_PERIOD_SECONDS = "5";
    process.env.SECRETARY_MEMORY_UPDATE_SECONDS = "86400";
    let fail = true;
    const s = new Script();
    s.propose = (p) => create(p);
    s.ordinary = countStream({
      main: () => textReply("Noted"),
      extraction: () => (fail ? textReply("invalid") : extractionReply([])),
    }).stream;
    await scenario(
      dsn,
      async (app, reopen) => {
        const { store, host } = app;
        const state = () =>
          alignmentDiagnostics(app, new URLSearchParams(), () => null).coverage;
        const search = app.world!.memorySearch;
        await input(app, rule);
        const raw = store.events("main.message").at(-1)!;
        const reply = store.read<AgentMessage>(raw.payload);
        await host.compact();
        const end = memory(app).covered_event_sequence!;
        assert(end > 0);
        assert.equal(state().alignment, null);
        assert.equal(state().summary_covered_event_sequence, String(end));
        assert.equal(state().processing.sequence, null);
        assert.equal(cycles(app)[0].proof_ref, null);
        const first = search.indexedSequence;
        await until(app, () => findings(app)[0]?.state === "ADOPTED");
        await search.catchUp();
        assert.equal(search.state, "ready");
        assert(search.indexedSequence > first);
        const coverage = state();
        assert(coverage.alignment);
        assert.equal(coverage.summary_covered_event_sequence, String(end));
        assert.equal(coverage.processing.sequence, null);
        assert.equal(
          coverage.index.indexed_journal_sequence,
          String(store.sequence),
        );
        assert.deepEqual(
          store.completedMaintenanceForSource(host.sessionID, raw.event_id),
          [],
        );
        assert(unprocessedMessages(store, host.sessionID, [reply]).has(reply));
        const retry = Date.parse(jobs(app)[0].next_attempt_at!);
        fail = false;
        at(app, retry);
        await host.extractPending();
        assert.equal(state().processing.sequence, String(end));
        assert.deepEqual(state().alignment, coverage.alignment);
        assert.equal(
          state().index.indexed_journal_sequence,
          coverage.index.indexed_journal_sequence,
        );
        assert(search.indexedSequence < store.sequence);
        assert.equal(
          store.completedMaintenanceForSource(host.sessionID, raw.event_id)
            .length,
          1,
        );
        assert(!unprocessedMessages(store, host.sessionID, [reply]).has(reply));
        const order = s.order.length;
        const restored = await reopen();
        await restored.world!.memorySearch.catchUp();
        const final = alignmentDiagnostics(
          restored,
          new URLSearchParams(),
          () => null,
        ).coverage;
        assert.equal(
          final.index.indexed_journal_sequence,
          String(restored.store.sequence),
        );
        assert.deepEqual(final.alignment, coverage.alignment);
        assert.equal(final.summary_covered_event_sequence, String(end));
        assert.equal(final.processing.sequence, String(end));
        assert.equal(s.order.length, order);
      },
      s.stream,
    );
  },
);
