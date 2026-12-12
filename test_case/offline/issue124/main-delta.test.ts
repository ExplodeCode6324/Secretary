import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { contentText } from "@earendil-works/pi-ai";
import { App } from "../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type AgentMessage,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { budgetConfig } from "../../../src/pi_secretary/src/budget.ts";
import { id, revise } from "../../../src/pi_secretary/src/store.ts";
import type {
  Consciousness,
  Input,
  Context,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  mergeMemoryCandidate,
  queryMemoryState,
} from "../../../src/pi_secretary/src/memory-state.ts";

for (const mode of ["fresh", "v3", "v2"] as const)
  test(`normal Main delta is visible before any next summary (${mode}), with an immutable in-flight header`, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "issue124-main-"));
    let app: App,
      stage = 0;
    const calls: AgentMessage[][] = [];
    const stream: StreamFn = (model, context, options) => {
      const system = contentText(context.messages[0].content);
      if (
        system.includes("CONSCIOUSNESS:") ||
        system.includes("COMMITMENT_EXTRACTION:")
      )
        return fixtureStream(model, context, options);
      calls.push(structuredClone(context.messages));
      if (stage === 0 || stage === 2) {
        const input = app.store
          .all<Input>("Input")
          .findLast((i) => i.state === "CLAIMED")!;
        const existing = app.store.get<Consciousness>("Consciousness", app.host.session.consciousness_id).commitments?.[0];
        const close = stage === 2;
        stage++;
        return replyStream(
          [
            {
              type: "toolCall",
              id: id(),
              name: "memory_update",
              arguments: {
                target_kind: "commitment",
                ...(close ? { target_id: existing!.id } : {}),
                target_revision: close ? (existing!.revision ?? 1) : 0,
                change: close ? "cancel" : "create",
                source_event_ids: app.store.inputAcceptedEventIDs(input.id),
                source_quote: close
                  ? "cancel both parts"
                  : "prepare both parts",
                interpretation: "Explicit Master request for this obligation",
                obligation_scope: "both parts",
                ...(!close ? { text: "prepare both parts" } : {}),
              },
            },
          ],
          model,
        );
      }
      if (stage === 1 || stage === 3) {
        const last = context.messages.at(-1)!;
        assert.equal(last.role, "toolResult");
        assert(
          contentText(last.content).includes(
            stage === 1 ? '"OPEN"' : '"CANCELLED"',
          ),
        );
        stage++;
      } else
        assert(
          JSON.stringify(context.messages).includes("CANCELLED"),
          "next input sees terminal authority before summary",
        );
      return replyStream(
        [{ type: "text", text: "Recorded authoritative state" }],
        model,
      );
    };
    // This test isolates semantic deltas below the normal pressure threshold.
    // Full Main schemas now exceed that threshold in the 64 Ki fixture model;
    // pressure-triggered maintenance may legitimately publish a new summary.
    app = await App.open(dir, {
      model: { ...fixtureModel, contextWindow: 200_000 },
      stream,
    });
    try {
      app.host.accept("prepare both parts");
      await app.host.drain();
      const cs = app.store.get<Consciousness>("Consciousness", app.host.session.consciousness_id);
      if (mode !== "fresh") {
        await app.host.compact();
        assert.equal(app.store.get<Consciousness>("Consciousness", app.host.session.consciousness_id).maintenance_version, 3);
        if (mode === "v2") {
          const legacy = { ...app.store.get<Consciousness>("Consciousness", app.host.session.consciousness_id) };
          delete legacy.maintenance_version;
          app.store.commit([revise(legacy, {})]);
        }
      }
      const jobsBefore = new Set(app.store.all("CompactionJob").map(j => j.id));
      const summaryBefore = app.store.all<import("../../../src/pi_secretary/src/contracts.ts").CompactionJob>("CompactionJob").filter(j => j.mode !== "CONTEXT_COMPACTION").length;
      const callStart = calls.length;
      app.host.accept("cancel both parts");
      await app.host.drain();
      assert.equal(app.store.get<Consciousness>("Consciousness", app.host.session.consciousness_id).commitments?.[0].state, "CANCELLED");
      const first = calls[callStart],
        second = calls[callStart + 1];
      const headers = (m: AgentMessage[]) =>
        m.filter((v) => "secretary_memory_header" in v);
      assert.deepEqual(
        headers(first),
        headers(second),
        "delta result changes authority, not frozen header",
      );
      app.host.accept("What is the state now?");
      await app.host.drain();
      // At low load a semantic delta alone must not trigger a summary or
      // change this turn's frozen header.
      assert.equal(app.store.all<import("../../../src/pi_secretary/src/contracts.ts").CompactionJob>("CompactionJob").filter(j => j.mode !== "CONTEXT_COMPACTION").length, summaryBefore);
      assert(app.store.all<import("../../../src/pi_secretary/src/contracts.ts").CompactionJob>("CompactionJob").filter(j => !jobsBefore.has(j.id)).every(j => j.mode === "CONTEXT_COMPACTION" && j.state === "COMMITTED"));
      assert.equal(
        app.store.get<Consciousness>("Consciousness", app.host.session.consciousness_id).maintenance_version,
        mode === "v3" ? 3 : undefined,
      );
      const contexts = app.store
        .all<Context>("Context")
        .filter(
          (c) => c.capture_kind === "MODEL_REQUEST" && c.purpose === "MAIN",
        );
      assert(contexts.some((c) => c.current_authority_revision !== undefined));
      assert(contexts.length > 0);
      for (const context of contexts)
        assert(
          context.request_budget &&
            context.request_budget.occupancy < budgetConfig().normal,
          "fixture must stay below normal maintenance pressure",
        );
      const now = app.store.get<Consciousness>("Consciousness", app.host.session.consciousness_id),
        frozen = { ...cs };
      const merged = mergeMemoryCandidate(
        app.store,
        now,
        frozen,
        cs.items,
        cs.commitments ?? [],
      );
      assert.equal(
        merged.patch.commitments[0].state,
        "CANCELLED",
        "old maintenance snapshot cannot reopen obligation",
      );
      const before = app.store.sequence;
      queryMemoryState(app.store, app.host.sessionID);
      assert.equal(app.store.sequence, before);
    } finally {
      await app.close();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
