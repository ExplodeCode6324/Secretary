/** Main-only consumers of the shared host source contract. */
import {
  listSources,
  sourceRangeCursor,
  readSource,
  readWorldSource,
  type SourceRead,
  type SourceListOptions,
} from "./memory-sources.ts";
import { worldConflicts } from "./world-accept.ts";
import type { WorldAssertion } from "./contracts.ts";
import { worldSnapshotAt, tokens } from "./world-recall.ts";
import { lexicalPlan, normalizedText } from "./memory-lexical.ts";
import type { MemorySearch, SearchOptions } from "./memory-search.ts";
import { hash, type Store } from "./store.ts";

const WORLD_SEARCH_POLICY = "world-search-ranked-v2";

export type MainSearchOptions = Omit<SearchOptions, "kinds"> & {
  kinds?: ("fact" | "input" | "reply" | "task" | "notification")[];
  source?: "both" | "world" | "log";
  history?: boolean;
  subject?: string;
  predicate?: string;
  topic?: string;
  world_cursor?: string;
  log_cursor?: string;
};
export async function searchMainMemory(
  store: Store,
  search: Pick<MemorySearch, "search"> | undefined,
  options: MainSearchOptions,
) {
  if (
    Object.keys(options).some(
      (key) =>
        ![
          "query",
          "mode",
          "from",
          "to",
          "kinds",
          "scope_id",
          "task_id",
          "session_id",
          "limit",
          "cursor",
          "source",
          "history",
          "subject",
          "predicate",
          "topic",
          "world_cursor",
          "log_cursor",
        ].includes(key),
    )
  )
    throw Error("UNSUPPORTED_SOURCE_FILTER");
  const {
    source = "both",
    kinds,
    history,
    subject,
    predicate,
    topic,
    world_cursor,
    log_cursor,
    cursor,
    ...log
  } = options;
  const wantsWorld = source !== "log" && (!kinds || kinds.includes("fact"));
  const wantsLog =
    source !== "world" && (!kinds || kinds.some((k) => k !== "fact"));
  if (!wantsWorld && !wantsLog) throw Error("INVALID_MEMORY_SOURCE");
  if (
    (!wantsWorld &&
      [history, subject, predicate, topic, world_cursor].some(
        (v) => v !== undefined,
      )) ||
    (!wantsLog && [log_cursor, cursor].some((v) => v !== undefined))
  )
    throw Error("UNSUPPORTED_SOURCE_FILTER");
  if (cursor && wantsWorld)
    throw Error("AMBIGUOUS_MEMORY_CURSOR: use world_cursor/log_cursor");
  if (!options.query.trim() || Array.from(options.query).length > 256)
    throw Error("INVALID_SEARCH_QUERY");
  let facts;
  if (wantsWorld) {
    const limit = options.limit ?? 10;
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100)
      throw Error("INVALID_SOURCE_LIMIT");
    const queryHash = hash(
      JSON.stringify([options.query, options.mode ?? "exact"]),
    );
    let continuation:
      | {
          policy: string;
          query: string;
          cursor: string;
          offset: number;
          ranking: string;
        }
      | undefined;
    if (world_cursor) {
      try {
        if (world_cursor.length > 16384) throw Error();
        const decoded = JSON.parse(
          Buffer.from(world_cursor, "base64url").toString(),
        );
        if (
          Object.keys(decoded).sort().join(",") !==
            "cursor,offset,policy,query,ranking" ||
          decoded.policy !== WORLD_SEARCH_POLICY ||
          decoded.query !== queryHash ||
          typeof decoded.cursor !== "string" ||
          !decoded.cursor ||
          !Number.isSafeInteger(decoded.offset) ||
          decoded.offset < 1 ||
          typeof decoded.ranking !== "string" ||
          !/^[a-f0-9]{64}$/.test(decoded.ranking)
        )
          throw Error();
        continuation = decoded;
      } catch {
        throw Error("MEMORY_CURSOR_MISMATCH: start a new range");
      }
    }
    const sourceOptions = {
      source: "world" as const,
      from: options.from,
      to: options.to,
      scope_id: options.scope_id,
      task_id: options.task_id,
      session_id: options.session_id,
      history,
      subject,
      predicate,
      topic,
    };
    // The cursor freezes the initial range, not the last source page. Each call
    // ranks all of that membership; live validity never changes ranking offsets.
    const frozenCursor = sourceRangeCursor(store, {
      ...sourceOptions,
      cursor: continuation?.cursor,
    });
    let page = listSources(store, {
      ...sourceOptions,
      cursor: frozenCursor,
      limit: 100,
      scan_limit: 1000,
    });
    const range = page.range;
    const rows = [...page.rows];
    let scanned = page.coverage.scanned,
      skipped = page.coverage.skipped;
    const unavailable = [...page.coverage.unavailable_ids];
    while (page.next_cursor) {
      page = listSources(store, {
        ...sourceOptions,
        cursor: page.next_cursor,
        limit: 100,
        scan_limit: 1000,
      });
      rows.push(...page.rows);
      scanned += page.coverage.scanned;
      skipped += page.coverage.skipped;
      unavailable.push(...page.coverage.unavailable_ids);
    }
    const snapshot = worldSnapshotAt(
      store,
      page.range.as_of,
      page.range.journal_sequence,
    );
    // Search selection is independent of the automatic recall renderer's byte
    // budget, so an oversized fact still has an identity that can be read.
    const plan = lexicalPlan(options.query, snapshot);
    const ranked = rows
      .map((row) => {
        const entity = snapshot.entities.find(
          (e) => e.id === row.fact?.subject_id,
        );
        const text = [
          typeof row.fact?.value === "string"
            ? row.fact.value
            : JSON.stringify(row.fact?.value),
          row.fact?.predicate_key,
          row.fact?.topic,
          entity?.display_name,
          ...(entity?.aliases ?? []),
        ].join("\n");
        const normalized = normalizedText(
          text,
          options.mode !== "lexical",
        ).value;
        const phrase =
          options.mode === "lexical"
            ? plan.phrase
            : options.query.toLocaleLowerCase("en-US");
        const score =
          options.mode === "lexical"
            ? (normalized.includes(phrase) ? 4 : 0) +
              plan.groups.filter((group) =>
                group.some((term) => normalized.includes(term)),
              ).length /
                Math.max(1, plan.groups.length)
            : Number(normalized.includes(phrase));
        return { ...row, score };
      })
      .filter((row) => row.score > 0)
      .sort(
        (a, b) => b.score - a.score || a.fact_id!.localeCompare(b.fact_id!),
      );
    const ranking = hash(
      JSON.stringify([ranked.map((row) => [row.ref, row.score]), unavailable]),
    );
    if (
      continuation &&
      (continuation.ranking !== ranking || continuation.offset >= ranked.length)
    )
      throw Error(
        "MEMORY_CURSOR_MISMATCH: frozen ranking unavailable; start a new range",
      );
    const offset = continuation?.offset ?? 0;
    const hits = ranked.slice(offset, offset + limit);
    const through = offset + hits.length;
    const remaining = through < ranked.length;
    const selectionComplete =
      page.status !== "not_ready" && !unavailable.length;
    facts = {
      ...page,
      rows: undefined,
      hits,
      status:
        page.status === "not_ready"
          ? "not_ready"
          : !selectionComplete || remaining
            ? "partial"
            : hits.length
              ? "ready"
              : "no_hit",
      complete: selectionComplete && !remaining,
      next_cursor: remaining
        ? Buffer.from(
            JSON.stringify({
              policy: WORLD_SEARCH_POLICY,
              query: queryHash,
              cursor: frozenCursor,
              offset: through,
              ranking,
            }),
          ).toString("base64url")
        : null,
      range: {
        ...range,
        through_id: page.range.through_id,
        through_sequence: page.range.through_sequence,
        search_policy: WORLD_SEARCH_POLICY,
        ranking_digest: ranking,
        after_rank: offset,
        through_rank: through,
      },
      coverage: {
        scanned,
        returned: hits.length,
        skipped,
        unavailable_ids: unavailable,
        unread: remaining,
        selection_complete: selectionComplete,
        matched: ranked.length,
        remaining: ranked.length - through,
      },
      mode: options.mode ?? "exact",
      ambiguities: options.mode === "lexical" ? plan.ambiguities : [],
    };
  }
  const logs = wantsLog
    ? search
      ? await search.search({
          ...log,
          kinds: kinds?.filter(
            (k): k is NonNullable<SearchOptions["kinds"]>[number] =>
              k !== "fact",
          ),
          cursor: log_cursor ?? cursor,
        })
      : {
          status: "not_configured",
          hits: [],
          next_cursor: null,
          complete: false,
          indexed_journal_sequence: null,
        }
    : undefined;
  return { ...(facts ? { facts } : {}), ...(logs ? { logs } : {}) };
}

export function sourceObservation(row: SourceRead) {
  return {
    ref: row.ref,
    source: row.source,
    status: row.status,
    event_id: row.event_id,
    fact_id: row.fact_id,
    body_hash: row.body_hash,
    offset: row.offset,
    next_offset: row.next_offset,
    total_length: row.total_length,
    original_event_ids: row.original_event_ids,
    derived: row.derived,
    ...(row.provenance === "ENVIRONMENT" ? { provenance: row.provenance } : {}),
    current: row.current,
  };
}

/** Only a historical dependency cue selects Log automatically; tools remain available on every turn. */
export function historicalCue(input: string) {
  return /(?:之前|以前|上次|当时|那次|记得|记住|接着|继续|原先|原来|约定|提过|说过|旧的|过去|earlier|previous|last time|remember|continue|as agreed|we discussed|used to|historical)/iu.test(
    input,
  );
}
export async function selectMainLogRecall(
  store: Store,
  search: Pick<MemorySearch, "search"> | undefined,
  input: string,
  resident: string,
  excludedEventIDs: string[],
) {
  const cleaned = input.replace(
    /(?:之前|以前|上次|当时|那次|记得|记住|接着|继续|原先|原来|约定|提过|说过|旧的|过去|\b(?:earlier|previous|last time|remember|continue|as agreed|we discussed|used to|historical)\b)/giu,
    " ",
  );
  const query = Array.from(tokens(cleaned).join(" ")).slice(0, 256).join("");
  if (!query || !historicalCue(input))
    return {
      status: "not_triggered",
      trigger: query ? "no_historical_dependency" : "empty_input",
      query_hash: hash(query),
      hits: [],
      reads: [],
      text: "",
      injected: [],
    };
  if (!search)
    return {
      status: "not_configured",
      trigger: "historical_dependency",
      query_hash: hash(query),
      hits: [],
      reads: [],
      text: "",
      injected: [],
    };
  const result = await search.search({ query, mode: "lexical", limit: 5 });
  const excluded = new Set(excludedEventIDs),
    reads: ReturnType<typeof sourceObservation>[] = [],
    injected: ReturnType<typeof sourceObservation>[] = [],
    text: string[] = [];
  for (const hit of result.hits) {
    // Search already returns ranked, positive lexical matches. A continuation
    // can ask several questions whose answers live in different originals;
    // requiring each original to cover half of the whole question discards all
    // of them. The per-request candidate bound limits automatic contribution;
    // source validity and resident/current-input checks still apply below.
    if (
      excluded.has(hit.event_id) ||
      hit.original_event_ids.some((id) => excluded.has(id))
    )
      continue;
    const row = readSource(store, hit.ref, hit.read_offset, 1000);
    reads.push(sourceObservation(row));
    if (
      !row.body ||
      row.derived ||
      !["ready", "sliced"].includes(row.status) ||
      resident.includes(row.body)
    )
      continue;
    text.push(JSON.stringify({ ...sourceObservation(row), body: row.body }));
    injected.push(sourceObservation(row));
  }
  return {
    ...result,
    hits: result.hits.map(({ snippet: _snippet, ...hit }) => hit),
    trigger: "historical_dependency",
    query_hash: hash(query),
    reads,
    text: text.join("\n"),
    injected,
  };
}

export function validateMainRead(args: Record<string, unknown>) {
  const keys = args.ref
    ? ["ref", "offset", "length"]
    : args.source === "world_pending"
      ? ["cursor", "limit"]
      : args.source === "world_batch"
        ? ["batch_id"]
        : args.source === "consciousness"
          ? []
          : args.source === "tool_result" || args.source === "log"
            ? ["event_id", "offset", "length"]
            : args.source === "world"
              ? args.catalog
                ? ["catalog", "cursor", "limit"]
                : args.fact_id
                  ? ["fact_id", "offset", "length"]
                  : [
                      "subject",
                      "subject_id",
                      "predicate",
                      "topic",
                      "history",
                      "cursor",
                      "limit",
                    ]
              : [];
  if (
    Object.entries(args).some(
      ([key, value]) =>
        value !== undefined && key !== "source" && !keys.includes(key),
    )
  )
    throw Error("UNSUPPORTED_SOURCE_FILTER");
}

const ownerEvidence =
  "Committed Master World edit. world.owner_requested is its original, independent of chat. Attribute to Master via World, never as a chat quote or execution permission. Respect scope, newer evidence and settings.";

// Main only. A later proposal can cite an owner event, but only the original
// assertion was committed in the same journal frame as that UI edit.
function directOwnerEdit(store: Store, row: SourceRead) {
  const { fact, current, original_event_ids } = row;
  if (
    !fact ||
    !current?.constraint_authority ||
    original_event_ids.length !== 1 ||
    fact.evidence_status !== "ACTIVE" ||
    fact.stale ||
    (fact.fresh_until &&
      Date.parse(fact.fresh_until) <= Date.parse(current.as_of))
  )
    return false;
  const sequence = store.firstSequence("WorldAssertion", fact.id);
  return store.projectionFrames[sequence - 1]?.log_records.some(
    (event) =>
      event.event_id === original_event_ids[0] &&
      event.event_type === "world.owner_requested" &&
      event.actor === "MASTER_UI",
  );
}

function withOwnerEvidence(
  store: Store,
  rows: SourceRead[],
  frozenConflicts: ReturnType<typeof worldConflicts> = [],
) {
  const candidates = rows.filter((row) => directOwnerEdit(store, row));
  const at = candidates[0]?.current?.as_of;
  if (!at) return rows;
  // One current conflict check per page, including facts outside the filter
  // and facts introduced after the range was frozen.
  const conflicts = worldConflicts(
    store.all<WorldAssertion>("WorldAssertion"),
    at,
  );
  const blocked = new Set(
    [...frozenConflicts, ...conflicts].flatMap((group) => group.fact_ids),
  );
  const verified = new Set(
    candidates.filter((row) => !blocked.has(row.fact!.id)),
  );
  return rows.map((row) =>
    verified.has(row) ? { ...row, owner_evidence: ownerEvidence } : row,
  );
}

export function readMainRange(store: Store, options: SourceListOptions) {
  const page = listSources(store, options);
  if (page.source !== "world" || options.history || options.as_of) return page;
  return { ...page, rows: withOwnerEvidence(store, page.rows, page.conflicts) };
}

// The body's offset/length is authoritative. Do not duplicate an unsliced
// World value inside its provenance metadata.
function sourceSlice(store: Store, row: SourceRead) {
  if (!row.fact || row.body === undefined) return row;
  const { value: _value, ...fact } = row.fact;
  return {
    ...withOwnerEvidence(store, [row])[0],
    fact: { ...fact, value_in_body: true },
  };
}
export function readMainSource(
  store: Store,
  ref: NonNullable<SourceRead["ref"]>,
  offset?: number,
  length?: number,
) {
  return sourceSlice(store, readSource(store, ref, offset, length));
}
export function readMainWorld(
  store: Store,
  id: string,
  offset?: number,
  length?: number,
) {
  return sourceSlice(store, readWorldSource(store, id, { offset, length }));
}
