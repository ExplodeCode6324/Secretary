import assert from "node:assert/strict";
import { contentText } from "@earendil-works/pi-ai";
import { testPostgres } from "../helpers/postgres.ts";
import { scenario, shortStream, turn, memory } from "./helpers.ts";
import {
  fixtureModel,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { retryRuntime } from "../../../src/pi_secretary/src/model-retry.ts";
import { applyInputProjection } from "../../../src/pi_secretary/src/input-projection.ts";
import { id } from "../../../src/pi_secretary/src/store.ts";
import type {
  MemoryExtractionJob,
  Context,
} from "../../../src/pi_secretary/src/contracts.ts";
testPostgres(
  "E5: failed extraction keeps original input resident; frozen evidence supports manual requeue",
  (dsn) => {
    let fail = true,
      sends = 0;
    const stream: StreamFn = (m, c, o) => {
      if (
        c.messages.some(
          (v) =>
            v.role === "system" &&
            contentText(v.content).includes("COMMITMENT_EXTRACTION:"),
        )
      ) {
        sends++;
        return replyStream(
          [{ type: "text", text: fail ? "invalid" : '{"quotes":[]}' }],
          m,
        );
      }
      return shortStream(m, c, o);
    };
    return scenario(
      dsn,
      async (app) => {
        const old = process.env.SECRETARY_RECENT_INPUT_MAX_COUNT;
        process.env.SECRETARY_RECENT_INPUT_MAX_COUNT = "0";
        try {
          await app.world!.migrate();
          let clock = Date.now();
          retryRuntime.set(app.store, {
            now: () => clock,
            wait: async () => {},
          });
          // Offset Main prompt and tool growth in #129 and #127 respectively,
          // keeping the original model capacity and extraction retry path.
          const evidence =
            "Synthetic extraction evidence " +
            "x".repeat(24_000 - 4_679 - 2_242);
          await turn(app, evidence);
          const main = app.store
            .all<Context>("Context")
            .find(
              (c) => c.capture_kind === "MODEL_REQUEST" && c.purpose === "MAIN",
            );
          const budget = main?.request_budget;
          assert(budget);
          assert.equal(budget.effective_context_window, 65_536);
          assert(budget.occupancy > 0.9 && budget.occupancy <= 1);
          await app.host.compact();
          const context = app.store.get<Context>(
            "Context",
            app.host.session.last_context_id!,
          );
          assert(
            JSON.stringify(
              applyInputProjection(
                app.store,
                memory(app),
                app.store.read(context.raw_context),
              ),
            ).includes(evidence),
          );
          const job = app.store.all<MemoryExtractionJob>(
            "MemoryExtractionJob",
          )[0];
          assert(job);
          assert.equal(sends, 1);
          for (let round = 1; round <= 3; round++) {
            const current = app.store.get<MemoryExtractionJob>(
              "MemoryExtractionJob",
              job.id,
            );
            clock = Date.parse(current.next_attempt_at!);
            await app.host.extractPending();
            assert.equal(sends, round + 1);
          }
          assert.equal(
            app.store.get<MemoryExtractionJob>("MemoryExtractionJob", job.id)
              .next_attempt_at,
            null,
          );
          assert(app.store.bytes(job.source_ref).length > 0);
          fail = false;
          app.host.retryExtractions(id());
          await app.host.extractPending();
          assert.equal(sends, 5);
          assert.equal(
            app.store.get<MemoryExtractionJob>("MemoryExtractionJob", job.id)
              .merged,
            true,
          );
        } finally {
          if (old === undefined)
            delete process.env.SECRETARY_RECENT_INPUT_MAX_COUNT;
          else process.env.SECRETARY_RECENT_INPUT_MAX_COUNT = old;
        }
      },
      stream,
      { ...fixtureModel, contextWindow: 65536 },
    );
  },
);
