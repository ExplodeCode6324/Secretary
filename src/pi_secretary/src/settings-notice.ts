import type { SettingsPayload } from "./settings-payload.ts";

export function settingsNotice(changes: unknown) {
  const value = changes as {
    world:
      | import("./contracts.ts").WorldChange[]
      | import("./contracts.ts").WorldCatalogChange[];
    instructions: SettingsPayload["instructions"];
    runtime_change?: string;
  };
  return {
    // expected_revision is a compare-and-swap precondition, not the active version.
    // Keep it in the durable settings payload, never present it as memory content.
    instructions: value.instructions
      ? { content: value.instructions.content }
      : null,
    runtime_change: value.runtime_change,
    world: value.world.map((c) =>
      c.record_type === "WorldChange"
        ? {
            mode: c.mode,
            subject_id: c.subject_id,
            predicate_key: c.predicate_key,
            scope_key: c.scope_key,
            value: c.value,
            object_entity_id: c.object_entity_id,
            assertion_id: c.assertion_id,
            replaces_assertion_id: c.replaces_assertion_id,
            valid_from: c.valid_from,
            valid_to: c.valid_to,
          }
        : {
            kind: c.kind,
            entity_id: c.entity_id,
            display_name: c.display_name,
          },
    ),
  };
}

export function activationNotice(applicationID: string, changes: unknown) {
  return (
    "Settings activation record (host-owned current versions; supersedes conflicting historical statements; retractions do not assert their opposite): " +
    JSON.stringify({
      application_id: applicationID,
      changes: settingsNotice(changes),
    })
  );
}
