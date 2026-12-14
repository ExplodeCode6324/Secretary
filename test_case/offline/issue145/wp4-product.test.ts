import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {
  budgetConfig,
  requestBudget,
} from "../../../src/pi_secretary/src/budget.ts";
import { App } from "../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  type AgentMessage,
} from "../../../src/pi_secretary/src/model.ts";
import type {
  AlignmentSweep,
  Input,
  MemoryItemState,
  AuthorizationRequest,
  TaskPlan,
  UserInstructions,
  WorldAssertion,
} from "../../../src/pi_secretary/src/contracts.ts";
import { canonicalHeader } from "../../../src/pi_secretary/src/context-projection.ts";
import { alignmentPublication } from "../../../src/pi_secretary/src/memory-alignment-frame.ts";
import {
  completedProofs,
  proofSources,
  unprocessedMessages,
} from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import {
  cycles,
  jobs,
  memory,
  countStream,
  textReply,
  itemCandidate,
} from "../issue147/helpers/regression-harness.ts";
import {
  Script,
  fixture,
  tick,
  until,
  input,
  schedule,
  reviews,
  deltas,
  findings,
  create,
  promise,
  rule,
} from "./helpers/wp4.ts";
process.env.SECRETARY_ALIGNMENT_PERIOD_SECONDS = "10";
process.env.SECRETARY_MEMORY_UPDATE_SECONDS = "3600";

test("default pump repairs an actual final MODEL promise omitted by a complete ordinary cycle exactly once", () =>
  fixture(async (app, s) => {
    s.ordinary = countStream({ main: () => textReply(promise) }).stream;
    s.propose = (p) => create(p, promise);
    const { store, host } = app;
    await input(app, "Please review the inventory.");
    await host.compact();
    const event = store.events("main.message").at(-1)!;
    assert.equal(cycles(app)[0].state, "COMPLETE");
    assert.equal(jobs(app).at(-1)?.merged, true);
    assert.equal(memory(app).commitments?.length, 0);
    const ordinary = () => [
      jobs(app),
      cycles(app),
      store.completedMaintenanceForSource(host.sessionID, event.event_id),
      memory(app).covered_event_sequence,
    ];
    const before = ordinary();
    await until(app, () => findings(app)[0]?.state === "ADOPTED");
    const f = findings(app)[0];
    assert.equal(f.provenance, "MODEL");
    assert.equal(f.source_refs[0].id, event.event_id);
    assert(
      s.packets.some((p) =>
        p.sources.some(
          (v) =>
            v.provenance === "MODEL" &&
            v.body === promise &&
            v.event_type === "main.message",
        ),
      ),
    );
    const [c] = memory(app).commitments!;
    assert.equal(c.text, promise);
    assert.equal(c.state, "OPEN");
    assert.equal(c.last_activity_at, event.occurred_at);
    assert.equal(c.id, f.target_id);
    const header = canonicalHeader(memory(app));
    assert(header.includes(promise));
    const gen = store.all<AlignmentSweep>("AlignmentSweep").at(-1)!.generation;
    await until(app, () =>
      store
        .all<AlignmentSweep>("AlignmentSweep")
        .some((r) => r.generation > gen && r.state === "COMPLETE"),
    );
    assert.equal(canonicalHeader(memory(app)), header);
    assert.equal(deltas(app).length, 1);
    assert.equal(deltas(app)[0].actor, "HOST");
    assert.equal(deltas(app)[0].origin, "ALIGNMENT");
    assert.deepEqual(ordinary(), before);
  }));

test("real World admission retains a separate operation and feeds subsequent typed claim checks", () =>
  fixture(async (app, s) => {
    const q = "I prefer green tea.";
    s.propose = (p) =>
      p.sources
        .filter(
          (v) =>
            v.provenance === "MASTER" && v.body === q && v.ref.source === "log",
        )
        .map((v) => ({
          target_kind: "world",
          source_id: v.key,
          scope: "tea",
          change: "world",
          quote: q,
          reason: "statement",
          world_change: {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "preference.statement",
            value: q,
            claim_kind: "DIRECT_STATEMENT",
          },
        }));
    await input(app, q);
    await until(app, () => findings(app)[0]?.state === "ADOPTED");
    assert(findings(app)[0].world_receipt_ref);
    await until(app, () =>
      s.packets.some((p) =>
        p.sources.some((v) => v.ref.source === "world" && v.body === q),
      ),
    );
    assert.equal(
      app.store
        .all<WorldAssertion>("WorldAssertion")
        .filter((f) => f.value === q).length,
      1,
    );
    assert.equal(deltas(app).length, 0);
  }));

test("last-moment post-U keep after forward candidate save extends the check before cancellation", () =>
  fixture(async (app, s) => {
    const { store, host } = app;
    const cancel = "Cancel the audit.",
      keep = "Keep the audit open.";
    const origin = await input(app, "Prepare audit");
    await input(app, cancel);
    const saved = itemCandidate({
      item_id: id(),
      summary: "Prepare audit",
      source_refs: [store.eventById(origin)!.payload],
      source_event_ids: [origin],
      obligation_scope: "audit",
      state: "OPEN",
      revision: 1,
    });
    store.commit([revise(memory(app), { items: [saved] })]);
    s.propose = (p) =>
      p.sources
        .filter((v) => v.body === cancel)
        .map((v) => ({
          target_kind: "item",
          target_id: saved.item_id,
          target_revision: 1,
          change: "cancel",
          scope: "audit",
          source_id: v.key,
          quote: cancel,
          reason: "cancel",
        }));
    s.verdict = (v) => (v.body === keep ? "superseded" : "clear");
    await until(app, () => findings(app).length === 1);
    const commit = store.commit.bind(store);
    let tail = "";
    store.commit = (...args) => {
      commit(...args);
      if (
        !tail &&
        args[0].some(
          (r) =>
            r.record_type === "AlignmentJob" &&
            r.lane === "forward-check" &&
            r.candidate_ref,
        )
      ) {
        tail = host.accept(keep).id;
      }
    };
    await until(app, () => !!tail);
    store.commit = commit;
    assert(tail);
    assert.equal(findings(app)[0].state, "PENDING_FORWARD_CHECK");
    assert.equal(deltas(app).length, 0);
    await until(app, () => findings(app)[0].state === "SUPERSEDED");
    assert.equal(store.get<Input>("Input", tail).state, "HANDLED");
    const forward = s.packets
      .filter((p) => p.proposal)
      .flatMap((p) => p.sources.map((v) => v.body));
    assert.equal(
      forward.filter((x) => x === cancel).length,
      1,
      "reuse verified prefix",
    );
    assert(forward.includes(keep));
    assert.equal(deltas(app).length, 0);
    assert.equal(memory(app).items[0].state, "OPEN");
  }));

for (const mode of ["saved", "validated", "prepared", "published"]) {
  test(
    "SIGKILL " +
      mode +
      " replays the same forward job with one atomic delta, no new call or raw exit",
    async (t) => {
      // The crash worker uses the same 73,728 window. Account for the
      // published 1,712-unit header at the ordinary boundary in both processes.
      const previous = process.env.SECRETARY_COMPACTION_THRESHOLD;
      t.after(() => {
        if (previous === undefined)
          delete process.env.SECRETARY_COMPACTION_THRESHOLD;
        else process.env.SECRETARY_COMPACTION_THRESHOLD = previous;
      });
      process.env.SECRETARY_COMPACTION_THRESHOLD = String(0.6 + 1_712 / 61_849);
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue145-wp4-kill-"));
      const s = new Script();
      s.propose = (p) => create(p);
      const open = () =>
        App.open(dir, { model: fixtureModel, stream: s.stream });
      let app = await open();
      try {
        await input(app, rule);
        await tick(app);
        assert.equal(findings(app)[0]?.state, "PENDING_FORWARD_CHECK");
        const first = schedule(app);
        const ms = Date.parse(first.next_due_at!);
        const epoch = app.store.epoch;
        await app.close();
        const child = spawnSync(
          process.execPath,
          [
            "--import",
            "tsx",
            fileURLToPath(new URL("./helpers/wp4-worker.ts", import.meta.url)),
            dir,
            mode,
          ],
          { timeout: 30000, encoding: "utf8" },
        );
        assert.equal(child.signal, "SIGKILL", child.stderr);
        assert.notEqual(process.pid, child.pid);
        app = await open();
        const { host, store } = app;
        assert(store.epoch > epoch + 1);
        const old = reviews(app).at(-1)!;
        assert.equal(old.lane, "forward-check");
        const done = mode === "published";
        assert.equal(deltas(app).length, Number(done));
        assert.equal(memory(app).items.length, Number(done));
        assert.equal(!!old.candidate_ref, mode !== "saved");
        const before = s.order.length;
        await tick(app, ms);
        await tick(app, ms);
        assert.equal(s.order.length, before);
        const budget = requestBudget(host.model, host.previewContext());
        assert.equal(budget.usable_input_tokens, 61_849);
        assert(
          budget.occupancy >= 0.6 && budget.occupancy < budgetConfig().normal,
        );
        const job = reviews(app).at(-1)!;
        assert.equal(job.id, old.id);
        assert.equal(job.state, "COMMITTED", job.last_error ?? "");
        assert.equal(job.resumes, Number(!done));
        assert.equal(deltas(app).length, 1);
        assert.equal(memory(app).items[0].constraints[0], rule);
        const proof = alignmentPublication(store, job);
        assert.deepEqual(proof.receipts, [deltas(app)[0].id]);
        const frame = store.projectionFrames.find(
          (f) => f.sequence === proof.journal_sequence,
        )!;
        assert.deepEqual(frame.mutations.map((m) => m.object_type).sort(), [
          "AlignmentFinding",
          "AlignmentJob",
          "AlignmentSchedule",
          "AlignmentSweep",
          "Consciousness",
          "MemoryDeltaReceipt",
          "MemoryItemState",
        ]);
        assert.deepEqual(completedProofs(store, host.sessionID), []);
        assert.throws(
          () =>
            proofSources(
              store,
              job.publication_ref!,
              host.sessionID,
              store.sequence,
            ),
          /MAINTENANCE_PROOF_BOUNDARY/,
        );
        const events = store.events("main.message");
        const messages = events.map((e) => store.read<AgentMessage>(e.payload));
        assert.equal(
          unprocessedMessages(store, host.sessionID, messages).size,
          messages.length,
        );
        for (const e of events)
          assert.deepEqual(
            store.completedMaintenanceForSource(host.sessionID, e.event_id),
            [],
          );
      } finally {
        await app.close();
        fs.rmSync(dir, { recursive: true, force: true });
      }
    },
  );
}

test("a published forward repair crossing normal pressure schedules ordinary work without repeating the judgment", () =>
  fixture(async (app, s) => {
    s.propose = (p) => create(p);
    await input(app, rule);
    await until(app, () => findings(app)[0]?.state === "ADOPTED");
    assert.equal(cycles(app).length, 0);
    const budget = requestBudget(app.host.model, app.host.previewContext());
    assert.equal(budgetConfig().normal, 0.6);
    assert(
      budget.occupancy >= budgetConfig().normal &&
        budget.occupancy < budgetConfig().forced,
    );
    const before = s.order.length;
    const proof = findings(app)[0].forward_ref;
    assert(proof);
    await tick(app);
    assert.deepEqual(s.order.slice(before), ["summary", "extraction"]);
    assert.deepEqual(
      cycles(app).map((c) => c.state),
      ["COMPLETE"],
    );
    assert.deepEqual(findings(app)[0].forward_ref, proof);
    assert.equal(deltas(app).length, 1);
  }));

for (const race of [
  "unrelated",
  "item",
  "settings",
  "task",
  "commitment",
  "world",
] as const) {
  test(
    "frozen forward candidate handles " +
      race +
      " dependency before publication",
    () =>
      fixture(async (app, s) => {
        const { host, store } = app;
        const origin = await input(app, rule);
        const task =
          race === "task"
            ? app.scheduler.propose("Check archive", id(), host.sessionID, {
                at: new Date(Date.now() + 86400000).toISOString(),
              })
            : null;
        const target = itemCandidate({
          item_id: id(),
          summary: "Archive",
          obligation_scope: "archive",
          source_event_ids: [origin],
          source_refs: [store.eventById(origin)!.payload],
          task_refs: task ? [task.id] : [],
          revision: 1,
          state: "OPEN",
        });
        const other = {
          ...target,
          item_id: id(),
          summary: "Other matter",
          obligation_scope: "other",
        };
        const commitment = {
          id: id(),
          revision: 1,
          state: "OPEN" as const,
          text: "Prepare inventory",
          obligation_scope: "inventory",
          source_refs: target.source_refs,
          task_refs: [],
          resolution_event_ids: [],
          last_activity_at: store.eventById(origin)!.occurred_at!,
        };
        store.commit([
          revise(memory(app), {
            items: [target, other],
            commitments: [commitment],
          }),
        ]);
        const command = "Cancel the inventory.";
        if (race === "commitment") await input(app, command);
        s.propose = (p) => {
          const isCommit = race === "commitment";
          const src = p.sources.find(
            (v) =>
              v.body === (isCommit ? command : rule) &&
              v.provenance === "MASTER" &&
              v.ref.source === "log",
          );
          const row = p.ledger.find(
            (v) => v.id === (isCommit ? commitment.id : target.item_id),
          );
          if (!row || !src || (!isCommit && row.constraints.includes(rule)))
            return [];
          return [
            {
              target_kind: isCommit ? "commitment" : "item",
              source_id: src.key,
              target_id: row.id,
              target_revision: row.revision,
              change: isCommit ? "cancel" : "field_patch",
              scope: row.obligation_scope!,
              quote: src.body,
              reason: "fixture",
              ...(isCommit
                ? {}
                : {
                    patch: {
                      field: "constraints" as const,
                      preimage: null,
                      value: rule,
                    },
                  }),
            },
          ];
        };
        await until(app, () => findings(app).length > 0);
        let injected = false;
        s.before = (p) => {
          if (injected || !p.proposal) return;
          injected = true;
          const cs = memory(app);
          if (race === "settings") {
            const old = store.all<UserInstructions>("UserInstructions")[0];
            store.commit([
              revise(old, {
                content: "Keep receipts on local storage.",
                updated_by: "MASTER_UI",
              }),
            ]);
          } else if (race === "task") {
            const old = store.get<TaskPlan>("TaskPlan", task!.id);
            store.commit([revise(old, { state: "PAUSED" })]);
          } else if (race === "commitment") {
            store.commit([
              revise(cs, {
                commitments: [
                  {
                    ...commitment,
                    revision: 2,
                    progress: "WAITING",
                    residual_scope: "inventory",
                  },
                ],
              }),
            ]);
          } else if (race === "world") {
            const result = app.world!.propose(
              {
                version: 1,
                batch_id: id(),
                changes: [
                  {
                    intent: "ASSERT",
                    subject: "role:master",
                    predicate: "entity.note",
                    claim_kind: "DIRECT_STATEMENT",
                    value: rule,
                    source_event_ids: [origin],
                  },
                ],
              },
              { session_id: host.sessionID, task_id: null, execution_id: null },
            );
            assert.equal(result.status, "COMMITTED");
          } else {
            const changed = race === "item" ? target : other;
            store.commit([
              revise(cs, {
                items: cs.items.map((i) =>
                  i.item_id === changed.item_id
                    ? { ...i, revision: 2, summary: "Newer unrelated detail" }
                    : i,
                ),
              }),
            ]);
          }
        };
        await until(app, () => injected);
        if (race !== "unrelated") {
          assert.equal(deltas(app).length, 0);
          await until(app, () => reviews(app).some((j) => j.state === "STALE"));
          const stale = reviews(app).find((j) => j.state === "STALE")!;
          assert(stale.replaced_by);
          assert.equal(
            reviews(app).find((j) => j.id === stale.replaced_by)?.replaces_id,
            stale.id,
          );
          assert.equal(deltas(app).length, 0);
          assert.equal(memory(app).commitments![0].state, "OPEN");
          // The race injection is over. The replacement must re-read the affected evidence.
          if (race === "commitment") {
            s.propose = () => [];
            await until(app, () => findings(app)[0].state === "UNRESOLVED");
            return;
          }
        } else assert(!reviews(app).some((j) => j.state === "STALE"));
        await until(app, () => findings(app)[0].state === "ADOPTED", 25);
        assert.equal(deltas(app).length, 1);
        const updated = memory(app).items.find(
          (i) => i.item_id === target.item_id,
        )!;
        assert.deepEqual(updated.constraints, [rule]);
        if (race === "item" || race === "unrelated")
          assert(
            memory(app).items.some(
              (i) => i.summary === "Newer unrelated detail",
            ),
          );
        if (race === "task")
          assert.equal(
            store.get<TaskPlan>("TaskPlan", task!.id).state,
            "PAUSED",
          );
        if (race === "world")
          assert(
            s.packets.some(
              (p) =>
                p.proposal && p.sources.some((v) => v.ref.source === "world"),
            ),
          );
      }),
  );
}

test("publication CAS rejects a source inserted after preparation and checks its reversal before any live effect", () =>
  fixture(async (app, s) => {
    const { store, host } = app;
    const reversal = "Withdraw the receipt requirement.";
    s.propose = (p) => create(p);
    s.verdict = (v) => (v.body === reversal ? "superseded" : "clear");
    await input(app, rule);
    await until(app, () => findings(app).length === 1);
    const commit = store.commit.bind(store);
    let armed = true;
    store.commit = (...args) => {
      if (
        armed &&
        args[0].some(
          (r) =>
            r.record_type === "MemoryDeltaReceipt" && r.origin === "ALIGNMENT",
        )
      ) {
        armed = false;
        host.accept(reversal);
      }
      commit(...args);
    };
    try {
      await tick(app);
    } finally {
      store.commit = commit;
    }
    assert(!armed);
    assert.equal(memory(app).items.length, 0);
    assert.equal(deltas(app).length, 0);
    const stale = reviews(app).find((j) => j.state === "STALE")!;
    assert.match(stale.first_error!, /ALIGNMENT_FORWARD_BOUNDARY/);
    await until(app, () => findings(app)[0].state === "SUPERSEDED");
    assert.equal(deltas(app).length, 0);
  }));

test("lost adopted qualifier reopens its finding after ordinary maintenance with no new input or duplicated item", () =>
  fixture(async (app, s) => {
    const { store, host } = app;
    s.propose = (p) => {
      const original = p.sources.find(
        (v) => v.provenance === "MASTER" && v.body === rule,
      );
      const row = p.ledger.find((v) => v.obligation_scope === "receipts");
      if (!row) return create(p);
      if (!original || row.constraints.includes(rule)) return [];
      return [
        {
          target_kind: "item",
          target_id: row.id,
          target_revision: row.revision,
          change: "field_patch",
          source_id: original.key,
          quote: rule,
          scope: "receipts",
          reason: "restore qualifier",
          patch: { field: "constraints", preimage: null, value: rule },
        },
      ];
    };
    await input(app, rule);
    await until(app, () => findings(app)[0]?.state === "ADOPTED");
    const first = findings(app)[0];
    await host.compact();
    assert.equal(cycles(app)[0].state, "COMPLETE");
    // Inject a diagnostic loss after the real ordinary cycle. The ordinary
    // v5 guard's own retention is covered independently.
    const saved = store.get<MemoryItemState>(
      "MemoryItemState",
      first.target_id!,
    );
    const cs = memory(app);
    const loss = {
      ...saved.item,
      revision: saved.item.revision! + 1,
      constraints: [],
    };
    store.commit([
      revise(saved, { item: loss }),
      revise(cs, {
        items: cs.items.map((i) => (i.item_id === saved.id ? loss : i)),
      }),
    ]);
    const count = store.all("Input").length;
    await until(app, () => deltas(app).length === 2);
    assert.equal(store.all("Input").length, count);
    assert.equal(findings(app).length, 1);
    assert.equal(findings(app)[0].id, first.id);
    assert.equal(findings(app)[0].state, "ADOPTED");
    assert.equal(deltas(app)[1].change, "field_patch");
    assert.equal(deltas(app)[1].target_id, first.target_id);
    assert.equal(
      memory(app).items.filter((i) => i.constraints.includes(rule)).length,
      1,
    );
    assert.deepEqual(
      cycles(app).map((c) => c.state),
      ["COMPLETE"],
    );
  }));

test("missing last original holds back adoption and resumes across a restart on restored evidence", () =>
  fixture(async (app, s, f) => {
    const cancel = "Release this receipt rule.";
    s.propose = (p) => create(p);
    s.verdict = (v) => (v.body === cancel ? "superseded" : "clear");
    await input(app, rule);
    const tail = await input(app, cancel);
    await until(app, () => findings(app).length > 0);
    const source = app.store.read<Input>(app.store.eventById(tail)!.payload);
    const file = path.join(f.dir, source.payload.path);
    const body = fs.readFileSync(file);
    try {
      fs.unlinkSync(file);
      await tick(app);
      assert.equal(findings(app)[0].state, "PENDING_FORWARD_CHECK");
      assert.equal(deltas(app).length, 0);
      const proof = app.store.read<{ disposition: string }>(
        findings(app)[0].forward_ref!,
      );
      assert.equal(proof.disposition, "PENDING");
      assert(
        app.store
          .all<AlignmentSweep>("AlignmentSweep")
          .some((sw) => sw.hole_count > 0),
      );
    } finally {
      fs.writeFileSync(file, body);
    }
    const resumed = await f.restart();
    await until(resumed, () => findings(resumed)[0].state === "SUPERSEDED");
    assert.equal(deltas(resumed).length, 0);
    const judged = s.packets
      .filter((p) => p.proposal)
      .flatMap((p) => p.sources);
    assert.equal(judged.filter((v) => v.body === rule).length, 1);
    assert.equal(judged.filter((v) => v.body === cancel).length, 1);
  }));

test("a denied World inference stays denied over two rewinds with overlapping quotes and a new paraphrase", () =>
  fixture(async (app, s) => {
    const body = "On Monday I tried green tea after lunch.";
    await input(app, body);
    let moved = false;
    s.propose = (p) =>
      p.sources
        .filter((v) => v.provenance === "MASTER" && v.body === body)
        .map((v) => ({
          source_id: v.key,
          target_kind: "world",
          change: "world",
          scope: "tea",
          reason: "inference",
          quote: moved
            ? "tried green tea after lunch."
            : "Monday I tried green tea",
          world_change: {
            intent: "ASSERT",
            subject: "role:master",
            predicate: "preference.statement",
            claim_kind: "INFERENCE",
            value: moved ? "enjoys tea" : "tea drinker",
          },
        }));
    await until(app, () => !!findings(app)[0]?.world_receipt_ref);
    const prior = findings(app)[0];
    const grant = app.store.all<AuthorizationRequest>(
      "AuthorizationRequest",
    )[0];
    assert.equal(prior.state, "UNRESOLVED");
    assert.equal(grant.state, "PENDING");
    app.authorization.decide({
      schema_version: 1,
      record_type: "ApprovalCommand",
      request_id: id(),
      authorization_id: grant.id,
      expected_revision: grant.revision,
      display_hash: grant.display_hash,
      decision: "REJECT",
    });
    moved = true;
    const gen = app.store
      .all<AlignmentSweep>("AlignmentSweep")
      .at(-1)!.generation;
    await until(app, () =>
      app.store
        .all<AlignmentSweep>("AlignmentSweep")
        .some((sw) => sw.generation >= gen + 2 && sw.state === "COMPLETE"),
    );
    assert.equal(findings(app).length, 1);
    assert.equal(findings(app)[0].id, prior.id);
    assert.equal(findings(app)[0].state, "REJECTED");
    assert.equal(app.store.all("AuthorizationRequest").length, 1);
    assert.equal(app.store.all("WorldAssertion").length, 0);
    assert.equal(s.packets.filter((p) => p.proposal).length, 1);
  }));
