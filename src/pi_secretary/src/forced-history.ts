import { isDeepStrictEqual } from "node:util";
import { attachmentForm } from "./attachment-form.ts";
import type { Context, Input, SettingsApplication } from "./contracts.ts";
import type { ForcedGroup } from "./crop-audit.ts";
import { historicalMasterAnchors } from "./historical-inputs.ts";
import { checkHistoryTools } from "./history-tools.ts";
import { plainInputMessage } from "./input-origin.ts";
import type { AgentMessage } from "./model.ts";
import { hash, type Store } from "./store.ts";

function invalid(): never {
  throw Error("CONTEXT_CROP_FORCED_PROOF");
}

// Keep control entries by host identity. A Master may legitimately quote a
// Settings notice, so its wording alone is never a protection or an ID.
export function controlMessages(
  store: Store,
  sessionID: string,
  history: AgentMessage[],
) {
  const notices = new Set<string>();
  for (const app of store.indexed<SettingsApplication>(
    "SettingsApplication",
    "session_id",
    [sessionID],
  )) {
    if (app.state !== "APPLIED" || !app.context_id) continue;
    const context = store.get<Context>("Context", app.context_id);
    if (
      context.session_id !== sessionID ||
      context.settings_application_id !== app.id
    )
      invalid();
    const notice = context.messages[1];
    if (notice?.role === "user") notices.add(notice.content.sha256);
  }
  return new Set(
    history.filter((m) => {
      if (m.role === "assistant" || m.role === "toolResult") return false;
      if (m.role !== "user") return true;
      if ("secretary_memory_header" in m || "secretary_turn_context" in m)
        return true;
      if ("secretary_input" in m) {
        const tag = m.secretary_input as { input_id?: string } | undefined;
        const input = tag?.input_id && store.find<Input>("Input", tag.input_id);
        return (
          !!input &&
          (input.state !== "HANDLED" ||
            input.producer === "TIMER" ||
            !!input.failure_action)
        );
      }
      return notices.has(hash(JSON.stringify(m)));
    }),
  );
}

export function legalStart(
  history: AgentMessage[],
  controls: Set<AgentMessage>,
) {
  const first = history.find((m) => !controls.has(m));
  return !first || first.role === "user";
}

// Coordinates exclude this publication's safe text exits and still include
// unmodified tool results. Stable IDs do not require search availability.
export function forcedUnits(
  store: Store,
  sessionID: string,
  csID: string,
  prefix: AgentMessage[],
  controls: Set<AgentMessage>,
): ForcedGroup[] {
  checkHistoryTools(prefix);
  const wrappers = historicalMasterAnchors(store, sessionID, csID, prefix);
  const groups: ForcedGroup[] = [];
  for (let start = 0; start < prefix.length;) {
    const m = prefix[start];
    if (controls.has(m)) {
      start++;
      continue;
    }
    let count = 1;
    let input_ids: string[] = [];
    if (m.role === "assistant") {
      count += m.content.filter((p) => p.type === "toolCall").length;
    } else if (m.role === "user") {
      const wrapper = wrappers.get(m);
      if (wrapper) input_ids = wrapper.map((a) => a.input_id);
      else if ("secretary_historical_inputs" in m) invalid();
      else if ("secretary_input" in m) {
        const form = attachmentForm(store, m);
        const tag = m.secretary_input as { input_id?: string } | undefined;
        const input =
          form?.input ??
          (tag?.input_id && store.find<Input>("Input", tag.input_id));
        if (
          !input ||
          input.session_id !== sessionID ||
          input.state !== "HANDLED"
        )
          invalid();
        if (
          !form &&
          (typeof m.content !== "string" ||
            input.attachments?.length ||
            input.payload.sha256 !== hash(m.content) ||
            !isDeepStrictEqual(m, plainInputMessage(input, m.content)))
        )
          invalid();
        input_ids = [input.id];
      }
    } else invalid();
    groups.push({
      start,
      count,
      sha256: hash(JSON.stringify(prefix.slice(start, start + count))),
      input_ids,
      unattributed: m.role === "user" && !input_ids.length,
    });
    start += count;
  }
  return groups;
}

export function replayForced(
  store: Store,
  sessionID: string,
  csID: string,
  prefix: AgentMessage[],
  groups: ForcedGroup[],
) {
  const controls = controlMessages(store, sessionID, prefix);
  if (groups.length) {
    const units = forcedUnits(store, sessionID, csID, prefix, controls);
    if (!isDeepStrictEqual(groups, units.slice(0, groups.length))) invalid();
  }
  const last = groups.at(-1);
  const end = last ? last.start + last.count : 0;
  const retained = prefix.filter((m, index) => index >= end || controls.has(m));
  checkHistoryTools(retained);
  if (!legalStart(retained, controls)) invalid();
  return retained;
}
