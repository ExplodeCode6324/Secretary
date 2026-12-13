import test from "node:test";
import assert from "node:assert/strict";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type {
  CompactionJob,
  Input,
  SettingsApplication,
  WorldAssertion,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  id,
  revise,
  type Stored,
} from "../../../src/pi_secretary/src/store.ts";
import { proofSources } from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import { type MaintenanceSupplements } from "../../../src/pi_secretary/src/maintenance-supplements.ts";
import { emptySettings } from "../../../src/pi_secretary/src/settings-payload.ts";
import { getInstructions } from "../../../src/pi_secretary/src/instructions.ts";
import {
  advanceRetryClock,
  countStream,
  cycles,
  itemCandidate,
  memory,
  textReply,
  withApp,
} from "../issue147/helpers/regression-harness.ts";

function publishWorld(
  app: App,
  value: string,
  old?: WorldAssertion,
  retract = false,
) {
  const input = app.host.accept(
    old
      ? `Master ${retract ? "retract" : "correct"} ${old.value} to ${value}`
      : value,
  );
  const accepted = app.store.events("input.accepted").at(-1)!;
  const result = app.world!.propose(
    {
      version: 1,
      batch_id: id(),
      changes: [
        {
          intent: retract ? "RETRACT" : old ? "CORRECT" : "ASSERT",
          subject: "role:master",
          predicate: "entity.note",
          ...(retract ? {} : { value }),
          claim_kind: retract
            ? "EXPLICIT_RETRACTION"
            : old
              ? "EXPLICIT_CORRECTION"
              : "DIRECT_STATEMENT",
          source_event_ids: [accepted.event_id],
          ...(old
            ? { target_fact_id: old.id, expected_target_revision: old.revision }
            : {}),
        },
      ],
    },
    { session_id: app.host.sessionID, task_id: null, execution_id: null },
  );
  assert.equal(result.status, "COMMITTED");
  return {
    input,
    fact: app.store
      .all<WorldAssertion>("WorldAssertion")
      .find((f) => f.value === value)!,
  };
}

function afterCandidate(app: App, mutate: (job: CompactionJob) => void) {
  const commit = app.store.commit.bind(app.store);
  let armed = true;
  app.store.commit = ((
    records: Stored[],
    ...rest: Parameters<typeof commit> extends [unknown, ...infer R] ? R : never
  ) => {
    const job = records.find(
      (r): r is CompactionJob =>
        r.record_type === "CompactionJob" && !!r.final_candidate_ref,
    );
    const result = commit(records, ...rest);
    if (armed && job) {
      armed = false;
      mutate(job);
    }
    return result;
  }) as typeof app.store.commit;
  return () => {
    app.store.commit = commit;
  };
}
// The same compact() may also crop the context after publishing a summary.
const latest = (app: App) =>
  app.store
    .all<CompactionJob>("CompactionJob")
    .findLast((job) => job.mode === "WORKING_MEMORY")!;

for (const retract of [false, true])
  test(`normal maintenance preserves a ${retract ? "withdrawn" : "superseded"} saved candidate and completes a fresh cycle`, async () => {
    const stream = countStream({ main: () => textReply("noted") });
    await withApp("issue144-publication-stale-", stream.stream, async (f) => {
      const old = publishWorld(f.app, "Master cooling limit 300").fact;
      await f.app.host.drain();
      const before = memory(f.app).covered_event_sequence;
      let saved: CompactionJob | undefined;
      const restore = afterCandidate(f.app, (job) => {
        saved = job;
        const selection = f.app.store.read<MaintenanceSupplements>(
          job.supplement_ref!,
        );
        assert(
          selection.entries.some(
            (e) => e.ref.id === old.id && e.required && e.slices.length,
          ),
        );
        publishWorld(f.app, "Master cooling limit 450", old, retract);
      });
      await f.app.host.compact();
      restore();
      const stale = latest(f.app);
      assert.equal(stale.state, "STALE", stale.validation_errors.join("\n"));
      assert.match(
        stale.validation_errors.at(-1)!,
        /SUPPLEMENT_PUBLICATION_STALE/,
      );
      assert.equal(stale.next_attempt_at, null);
      assert.equal(
        memory(f.app).covered_event_sequence,
        before,
        "stale summary never publishes coverage",
      );
      assert.deepEqual(stale.final_candidate_ref, saved!.final_candidate_ref);
      assert.deepEqual(stale.supplement_ref, saved!.supplement_ref);
      const oldCycle = cycles(f.app).find((c) => c.owner_id === stale.id)!;
      assert.equal(oldCycle.reason, "SUMMARY_STALE_REPLACEMENT_REQUIRED");
      assert.equal(
        oldCycle.proof_ref,
        null,
        "stale summary cannot authorize raw exit",
      );
      const calls = stream.counts.summary;
      await f.app.host.compact(false);
      assert.equal(
        stream.counts.summary,
        calls,
        "cooldown prevents a same-turn stale busy loop",
      );
      // Emulate the pre-fix persisted failure with exhausted retries. Normal
      // resume must revalidate it without an owner reset or another model call.
      if (!retract)
        f.app.store.commit([
          revise(stale, {
            state: "FAILED",
            retry_round: 3,
            next_attempt_at: null,
          }),
        ]);
      await f.restart(stream.stream);
      if (!retract) {
        await f.app.host.compact(false);
        assert.equal(stream.counts.summary, calls);
      }
      assert.equal(
        latest(f.app).state,
        "STALE",
        JSON.stringify({
          errors: latest(f.app).validation_errors,
          session: f.app.host.session.state,
          events: f.app.store
            .events("memory.maintenance.integrity_blocked")
            .map((e) => f.app.store.read(e.payload)),
        }),
      );
      await f.app.host.drain();
      await advanceRetryClock(f.app, 600);
      await f.app.host.compact(false);
      const fresh = latest(f.app);
      assert.notEqual(fresh.id, stale.id);
      assert.equal(
        fresh.state,
        "COMMITTED",
        fresh.validation_errors.join("\n"),
      );
      assert(fresh.supplement_ref);
      assert.notEqual(
        fresh.supplement_ref.sha256,
        stale.supplement_ref?.sha256,
      );
      const selected = f.app.store.read<MaintenanceSupplements>(
        fresh.supplement_ref,
      );
      assert(
        !selected.entries.some(
          (e) => e.ref.id === old.id && e.role === "effective_world",
        ),
      );
      if (!retract)
        assert(
          selected.entries.some(
            (e) => e.role === "effective_world" && e.ref.id !== old.id,
          ),
        );
      const completed = cycles(f.app).find((c) => c.owner_id === fresh.id)!;
      assert.equal(completed.state, "COMPLETE", completed.reason ?? "");
      const proof = proofSources(
        f.app.store,
        completed.proof_ref!,
        f.app.host.sessionID,
        f.app.store.sequence,
      );
      assert(
        stale.source_event_ids.every((eventID) =>
          proof.some((s) => s.id === eventID),
        ),
        "fresh complete proof makes the old raw source exit-eligible",
      );
      const replaced = cycles(f.app).find((c) => c.id === oldCycle.id)!;
      assert.equal(replaced.state, "SUPERSEDED");
      assert.equal(replaced.superseded_by, completed.id);
      const retained = f.app.store.get<CompactionJob>(
        "CompactionJob",
        stale.id,
      );
      assert.deepEqual(
        retained.final_candidate_ref,
        saved!.final_candidate_ref,
        "replacement does not overwrite the saved response",
      );
    });
  });

for (const fault of ["missing", "transient"] as const)
  test(`publication ${fault} original remains FAILED and reuses the saved candidate after repair`, async () => {
    const stream = countStream({ main: () => textReply("noted") });
    await withApp(
      "issue144-publication-unavailable-",
      stream.stream,
      async (f) => {
        publishWorld(f.app, "Master cooling limit 300");
        await f.app.host.drain();
        const original = f.app.store
          .all<Input>("Input")
          .find((i) => i.producer === "MASTER")!;
        const bytes = f.app.store.bytes.bind(f.app.store);
        let saved: CompactionJob | undefined;
        const restore = afterCandidate(f.app, (job) => {
          saved = job;
          f.app.store.bytes = ((ref) => {
            if (ref.sha256 === original.payload.sha256) {
              const error = new Error(
                fault === "missing"
                  ? "file absent"
                  : "temporary storage failure",
              );
              Object.assign(error, {
                code: fault === "missing" ? "ENOENT" : "EIO",
              });
              throw error;
            }
            return bytes(ref);
          }) as typeof f.app.store.bytes;
        });
        try {
          await f.app.host.compact();
        } finally {
          restore();
          f.app.store.bytes = bytes;
        }
        const failed = latest(f.app);
        assert.equal(
          failed.state,
          "FAILED",
          failed.validation_errors.join("\n"),
        );
        assert.match(
          failed.validation_errors.at(-1)!,
          /SUPPLEMENT_REQUIRED_UNAVAILABLE/,
        );
        assert(
          !failed.validation_errors.some((e) =>
            e.includes("PUBLICATION_STALE"),
          ),
        );
        assert.deepEqual(
          failed.final_candidate_ref,
          saved!.final_candidate_ref,
        );
        const calls = stream.counts.summary;
        await advanceRetryClock(f.app, 600);
        await f.app.host.compact(false);
        const completed = latest(f.app);
        assert.equal(
          completed.id,
          failed.id,
          "unavailable source repair resumes the frozen owner",
        );
        assert.equal(
          completed.state,
          "COMMITTED",
          completed.validation_errors.join("\n"),
        );
        assert.equal(
          stream.counts.summary,
          calls,
          "successful model response is reused",
        );
        assert.deepEqual(
          completed.final_candidate_ref,
          saved!.final_candidate_ref,
        );
        assert.equal(
          cycles(f.app).find((c) => c.owner_id === completed.id)!.state,
          "COMPLETE",
        );
      },
    );
  });

for (const change of ["world", "base"] as const)
  test(`Settings detects ${change} change during context preparation and explicit retry uses a fresh selection`, async () => {
    const stream = countStream({ main: () => textReply("noted") });
    await withApp("issue144-settings-stale-", stream.stream, async (f) => {
      const old = publishWorld(f.app, "Master cooling limit 300").fact;
      await f.app.host.drain();
      // Supply authenticated correction evidence before the Settings safe boundary.
      f.app.host.accept("Master correct cooling limit 300 to 450");
      const correction = f.app.store.events("input.accepted").at(-1)!;
      await f.app.host.drain();
      const instructions = getInstructions(f.app.store);
      const contextID = f.app.host.session.last_context_id;
      const draft = f.app.settings.draft();
      f.app.settings.save(
        {
          ...emptySettings(),
          instructions: {
            content: "Keep verified sources.",
            expected_revision: instructions.revision,
          },
        },
        draft.revision,
      );
      const catchUp = f.app.world!.memorySearch.catchUp.bind(
        f.app.world!.memorySearch,
      );
      let armed = true;
      f.app.world!.memorySearch.catchUp = async (...args) => {
        const result = await catchUp(...args);
        if (armed) {
          armed = false;
          if (change === "world") {
            const outcome = f.app.world!.propose(
              {
                version: 1,
                batch_id: id(),
                changes: [
                  {
                    intent: "CORRECT",
                    subject: "role:master",
                    predicate: "entity.note",
                    value: "Master cooling limit 450",
                    claim_kind: "EXPLICIT_CORRECTION",
                    source_event_ids: [correction.event_id],
                    target_fact_id: old.id,
                    expected_target_revision: old.revision,
                  },
                ],
              },
              {
                session_id: f.app.host.sessionID,
                task_id: null,
                execution_id: null,
              },
            );
            assert.equal(outcome.status, "COMMITTED");
          } else f.app.store.commit([revise(memory(f.app), {})]);
        }
        return result;
      };
      let requested: SettingsApplication;
      try {
        requested = f.app.settings.request(
          f.app.settings.draft().revision,
          id(),
        ) as SettingsApplication;
        await f.app.settings.tick();
      } finally {
        f.app.world!.memorySearch.catchUp = catchUp;
      }
      const failed = f.app.store.get<SettingsApplication>(
        "SettingsApplication",
        requested!.id,
      );
      assert.equal(failed.state, "FAILED", failed.error ?? "");
      assert.match(
        failed.error!,
        change === "world"
          ? /SUPPLEMENT_PUBLICATION_STALE/
          : /SETTINGS_BASE_CONFLICT/,
      );
      assert(
        failed.source_ref && failed.candidate_ref && failed.supplement_ref,
        "failed immutable evidence stays referenced",
      );
      assert.equal(
        getInstructions(f.app.store).revision,
        instructions.revision,
        "stale Settings never apply instructions",
      );
      assert.equal(
        f.app.host.session.last_context_id,
        contextID,
        "stale Settings never activate the prepared context",
      );
      const sourceHash = failed.source_ref.sha256;
      const supplementHash = failed.supplement_ref.sha256;
      const candidateBytes = f.app.store.bytes(failed.candidate_ref);
      f.app.settings.retry(failed.id);
      await f.app.settings.tick();
      const applied = f.app.store.get<SettingsApplication>(
        "SettingsApplication",
        failed.id,
      );
      assert.equal(applied.state, "APPLIED", applied.error ?? "");
      assert.notEqual(applied.source_ref?.sha256, sourceHash);
      assert.notEqual(applied.supplement_ref?.sha256, supplementHash);
      assert.deepEqual(
        f.app.store.bytes(failed.candidate_ref),
        candidateBytes,
        "old candidate object remains immutable",
      );
      assert.equal(
        getInstructions(f.app.store).content,
        "Keep verified sources.",
      );
      assert(
        cycles(f.app)
          .filter((c) => c.owner_id === applied.id)
          .every((c) => c.state === "COMPLETE"),
        "all preserved source obligations complete",
      );
    });
  });

test("a saved current-Master constraint whose evidence becomes superseded is STALE without supplemental World selection", async () => {
  const raw = "Master cooling limit 300";
  const target = itemCandidate({
    item_id: id(),
    summary: "Master cooling",
    constraints: [],
  });
  let sourceID: string;
  const stream = countStream({
    main: () => textReply("noted"),
    summary: () =>
      textReply(
        JSON.stringify({
          items: [{ ...target, constraints: [raw] }],
          constraint_additions: [
            {
              item_id: target.item_id,
              constraint: raw,
              source_quote: raw,
              source_ref: sourceID,
            },
          ],
        }),
      ),
  });
  await withApp("issue144-authority-stale-", stream.stream, async (f) => {
    f.app.host.accept(raw);
    const accepted = f.app.store.events("input.accepted").at(-1)!;
    await f.app.host.drain();
    sourceID = f.app.store
      .events("main.message")
      .find(
        (e) => f.app.store.read<{ role: string }>(e.payload).role === "user",
      )!.event_id;
    target.source_refs = [accepted.payload];
    f.app.store.commit([revise(memory(f.app), { items: [target] })]);
    const restore = afterCandidate(f.app, (job) => {
      const selected = f.app.store.read<MaintenanceSupplements>(
        job.supplement_ref!,
      );
      assert(!selected.entries.some((e) => e.role === "effective_world"));
      const result = f.app.world!.propose(
        {
          version: 1,
          batch_id: id(),
          changes: [
            {
              intent: "ASSERT",
              subject: "role:master",
              predicate: "entity.note",
              value: raw,
              claim_kind: "DIRECT_STATEMENT",
              source_event_ids: [accepted.event_id],
            },
          ],
        },
        { session_id: f.app.host.sessionID, task_id: null, execution_id: null },
      );
      assert.equal(result.status, "COMMITTED");
      const old = f.app.store
        .all<WorldAssertion>("WorldAssertion")
        .find((v) => v.value === raw)!;
      publishWorld(f.app, "Master cooling limit 450", old);
    });
    try {
      await f.app.host.compact();
    } finally {
      restore();
    }
    const stale = latest(f.app);
    assert.equal(stale.state, "STALE", stale.validation_errors.join("\n"));
    assert.match(
      stale.validation_errors.at(-1)!,
      /SUMMARY_CONSTRAINT_AUTHORITY_STALE/,
    );
    assert.equal(
      memory(f.app).items[0].constraints.length,
      0,
      "invalidated addition never becomes current Master state",
    );
    assert.equal(
      cycles(f.app).find((c) => c.owner_id === stale.id)!.proof_ref,
      null,
    );
  });
});
