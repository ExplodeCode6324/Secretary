import assert from "node:assert/strict";
import { App } from "../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import type {
  AuthorizationRequest,
  Execution,
  Operation,
} from "../../../src/pi_secretary/src/contracts.ts";
import { id } from "../../../src/pi_secretary/src/store.ts";

// Stop at the real approval boundary so faults can target only this invocation.
export async function approvedShell(dir: string, dsn?: string) {
  const stream: StreamFn = (model, context) =>
    context.messages.some((m) => m.role === "toolResult")
      ? fixtureStream(model, context)
      : replyStream(
          [
            {
              type: "toolCall",
              id: "launch",
              name: "bash",
              arguments: { command: "printf x >> marker", timeout: 5 },
            },
          ],
          model,
        );
  const app = await App.open(dir, { model: fixtureModel, stream }, dsn);
  try {
    app.scheduler.propose(
      "Isolated process receipt",
      id(),
      app.host.sessionID,
      { task_mode: "strict" },
    );
    app.scheduler.tick();
    await app.scheduler.idle();
    const e = app.store.all<Execution>("Execution")[0];
    assert.equal(e.state, "WAIT_AUTH");
    const request = app.store.all<AuthorizationRequest>(
      "AuthorizationRequest",
    )[0];
    app.authorization.decide({
      schema_version: 1,
      record_type: "ApprovalCommand",
      request_id: id(),
      authorization_id: request.id,
      expected_revision: request.revision,
      display_hash: request.display_hash,
      decision: "APPROVE",
    });
    const op = app.store.get<Operation>("Operation", request.operation_id);
    return { app, e, op, root: app.scheduler.rootFor(e) };
  } catch (error) {
    await app.close();
    throw error;
  }
}
