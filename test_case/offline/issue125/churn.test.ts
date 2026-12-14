import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { testPostgres } from "../helpers/postgres.ts";
import {
  Script,
  create,
  promise,
  findings,
  reviews,
  deltas,
  tick,
  schedule,
} from "../issue145/helpers/wp4.ts";
import {
  countStream,
  memory,
  summaryReply,
  textReply,
  workingCycles,
} from "../issue147/helpers/regression-harness.ts";
import { id, hash } from "../../../src/pi_secretary/src/store.ts";
import { memoryItems } from "../../../src/pi_secretary/src/memory-state.ts";
import { readable } from "../../../src/pi_secretary/src/alignment-sources.ts";
import { canonicalHeader } from "../../../src/pi_secretary/src/context-projection.ts";
import type {
  AlignmentSweep,
  AlignmentJob,
  WorldAssertion,
} from "../../../src/pi_secretary/src/contracts.ts";
import type { AlignmentReads } from "../../../src/pi_secretary/src/memory-alignment-contract.ts";
import { open } from "./fixture.ts";
import { settings } from "./stages.ts";

// 4 sources per segment so even this small, fixed history must yield mid-proof.
process.env.SECRETARY_ALIGNMENT_PERIOD_SECONDS = "5";
process.env.SECRETARY_ALIGNMENT_OUTPUT_TOKENS = "960";

function counts(rows: { key: string; bytes: number }[]) {
  const seen = new Set<string>();
  let repeats = 0,
    bytes = 0,
    duplicateBytes = 0;
  for (const r of rows) {
    bytes += r.bytes;
    if (seen.has(r.key)) {
      repeats++;
      duplicateBytes += r.bytes;
    }
    seen.add(r.key);
  }
  return {
    reads: rows.length,
    distinct: seen.size,
    repeats,
    bytes,
    duplicateBytes,
  };
}
for (const change of ["stable", "world", "settings"]) {
  testPostgres(
    "forward progress and claim reads across one " + change + " boundary",
    async (dsn, t) => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue125-churn-"));
      t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
      const s = new Script();
      const ordinary = countStream({
        main: (_, n) => textReply(n === 1 ? promise : "Noted."),
        summary: () =>
          summaryReply(
            ["Track inventory", "Record delivery"].map((summary) => ({
              tier: "ACTIVE",
              summary,
              goals: [],
              constraints: [],
              decisions: [],
              open_questions: [],
              unfulfilled_commitments: [],
              task_refs: [],
              pending_owner: "MAIN",
            })),
          ),
      });
      s.ordinary = ordinary.stream;
      s.propose = (p) => create(p, promise);
      const f = await open(dir, dsn, s.stream);
      const { app, store } = f;
      try {
        await f.message("Track inventory. Record delivery.");
        const add = (ev: string, value: string) => {
          const result = app.world!.propose(
            {
              version: 1,
              batch_id: id(),
              changes: [
                {
                  intent: "ASSERT",
                  predicate: "entity.note",
                  topic: "current_context",
                  subject: "role:master",
                  value,
                  claim_kind: "DIRECT_STATEMENT",
                  source_event_ids: [ev],
                },
              ],
            },
            {
              session_id: app.host.sessionID,
              task_id: null,
              execution_id: null,
            },
          );
          assert.equal(result.status, "COMMITTED");
        };
        const notes = [
          "The lobby is blue.",
          "The east door is grey.",
          "The sign is green.",
          "The garden is open.",
        ];
        const events = [];
        for (const note of notes) events.push(await f.message(note));
        for (let n = 0; n < 3; n++) add(events[n], notes[n]);
        await app.host.compact();
        const items = () => memoryItems(store, memory(app));
        const facts = () => store.all<WorldAssertion>("WorldAssertion").length;
        const targets = items().length,
          world = facts();
        assert.equal(targets, 2);
        assert.equal(world, 3);
        const proof = workingCycles(app)[0];
        assert.equal(proof.state, "COMPLETE");
        assert.equal(memory(app).commitments?.length, 0);
        const sweeps = () => store.all<AlignmentSweep>("AlignmentSweep");
        let boundary = 0,
          adopted = 0;
        const since = performance.now();
        const due = () => Date.parse(schedule(app).next_due_at!);
        const first = due();
        let wait = 0;
        for (let n = 1; n <= 64; n++) {
          const time = due();
          assert.equal(time, first + (n - 1) * 5000);
          await tick(app, time);
          const job = reviews(app).at(-1)!;
          assert.equal(reviews(app).length, n);
          assert(
            ["COMMITTED", "NO_CHANGE"].includes(job.state),
            job.last_error ?? job.state,
          );
          const finding = findings(app)[0];
          if (!boundary && job.lane === "forward-check") {
            assert.equal(finding.state, "PENDING_FORWARD_CHECK");
            boundary = n;
            if (change === "world") add(events[3], notes[3]);
            if (change === "settings")
              await settings(f, "Use metric units in reports.");
          }
          if (!adopted && finding?.state === "ADOPTED") {
            adopted = n;
            wait = performance.now() - since;
          }
          if (
            adopted &&
            sweeps()[0].state === "COMPLETE" &&
            sweeps().length > 1 &&
            job.lane === "history"
          )
            break;
        }
        assert(boundary > 0 && adopted > boundary);
        const history = sweeps();
        assert.equal(history[0].state, "COMPLETE");
        assert.equal(history[0].hole_count, 0);
        assert(history.length > 1);
        assert.equal(findings(app).length, 1);
        assert.equal(
          deltas(app).filter((d) => d.origin === "ALIGNMENT").length,
          1,
        );
        assert.equal(memory(app).commitments?.[0].text, promise);
        assert.equal(memory(app).commitments?.length, 1);
        assert.deepEqual(workingCycles(app)[0], proof);
        const jobs = reviews(app);
        assert.equal(s.packets.length, jobs.length);
        function rows(selected: AlignmentJob[]) {
          return selected.flatMap((job) => {
            const manifest = store.read<AlignmentReads>(job.read_ref!).reads;
            assert(
              manifest.every((r) => readable(r) || r.status === "derived"),
            );
            const reads = manifest.filter(readable);
            const packet = s.packets[jobs.indexOf(job)];
            assert.equal(job.lane, packet.lane);
            assert.deepEqual(
              reads.map((r) => [r.ref!.id, r.body]),
              packet.sources.map((r) => [r.ref.id, r.body]),
            );
            return reads.map((r) => ({
              key: JSON.stringify([
                r.ref!.source,
                r.ref!.id,
                r.ref!.payload_hash,
                r.offset,
                hash(r.body!),
              ]),
              bytes: Buffer.byteLength(r.body!),
              source: r.ref!.source,
            }));
          });
        }
        const initial = jobs.filter((j) => j.sweep_id === history[0].id);
        const claims = rows(initial.filter((j) => j.lane === "claim"));
        const worldChecks = claims.filter((r) => r.source === "world");
        assert.equal(worldChecks.length, targets * world);
        const forward = counts(
          rows(
            jobs.slice(0, adopted).filter((j) => j.lane === "forward-check"),
          ),
        );
        const firstPage = rows([jobs[boundary - 1]]);
        const nextForward = jobs
          .slice(boundary)
          .find((j) => j.lane === "forward-check")!;
        const rerun = rows([nextForward]);
        assert.equal(
          forward.repeats,
          change === "stable" ? 0 : firstPage.length,
        );
        if (change !== "stable") assert.deepEqual(rerun, firstPage);
        const firstLog = rows(initial.filter((j) => j.lane === "history"));
        const wrapped = rows(
          jobs.filter(
            (j) => j.sweep_id !== history[0].id && j.lane === "history",
          ),
        );
        assert(wrapped.some((r) => firstLog.some((p) => p.key === r.key)));
        // Sample actual Main requests at both sides of the next silent tick.
        // The controlled adapter sends no new instruction or memory delta.
        const probe = async (text: string) => {
          const before = ordinary.counts.main;
          await f.message(text);
          assert.equal(ordinary.counts.main, before + 1);
          const last = ordinary.calls.filter((c) => c.role === "main").at(-1)!;
          const headers = last.messages.filter(
            (m): m is { content: string } =>
              !!m && typeof m === "object" && "secretary_memory_header" in m,
          );
          assert.equal(headers.length, 1);
          assert(headers[0].content.includes(promise));
          return headers[0].content;
        };
        const stable = canonicalHeader(memory(app));
        const activity = items().map((i) => i.last_activity_at);
        const visible = await probe("What remains?");
        await tick(app);
        assert.equal(canonicalHeader(memory(app)), stable);
        assert.deepEqual(
          items().map((i) => i.last_activity_at),
          activity,
        );
        assert.equal(await probe("What remains now?"), visible);
        assert.equal(
          deltas(app).filter((d) => d.origin === "ALIGNMENT").length,
          1,
        );
        t.diagnostic(
          JSON.stringify({
            change,
            resets: f.resets,
            headerBytes: Buffer.byteLength(visible),
            headerDigest: hash(visible),
            targets,
            world,
            after: facts(),
            worldChecks: counts(worldChecks),
            claims: counts(claims),
            sweep: counts(rows(initial)),
            boundary,
            adopted,
            forward,
            waitMS: Math.round(wait),
            sweepSteps: initial.length,
            wrapStep: jobs.length,
          }),
        );
      } finally {
        await f.server.close();
      }
    },
  );
}
