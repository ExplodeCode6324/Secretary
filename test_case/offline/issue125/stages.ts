import assert from "node:assert/strict";
import { contentText } from "@earendil-works/pi-ai";
import {
  fixtureStream,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { id } from "../../../src/pi_secretary/src/store.ts";
import { getInstructions } from "../../../src/pi_secretary/src/instructions.ts";
import {
  liveFacts,
  worldSnapshot,
} from "../../../src/pi_secretary/src/world-recall.ts";
import { WORLD_ADMISSION_POLICY } from "../../../src/pi_secretary/src/world-admission.ts";
import { cycleManifest } from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import type {
  AuthorizationRequest,
  CompactionJob,
  Operation,
  SettingsApplication,
  WorldAssertion,
} from "../../../src/pi_secretary/src/contracts.ts";
import type { DiagnosticsMaintenance } from "../../../src/pi_secretary/src/api/contracts.ts";
import {
  jobs,
  workingCycles,
  roleOf,
} from "../issue147/helpers/regression-harness.ts";
import { at } from "../issue145/helpers/wp4.ts";
import { type Fixture, snapshot, resume, iso } from "./fixture.ts";

const rule = "Keep private records offline.";
const fact = "green tea",
  inference = "coffee",
  valid = Date.parse("2031-01-01T00:00:00Z");
const source = "I prefer green tea for the first second of 2031 UTC.";
const guess = "I might like coffee.";
const correction = "Correction. My preference is black tea.";
const withdrawal = "Retract the preference for black tea.";
let target: WorldAssertion;
const ordinary = { main: 0, summary: 0, extraction: 0 };
export function stagedStream(fail: boolean): StreamFn {
  return (m, c, o) => {
    const role = roleOf(c.messages);
    ordinary[role]++;
    if (fail && role === "extraction")
      return replyStream([{ type: "text", text: "invalid" }], m);
    const last = c.messages
      .filter((x) => !("secretary_turn_context" in x))
      .at(-1);
    if (role === "main" && last?.role === "user") {
      const text = contentText(last.content);
      if (text === correction || text === withdrawal) {
        const correct = text === correction;
        return replyStream(
          [
            {
              type: "toolCall",
              id: id(),
              name: "memory_propose_change",
              arguments: {
                changes: [
                  {
                    intent: correct ? "CORRECT" : "RETRACT",
                    predicate: target.predicate_key,
                    subject: "role:master",
                    topic: "other",
                    target_fact_id: target.id,
                    expected_target_revision: target.revision,
                    ...(correct ? { value: "black tea" } : {}),
                    claim_kind: correct
                      ? "EXPLICIT_CORRECTION"
                      : "EXPLICIT_RETRACTION",
                  },
                ],
              },
            },
          ],
          m,
        );
      }
      if ([source, guess].includes(text)) {
        const exact = text === source;
        return replyStream(
          [
            {
              type: "toolCall",
              id: id(),
              name: "memory_propose_change",
              arguments: {
                changes: [
                  {
                    intent: "ASSERT",
                    predicate: "preference.statement",
                    topic: "other",
                    subject: "role:master",
                    value: exact ? fact : inference,
                    ...(exact
                      ? { valid_from: iso(valid), valid_to: iso(valid + 1000) }
                      : {}),
                    claim_kind: exact ? "DIRECT_STATEMENT" : "INFERENCE",
                  },
                ],
              },
            },
          ],
          m,
        );
      }
      if (!fail)
        assert(
          c.messages.some(
            (x) => x.role === "system" && contentText(x.content).includes(rule),
          ),
        );
    }
    return fixtureStream(m, c, o);
  };
}

export async function settings(f: Fixture, content: string) {
  const { admit, store, app } = f;
  const revision = () => String(app.settings.draft().revision);
  await admit("settings/draft", {
    request_id: id(),
    expected_revision: revision(),
    payload: {
      instructions: {
        content,
        expected_revision: String(getInstructions(store).revision),
      },
      edits: [],
      command_ids: [],
    },
  });
  await admit("settings/apply", {
    request_id: id(),
    expected_revision: revision(),
  });
  await app.settings.tick();
  const applied = store.all<SettingsApplication>("SettingsApplication").at(-1)!;
  assert.equal(applied.state, "APPLIED", applied.error ?? "");
  assert.equal(getInstructions(store).content, content);
  return applied.id;
}

function facts(f: Fixture) {
  const { store } = f;
  const direct = store
    .all<Operation>("Operation")
    .find((o) => o.world_admission?.mode === "AUTO_POLICY")!;
  assert.equal(direct.world_admission!.policy_version, WORLD_ADMISSION_POLICY);
  assert.equal(direct.authorization_id, null);
  assert.equal(direct.state, "SUCCEEDED");
  const pending = store
    .all<AuthorizationRequest>("AuthorizationRequest")
    .filter((a) => a.action.action === "world.change" && a.state === "PENDING");
  assert.equal(pending.length, 1);
  const active = store.all<WorldAssertion>("WorldAssertion");
  assert(!active.some((a) => a.value === inference));
  assert.equal(active.filter((a) => a.value === fact).length, 1);
  for (const ms of [-1, 0, 999, 1000, 1001]) {
    const time = iso(valid + ms);
    assert.equal(
      liveFacts(worldSnapshot(store, time), time).some((a) => a.value === fact),
      ms >= 0 && ms < 1000,
    );
  }
  return { direct, pending };
}

export async function beforeStages(f: Fixture) {
  const { app, store } = f;
  await f.message(source);
  await f.message(guess);
  await app.host.compact();
  const cycle = workingCycles(app)[0];
  assert.equal(cycle.state, "PENDING");
  assert.equal(cycle.summary_state, "COMMITTED");
  assert.equal(cycle.proof_ref, null);
  const failed = jobs(app)[0];
  assert.equal(failed.state, "FAILED");
  assert(failed.next_attempt_at);
  const owner = store.get<CompactionJob>("CompactionJob", cycle.owner_id);
  assert(owner.final_candidate_ref);
  const applied = await settings(f, rule);
  const api = await f.client.query<DiagnosticsMaintenance>(
    "diagnostics/maintenance",
  );
  const partial = api.cycles.find((c) => c.id === cycle.id)!;
  assert.equal(partial.stages.summary.state, "COMMITTED");
  assert.equal(partial.stages.extraction.state, "RETRY");
  assert.equal(partial.state, "PENDING");
  const event = await f.message("The next report remains outstanding.");
  return {
    cycle,
    failed,
    applied,
    event,
    owner,
    facts: facts(f),
    cursor: await snapshot(f),
  };
}

export async function afterStages(
  f: Fixture,
  prior: Awaited<ReturnType<typeof beforeStages>>,
) {
  const { app, store } = f;
  await resume(f, prior.cursor);
  assert.deepEqual(facts(f), prior.facts);
  assert.equal(
    store.get<SettingsApplication>("SettingsApplication", prior.applied).state,
    "APPLIED",
  );
  assert.equal(getInstructions(store).content, rule);
  assert(store.eventById(prior.event));
  const old = workingCycles(app)[0];
  assert.deepEqual(old.source_manifest_ref, prior.cycle.source_manifest_ref);
  assert.equal(old.state, "PENDING");
  assert.deepEqual(jobs(app)[0].source_ref, prior.failed.source_ref);
  assert.deepEqual(ordinary, { main: 0, summary: 0, extraction: 0 });
  at(app, Date.parse(prior.failed.next_attempt_at!) - 1);
  await app.host.extractPending();
  assert.equal(ordinary.extraction, 0);
  at(app, Date.parse(prior.failed.next_attempt_at!));
  await app.host.extractPending();
  assert.equal(ordinary.summary, 0);
  assert.equal(ordinary.extraction, 1);
  const completed = workingCycles(app)[0];
  assert.equal(completed.id, old.id);
  assert.equal(completed.state, "COMPLETE");
  assert.equal(completed.finalize_attempts, 1);
  assert(completed.proof_ref);
  assert.deepEqual(
    store.get<CompactionJob>("CompactionJob", old.owner_id).final_candidate_ref,
    prior.owner.final_candidate_ref,
  );
  assert.deepEqual(jobs(app)[0].source_keys, prior.failed.source_keys);
  assert.equal(jobs(app)[0].merged, true);
  assert.equal(
    store.projectionFrames.filter((frame) =>
      frame.mutations.some(
        (m) =>
          m.object_type === "MemoryExtractionJob" &&
          m.object_id === prior.failed.id &&
          store.read<{ merged: boolean }>(m.snapshot).merged,
      ),
    ).length,
    1,
  );
  await app.host.extractPending();
  assert.equal(ordinary.extraction, 1);
  assert.deepEqual(workingCycles(app)[0], completed);
  await f.message("Continue the report.");
  assert.equal(ordinary.main, 1);
  await app.host.compact();
  const list = workingCycles(app);
  assert.equal(list.length, 2);
  assert(list[1].source_end_sequence > completed.source_end_sequence);
  const sources = cycleManifest(store, list[1]).sources;
  assert(
    sources.some(
      (s) =>
        store.eventById(s.id)!.sequence >
          store.eventById(prior.event)!.sequence &&
        store
          .bytes(s.message_ref)
          .toString()
          .includes("The next report remains outstanding."),
    ),
  );
  assert(list.every((c) => c.state === "COMPLETE" && c.proof_ref));
  assert.equal(new Set(list.map((c) => c.proof_ref!.sha256)).size, 2);
  assert.deepEqual(facts(f), prior.facts);
  const all = () => store.all<WorldAssertion>("WorldAssertion");
  target = all().find((a) => a.value === fact)!;
  const original = target.id;
  await f.message(correction);
  const get = (key: string) => store.get<WorldAssertion>("WorldAssertion", key);
  assert.equal(get(original).status, "SUPERSEDED");
  target = all().find((a) => a.value === "black tea")!;
  assert.equal(target.replaces_id, original);
  assert.equal(target.status, "LIVE");
  await f.message(withdrawal);
  assert.equal(get(target.id).status, "RETRACTED");
  assert.equal(get(original).status, "SUPERSEDED");
  assert.equal(all().length, 2);
  const policies = store
    .all<Operation>("Operation")
    .filter((o) => o.world_admission?.mode === "AUTO_POLICY");
  assert.equal(policies.length, 3);
  assert(
    policies.every(
      (o) =>
        o.world_admission!.policy_version === WORLD_ADMISSION_POLICY &&
        o.authorization_id === null &&
        o.state === "SUCCEEDED",
    ),
  );
  assert.deepEqual(store.all("AuthorizationRequest"), prior.facts.pending);
  await snapshot(f);
}
