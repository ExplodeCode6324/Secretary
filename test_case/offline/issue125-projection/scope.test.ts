import assert from "node:assert/strict";
import test from "node:test";
import type {
  AuthorizationRequest,
  Input,
  Operation,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  inputMessage,
  selectInputProjection,
  applyInputProjection,
} from "../../../src/pi_secretary/src/input-projection.ts";
import {
  isHostNoticeMessage,
  handledEnvironmentText,
} from "../../../src/pi_secretary/src/input-origin.ts";
import { fixtureModel } from "../../../src/pi_secretary/src/model.ts";
import { readLogSource } from "../../../src/pi_secretary/src/memory-sources.ts";
import { searchDocument } from "../../../src/pi_secretary/src/memory-search.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import {
  countStream,
  cycles,
  memory,
  textReply,
  withApp,
} from "../issue147/helpers/regression-harness.ts";

for (const decision of ["APPROVE", "REJECT"] as const)
  test(
    "Scope " +
      decision +
      " retains exactly one immutable notice despite an identical ordinary HOST body",
    async (t) => {
      const prior = process.env.SECRETARY_RECENT_INPUT_MAX_COUNT;
      process.env.SECRETARY_RECENT_INPUT_MAX_COUNT = "0";
      t.after(() => {
        if (prior === undefined)
          delete process.env.SECRETARY_RECENT_INPUT_MAX_COUNT;
        else process.env.SECRETARY_RECENT_INPUT_MAX_COUNT = prior;
      });
      const script = countStream();
      await withApp("s125a-scope-", script.stream, async (f) => {
        const { host, store } = f.app;
        const master = host.accept(
          "Import a research scope without a directory.",
        );
        script.script.main = (_, n) =>
          n === 1
            ? [
                {
                  type: "toolCall",
                  name: "scope_import",
                  id: id(),
                  arguments: {
                    kind: "NONE",
                    name: "Research",
                    source_event_ids: [
                      ...store.inputAcceptedEventIDs(master.id),
                    ],
                  },
                },
              ]
            : textReply("Recorded.");
        await host.drain();
        const operation = store
          .all<Operation>("Operation")
          .find((o) => o.action.action === "scope.import")!;
        assert(operation);
        const grant = store.get<AuthorizationRequest>(
          "AuthorizationRequest",
          operation.authorization_id!,
        );
        f.app.authorization.decide({
          schema_version: 1,
          record_type: "ApprovalCommand",
          request_id: id(),
          authorization_id: grant.id,
          expected_revision: grant.revision,
          display_hash: grant.display_hash,
          decision,
        });
        f.app.scopeImports.drain();
        const notice = store
          .all<Input>("Input")
          .find((i) => i.producer === "ENVIRONMENT")!;
        const other = host.accept(
          store.bytes(notice.payload).toString(),
          id(),
          "ENVIRONMENT",
        );
        await host.drain();
        await host.compact();
        assert.equal(
          host.session.state,
          "IDLE",
          host.session.recovery_error ?? "",
        );
        assert.equal(cycles(f.app)[0].state, "COMPLETE");
        const original = inputMessage(store, notice);
        const ordinary = inputMessage(store, other);
        assert.equal(original.content, ordinary.content);
        assert.equal(isHostNoticeMessage(store, original), true);
        const selected = selectInputProjection({
          store,
          consciousness: memory(f.app),
          model: fixtureModel,
          messages: [original, ordinary],
          protectedFromIndex: 2,
          searchReady: true,
        });
        assert.deepEqual(selected.messages, [original]);
        store.commit([
          revise(memory(f.app), { input_projection_ref: selected.receiptRef! }),
        ]);
        await f.restart();
        f.app.scopeImports.drain();
        const restarted = f.app.store;
        assert.deepEqual(
          applyInputProjection(restarted, memory(f.app), [original, ordinary]),
          [original],
        );
        const control = restarted.get<Input>("Input", notice.id);
        assert.equal(control.state, "HANDLED");
        assert.equal(handledEnvironmentText(restarted, control), undefined);
        assert.equal(
          restarted
            .all<Input>("Input")
            .filter((i) => i.dedupe_key === notice.dedupe_key).length,
          1,
        );
        const [eventID] = restarted.inputAcceptedEventIDs(notice.id);
        assert.equal(readLogSource(restarted, eventID).status, "derived");
        assert.equal(
          searchDocument(restarted, restarted.eventById(eventID)!),
          null,
        );
        assert.equal(
          readLogSource(restarted, restarted.inputAcceptedEventIDs(other.id)[0])
            .body,
          ordinary.content,
        );
        assert.equal(
          restarted.get<Operation>("Operation", operation.id).state,
          decision === "APPROVE" ? "SUCCEEDED" : "CANCELLED",
        );
        assert.equal(
          restarted.all("Scope").length,
          decision === "APPROVE" ? 1 : 0,
        );
      });
    },
  );
