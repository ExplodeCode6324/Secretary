import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type { Fixture } from "../../issue9/helpers.ts";
import type {
  CriterionAssessment,
  Execution,
  Feedback,
  Operation,
  TaskResult,
} from "../../../../src/pi_secretary/src/contracts.ts";
import {
  replyStream,
  type StreamFn,
} from "../../../../src/pi_secretary/src/model.ts";
import { id } from "../../../../src/pi_secretary/src/store.ts";
import { recheckCriteria } from "../../../../src/pi_secretary/src/task-verification.ts";

export async function pending(
  { app }: Fixture,
  options: Parameters<typeof app.scheduler.propose>[3],
) {
  const p = app.scheduler.propose("Audit delivery", id(), app.host.sessionID, {
    ...options,
    preconditions: [
      {
        condition_id: id(),
        kind: "RESOURCE_PRESENT",
        target: "gate",
        required_revision: null,
      },
    ],
  });
  app.scheduler.tick();
  await app.scheduler.idle();
  const e = app.store
    .all<Execution>("Execution")
    .find((e) => e.task_id === p.id)!;
  assert.equal(e.state, "WAIT_PRECONDITION");
  const root = app.scheduler.rootFor(e);
  fs.writeFileSync(path.join(root, "gate"), "ok");
  return { e, root };
}
export function claim(index: number): CriterionAssessment {
  return { id: "C" + index, met: true, evidence: "executor says complete" };
}
export function submit(
  criteria: CriterionAssessment[],
  artifacts: string[] = [],
  outcome = "SUCCEEDED",
) {
  return {
    type: "toolCall" as const,
    id: id(),
    name: "submit_result",
    arguments: JSON.parse(
      JSON.stringify({
        outcome,
        summary: "Executor summary",
        criteria,
        artifacts,
        artifact_descriptions: artifacts.map((path) => ({
          path,
          description: "Report",
        })),
        limitations: [],
      }),
    ),
  };
}
export async function run({ app }: Fixture, e: Execution, stream: StreamFn) {
  Object.assign(app.scheduler, { stream });
  app.scheduler.ready(e.id);
  await app.scheduler.run(e.id);
  return app.store.get<Execution>("Execution", e.id);
}
export const submitOnly = (...args: Parameters<typeof submit>): StreamFn => {
  let sent = false;
  return (model) => {
    if (sent) return replyStream([{ type: "text", text: "Stop" }], model);
    sent = true;
    return replyStream([submit(...args)], model);
  };
};
export function operations({ app }: Fixture, e: Execution) {
  return app.store.indexed<Operation>("Operation", "scope.execution_id", [
    e.id,
  ]);
}
export function saved({ app }: Fixture, execution: Execution) {
  const { store } = app;
  const e = store.get<Execution>("Execution", execution.id);
  assert(e.result_id, e.state);
  const result = store.get<TaskResult>("TaskResult", e.result_id);
  const rows = result.criterion_results!;
  assert.equal(result.outcome, e.state);
  assert.equal(result.verified_by, "NOT_VERIFIED");
  const proposal = app.scheduler.proposalFor(e);
  assert.deepEqual(
    rows.map((r) => r.requirement),
    proposal.acceptance_criteria,
  );
  for (const [i, row] of rows.entries()) {
    assert.equal(row.id, "C" + (i + 1));
    assert.equal(row.task_id, e.task_id);
    assert.equal(row.execution_id, e.id);
    assert.equal(row.result_id, e.result_id);
    assert.equal(row.detail_version, result.detail_ref.sha256);
    assert.equal(row.proposal_version, e.proposal_ref?.sha256);
    assert(Number.isFinite(Date.parse(row.checked_at)));
  }
  const events = store
    .executionEvents(e.id)
    .filter((ev) => ev.event_type === "execution.finished");
  assert.equal(events.length, 1);
  assert.deepEqual(store.read(events[0].payload), result);
  const frame = store.projectionFrames.find((t) =>
    t.log_records.some((l) => l.event_id === events[0].event_id),
  )!;
  const feedback = store
    .indexed<Feedback>("Feedback", "execution_id", [e.id])
    .filter((f) => f.kind === "RESULT");
  assert.equal(feedback.length, 1);
  assert.equal(feedback[0].result_id, result.id);
  for (const obj of [result, e, feedback[0]])
    assert(
      frame.mutations.some(
        (m) => m.object_type === obj.record_type && m.object_id === obj.id,
      ),
    );
  const observe = () => {
    const sequence = store.sequence;
    const current = recheckCriteria(store, e, result)!;
    assert.equal(store.sequence, sequence);
    assert.deepEqual(
      current.map((c) => c.delivery_status),
      rows.map((r) => r.status),
    );
    assert.deepEqual(
      current.map((c) => c.checked_at),
      rows.map((r) => r.checked_at),
    );
    return current;
  };
  return { e, result, rows, observe };
}
