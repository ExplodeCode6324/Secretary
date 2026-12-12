import { composeInstructions, FAILURE_SYSTEM } from "./instructions.ts";
import { worldSnapshot, profiles, recall } from "./world-recall.ts";
import { readWorldSource } from "./memory-sources.ts";
import { selectMainLogRecall, sourceObservation } from "./main-memory.ts";
import type { MemorySearch } from "./memory-search.ts";
import { hash, now, type Store } from "./store.ts";
export function worldContextModes() {
  const profileMode = process.env.SECRETARY_WORLD_PROFILE ?? "on",
    recallMode = process.env.SECRETARY_WORLD_RECALL ?? "shadow";
  if (
    !["on", "off"].includes(profileMode) ||
    !["off", "shadow", "on"].includes(recallMode)
  )
    throw Error("INVALID_WORLD_CONTEXT_MODE");
  return { profileMode, recallMode };
}
export function assembleMainSystem(
  store: Store,
  instructions: string,
  scopes: string,
  input = "",
  failure = false,
) {
  const at = now();
  const { profileMode, recallMode } = worldContextModes();
  const snapshot =
    profileMode === "on" || (recallMode !== "off" && !!input.trim())
      ? worldSnapshot(store, at)
      : undefined;
  const profile =
    profileMode === "on" && snapshot?.ready
      ? profiles(snapshot, at)
      : { text: "", fact_ids: [] };
  const recalled =
    recallMode === "off" || !input.trim()
      ? {
          status: "off",
          text: "",
          fact_ids: [],
          hits: [],
          ambiguities: [],
          bytes: 0,
          as_of: at,
        }
      : recall(snapshot!, input, { exclude_ids: profile.fact_ids }, at);
  const system =
    composeInstructions(instructions) +
    (profile.text
      ? "\n\n<derived-world-profile>\n" +
        profile.text +
        "\n</derived-world-profile>"
      : "") +
    scopes;
  const turnContext =
    (failure ? "\n\n" + FAILURE_SYSTEM : "") +
    (recallMode === "on" && recalled.text
      ? "\n\n<world-recall-data>\n" + recalled.text + "\n</world-recall-data>"
      : "");
  return {
    system,
    turnContext,
    recall: {
      ...recalled,
      profile_ids: profile.fact_ids,
      profile_mode: profileMode,
      recall_mode: recallMode,
      query_hash: hash(input),
      world_journal_sequence: store.sequence,
      world_selected: recalled.fact_ids.map((id) =>
        sourceObservation(readWorldSource(store, id)),
      ),
      profile_refs: profile.fact_ids.map(
        (id) => readWorldSource(store, id).ref,
      ),
    },
  };
}

/** Await selection before committing a MainPromptSnapshot. Recovery reads that snapshot. */
export async function assembleMainRequest(
  store: Store,
  instructions: string,
  scopes: string,
  input: string,
  failure: boolean,
  search: Pick<MemorySearch, "search"> | undefined,
  resident = "",
  excludedEventIDs: string[] = [],
) {
  const assembled = assembleMainSystem(
    store,
    instructions,
    scopes,
    input,
    failure,
  );
  const mode = assembled.recall.recall_mode;
  const logs =
    mode === "off"
      ? {
          status: "off",
          trigger: "mode_off",
          hits: [],
          reads: [],
          text: "",
          injected: [],
        }
      : await selectMainLogRecall(
          store,
          search,
          input,
          resident,
          excludedEventIDs,
        );
  const { text, injected, ...observation } = logs;
  return {
    ...assembled,
    turnContext:
      assembled.turnContext +
      (mode === "on" && text
        ? "\n\n<log-recall-data>\n" + text + "\n</log-recall-data>"
        : ""),
    recall: {
      ...assembled.recall,
      contract_version: 1,
      injection_capacity_deferred: false,
      logs: {
        ...observation,
        selected: injected,
        injected: mode === "on" ? injected : [],
      },
      injected_fact_ids: mode === "on" ? assembled.recall.fact_ids : [],
    },
  };
}

export function boundMainRecall(
  assembled: Awaited<ReturnType<typeof assembleMainRequest>>,
  fits: (turnContext: string) => boolean,
) {
  if (assembled.recall.recall_mode !== "on" || fits(assembled.turnContext))
    return assembled;
  const copy = structuredClone(assembled);
  copy.turnContext = copy.turnContext.replace(
    /\n\n<log-recall-data>[\s\S]*?<\/log-recall-data>/g,
    "",
  );
  copy.recall.logs.injected = [];
  copy.recall.injection_capacity_deferred = true;
  if (!fits(copy.turnContext)) {
    copy.turnContext = copy.turnContext.replace(
      /\n\n<world-recall-data>[\s\S]*?<\/world-recall-data>/g,
      "",
    );
    copy.recall.injected_fact_ids = [];
  }
  return copy;
}
