// Approved issue147 Settings semantics: APPLIED stays independent of unresolved extraction.
import test from "node:test";
import assert from "node:assert/strict";
import type { Api, Model } from "@earendil-works/pi-ai";
import { emptySettings } from "../../../src/pi_secretary/src/settings-payload.ts";
import { getInstructions } from "../../../src/pi_secretary/src/instructions.ts";
import { fixtureModel } from "../../../src/pi_secretary/src/model.ts";
import { id } from "../../../src/pi_secretary/src/store.ts";
import { maintenanceControl } from "../../../src/pi_secretary/src/maintenance-control.ts";
import type {
  Context,
  CoreIdentity,
  MaintenanceCycle,
  MemoryExtractionJob,
  SettingsApplication,
} from "../../../src/pi_secretary/src/contracts.ts";
import {
  advanceRetryClock,
  countStream,
  extractionReply,
  memory,
  textReply,
  withApp,
} from "./helpers/regression-harness.ts";

const contextMessages = (
  app: {
    store: {
      get(type: string, id: string): unknown;
      read(ref: unknown): unknown;
    };
  },
  id?: string | null,
) => {
  if (!id) return [];
  const context = app.store.get("Context", id) as Context;
  return app.store.read(context.raw_context) as {
    role: string;
    content: unknown;
  }[];
};

test("APPLIED retains ordered raw sources and the new restriction while extraction fails", async () => {
  let fail = true;
  const stream = countStream({
    main: () => textReply("noted"),
    extraction: () =>
      fail ? [{ type: "text", text: "invalid" }] : extractionReply([]),
  });
  await withApp("issue147-settings-", stream.stream, async (f) => {
    const raw = "ORIGINAL-RAW-SOURCE must remain ordered and readable.";
    f.app.host.accept(raw);
    await f.app.host.drain();
    await f.app.host.compact();
    const failed = f.app.store
      .all<MemoryExtractionJob>("MemoryExtractionJob")
      .at(-1)!;
    assert.equal(failed.state, "FAILED");

    const draft = f.app.settings.draft();
    f.app.settings.save(
      {
        ...emptySettings(),
        instructions: {
          content: "Do not transmit private originals.",
          expected_revision: getInstructions(f.app.store).revision,
        },
      },
      draft.revision,
    );
    const application = f.app.settings.request(
      f.app.settings.draft().revision,
      id(),
    );
    await f.app.settings.tick();
    const applied = f.app.store.get<SettingsApplication>(
      "SettingsApplication",
      (application as SettingsApplication).id,
    );
    assert.equal(applied.state, "APPLIED", applied.error ?? "");

    const cycle = f.app.store
      .all<MaintenanceCycle>("MaintenanceCycle")
      .find((c) => c.session_id === f.app.host.sessionID)!;
    assert.notEqual(
      cycle.state,
      "COMPLETE",
      "extraction failure still blocks cycle completion",
    );

    const context = contextMessages(f.app, f.app.host.session.last_context_id);
    const users = context
      .filter((m) => m.role === "user")
      .map((m) => String(m.content));
    assert(
      users.some((text) => text.includes(raw)),
      "ordered raw source is retained in the APPLIED context, not only rebuilt messages",
    );
    const system = f.app.host
      .previewContext()
      .filter((m) => m.role === "system")
      .map((m) => String((m as { content?: unknown }).content))
      .join("\n");
    assert(
      system.includes("Do not transmit private originals."),
      "new restriction is effective",
    );
    assert.equal(
      f.app.host.session.state,
      "IDLE",
      "retained raw fits this fixture capacity",
    );

    // Settings control remains usable and the failed extraction can still recover.
    fail = false;
    await advanceRetryClock(f.app, 600);
    await f.app.host.extractPending();
    const done = f.app.store
      .all<MaintenanceCycle>("MaintenanceCycle")
      .find((c) => c.id === cycle.id)!;
    assert.equal(done.state, "COMPLETE", done.reason ?? "");
    const later = f.app.settings.draft();
    f.app.settings.save(
      {
        ...emptySettings(),
        instructions: {
          content: "Second restriction stays independent.",
          expected_revision: getInstructions(f.app.store).revision,
        },
      },
      later.revision,
    );
    const second = f.app.settings.request(
      f.app.settings.draft().revision,
      id(),
    );
    await f.app.settings.tick();
    assert.equal(
      f.app.store.get<SettingsApplication>(
        "SettingsApplication",
        (second as SettingsApplication).id,
      ).state,
      "APPLIED",
    );
    assert(memory(f.app).items.length >= 1);
  });
});

test("Settings APPLIED stays effective when a later input makes Main capacity blocked", async () => {
  const stream = countStream({ main: () => textReply("noted") });
  await withApp(
    "issue147-settings-capacity-",
    stream.stream,
    async (f) => {
      const first = "RETAINED-ORIGINAL " + "a".repeat(3000);
      f.app.host.accept(first);
      await f.app.host.drain();
      assert.equal(
        f.app.host.session.state,
        "IDLE",
        "the first source fits this capacity",
      );

      const draft = f.app.settings.draft();
      f.app.settings.save(
        {
          ...emptySettings(),
          instructions: {
            content:
              "Apply even while retained originals later exceed capacity.",
            expected_revision: getInstructions(f.app.store).revision,
          },
        },
        draft.revision,
      );
      const application = f.app.settings.request(
        f.app.settings.draft().revision,
        id(),
      );
      await f.app.settings.tick();
      const applied = f.app.store.get<SettingsApplication>(
        "SettingsApplication",
        (application as SettingsApplication).id,
      );
      assert.equal(applied.state, "APPLIED", applied.error ?? "");
      const context = contextMessages(
        f.app,
        f.app.host.session.last_context_id,
      );
      assert(
        context.some(
          (m) =>
            m.role === "user" &&
            String(m.content).includes("RETAINED-ORIGINAL"),
        ),
        "APPLIED context keeps the ordered raw source",
      );

      // A later request cannot fit while Settings remains applied. The test-local
      // budget override is a fault injection, restored before the test ends.
      process.env.SECRETARY_MAIN_CONTEXT_WINDOW = "12000";
      f.app.host.accept("LATER-OVERFLOW " + "b".repeat(40000));
      await f.app.host.drain();
      assert.equal(f.app.host.session.state, "CAPACITY_BLOCKED");
      assert.match(
        f.app.host.session.recovery_error ?? "",
        /CAPACITY|INPUT_EXIT|MAINTENANCE_SOURCE/,
      );
      assert.equal(
        f.app.store.get<SettingsApplication>(
          "SettingsApplication",
          (application as SettingsApplication).id,
        ).state,
        "APPLIED",
        "capacity pressure never rolls Settings back",
      );
      const system = f.app.host
        .previewContext()
        .filter((m) => m.role === "system")
        .map((m) => String((m as { content?: unknown }).content))
        .join("\n");
      assert(
        system.includes(
          "Apply even while retained originals later exceed capacity.",
        ),
        "new restriction still effective while Main is blocked",
      );
      // Owner maintenance control remains reachable without Main dispatch.
      const cycle = f.app.store
        .all<MaintenanceCycle>("MaintenanceCycle")
        .find((c) => c.session_id === f.app.host.sessionID)!;
      const identity = f.app.store.all<CoreIdentity>("CoreIdentity")[0];
      assert.throws(
        () =>
          maintenanceControl(
            f.app.store,
            f.app.host.model,
            f.app.host.sessionID,
            { kind: "local-owner", owner_id: identity.owner_id },
            "owner-reach-1",
            {
              cycle_id: cycle.id,
              expected_cycle_revision: cycle.revision,
              expected_memory_revision: memory(f.app).revision,
              action: "retry_merge",
              extraction_job_id: id(),
              expected_job_revision: 1,
              source_quote: "owner probe",
              note: "reachability probe",
            },
          ),
        /MAINTENANCE_JOB_CONFLICT|MAINTENANCE_MERGE_RETRY_NOT_APPLICABLE|MAINTENANCE_REVISION_CONFLICT/,
        "owner control answers with a business error, not an access failure",
      );
      delete process.env.SECRETARY_MAIN_CONTEXT_WINDOW;
    },
    {},
  );
});
