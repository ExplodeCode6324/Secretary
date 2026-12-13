import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { contentText } from "@earendil-works/pi-ai";
import { testPostgres } from "../helpers/postgres.ts";
import { memory } from "../issue147/helpers/regression-harness.ts";
import {
  fixtureStream,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import type { Input } from "../../../src/pi_secretary/src/contracts.ts";
import { id } from "../../../src/pi_secretary/src/store.ts";
import { open, iso, type Fixture } from "./fixture.ts";

testPostgres(
  "a late TIMER cannot close a partial commitment or reopen it after completion",
  async (dsn, t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue125-event-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    let f: Fixture;
    const commitment = () => memory(f.app).commitments?.[0];
    const denied: string[] = [];
    const stream: StreamFn = (m, c, o) => {
      const latest = c.messages
        .filter((x) => !("secretary_turn_context" in x))
        .at(-1)!;
      if (latest.role === "toolResult") {
        if (
          contentText(latest.content).includes(
            "MEMORY_SOURCE_NOT_AUTHORITATIVE",
          )
        )
          denied.push(latest.toolCallId);
        return replyStream([{ type: "text", text: "Checked." }], m);
      }
      const input = f.store
        .all<Input>("Input")
        .find((i) => i.state === "CLAIMED");
      if (!input) return fixtureStream(m, c, o);
      const current = commitment();
      const text = f.store.bytes(input.payload).toString();
      const timer = input.producer === "TIMER";
      const change = !current
        ? "create"
        : current.state === "COMPLETED"
          ? "reopen"
          : text.includes("first part")
            ? "partial"
            : "complete";
      return replyStream(
        [
          {
            type: "toolCall",
            id: id(),
            name: "memory_update",
            arguments: {
              target_kind: "commitment",
              target_revision: current?.revision ?? 0,
              ...(current ? { target_id: current.id } : { text }),
              change,
              obligation_scope: "both parts",
              interpretation: "Check both parts",
              ...(change === "partial"
                ? { residual_scope: "second part" }
                : {}),
              source_event_ids: f.store.inputAcceptedEventIDs(input.id),
              source_quote: timer ? "both parts" : text,
            },
          },
        ],
        m,
      );
    };
    f = await open(dir, dsn, stream);
    try {
      const ev = await f.message("prepare both parts");
      const first = commitment()!;
      assert.equal(first.state, "OPEN");
      const { app, store, clock } = f;
      const start = clock.time;
      for (const i of [1, 2])
        app.host.wakeups.schedule(
          id(),
          { note: "check both parts", at: iso(start + 1000 * i) },
          [ev],
        );
      const partial = await f.message("first part is done; second remains");
      const residual = commitment()!;
      assert.equal(residual.id, first.id);
      assert.equal(
        residual.last_activity_at,
        store.eventById(partial)!.occurred_at,
      );
      assert.equal(residual.progress, "PARTIAL");
      assert.equal(residual.residual_scope, "second part");
      clock.time = start + 1500;
      await f.pump();
      assert.deepEqual(commitment(), residual);
      const complete = await f.message("both parts done");
      const done = commitment()!;
      assert.equal(done.id, first.id);
      assert.equal(done.state, "COMPLETED");
      assert.equal(
        done.last_activity_at,
        store.eventById(complete)!.occurred_at,
      );
      clock.time = start + 2500;
      await f.pump();
      assert.deepEqual(commitment(), done);
      assert.equal(new Set(denied).size, 2);
      assert.equal(store.all("MemoryDeltaReceipt").length, 3);
      assert.equal(store.all("CompactionJob").length, 0);
    } finally {
      await f.server.close();
    }
  },
);
