import test from "node:test";
import assert from "node:assert/strict";
import { contentText } from "@earendil-works/pi-ai";
import type {
  CompactionJob,
  WorkItem,
} from "../../../src/pi_secretary/src/contracts.ts";
import type { SummaryCandidate } from "../../../src/pi_secretary/src/summary.ts";
import type { AgentMessage } from "../../../src/pi_secretary/src/model.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import {
  advanceRetryClock,
  countStream,
  itemCandidate,
  memory,
  summaryReply,
  textReply,
  withApp,
} from "../issue147/helpers/regression-harness.ts";
import { input } from "./helpers/wp4.ts";

process.env.SECRETARY_MEMORY_UPDATE_TURNS = "1000";
process.env.SECRETARY_MEMORY_UPDATE_SECONDS = "3600";

test("a scoped carry survives a failed publication and restart without becoming a proposal", async () => {
  const calls = countStream({ main: () => textReply("Recorded.") });
  await withApp("issue145-carry-", calls.stream, async (f) => {
    const { app } = f;
    const event = await input(
      app,
      "Hold the proof and the inventory until I confirm.",
    );
    await app.host.compact();
    const source = app.store.eventById(event)!;
    const scoped = (summary: string) =>
      itemCandidate({
        item_id: id(),
        revision: 2,
        state: "OPEN",
        summary,
        obligation_scope: summary,
        progress: "WAITING",
        residual_scope: "Wait for notice.",
        source_refs: [source.payload],
        source_event_ids: [event],
        last_source_sequence: source.sequence,
        last_activity_at: source.occurred_at,
        semantic_at: source.occurred_at,
      });
    const held = scoped("Proof"),
      changed = scoped("Inventory"),
      other = itemCandidate({
        item_id: id(),
        summary: "Work log",
        source_refs: [source.payload],
      });
    const rule = "Use blue labels.";
    await input(app, "Inventory. " + rule);
    app.store.commit([revise(memory(app), { items: [held, changed, other] })]);
    let sawCarry = false;
    calls.script.summary = ({ messages }) => {
      const message = (messages as AgentMessage[]).at(-1)!;
      assert.equal(message.role, "user");
      const packet = JSON.parse(contentText(message.content));
      const previous: WorkItem[] = packet.previous_items;
      if (packet.source_chunk === "[]") {
        assert.deepEqual(
          previous.find((i) => i.item_id === held.item_id),
          held,
        );
        assert.deepEqual(
          previous.find((i) => i.item_id === changed.item_id)!.constraints,
          [rule],
        );
        sawCarry = true;
        return summaryReply([other]);
      }
      return textReply(
        JSON.stringify({
          items: [
            {
              ...changed,
              summary: "Blue inventory labels",
              constraints: [rule],
            },
            other,
          ],
          constraint_additions: [
            { item_id: changed.item_id, constraint: rule, source_quote: rule },
          ],
        }),
      );
    };
    const commit = app.store.commit.bind(app.store);
    let armed = true;
    app.store.commit = (...args) => {
      const result = commit(...args);
      if (
        armed &&
        args[0].some(
          (r) =>
            r.record_type === "CompactionJob" &&
            (r as CompactionJob).final_candidate_ref,
        )
      ) {
        armed = false;
        throw Error("CARRY_AFTER_CHECKPOINT");
      }
      return result;
    };
    await app.host.compact();
    const job = app.store.all<CompactionJob>("CompactionJob").at(-1)!;
    assert.match(job.validation_errors.at(-1)!, /CARRY_AFTER_CHECKPOINT/);
    assert.ok(sawCarry);
    assert.equal(job.state, "FAILED");
    const candidate = app.store.read<SummaryCandidate>(
      job.final_candidate_ref!,
    );
    assert.deepEqual(
      candidate.items.find((i) => i.item_id === held.item_id),
      held,
    );
    const n = calls.counts.summary;
    const reopened = await f.restart();
    await advanceRetryClock(reopened, 600);
    await reopened.host.compact(false);
    const done = reopened.store.get<CompactionJob>("CompactionJob", job.id);
    assert.equal(done.state, "COMMITTED", done.validation_errors.join(" "));
    assert.deepEqual(done.final_candidate_ref, job.final_candidate_ref);
    assert.equal(calls.counts.summary, n);
    const results = memory(reopened).items;
    assert.deepEqual(
      results.find((i) => i.item_id === held.item_id),
      held,
    );
    const updated = results.find((i) => i.item_id === changed.item_id)!;
    assert.equal(updated.revision, 3);
    assert.deepEqual(updated.constraints, [rule]);
    assert.equal(updated.summary, "Blue inventory labels");
    const published = reopened.store.read<{ proposed_items: WorkItem[] }>(
      done.candidate_ref!,
    );
    assert.deepEqual(
      published.proposed_items.map((i) => i.item_id),
      [other.item_id, changed.item_id],
    );
  });
});
