/** Only the complete, host-rendered memory_search contract is eligible.
 * Captured shape is immutable. Read permissions are checked again on every
 * page, independently of projection replay. Unknown shapes stay resident. */
import { isDeepStrictEqual as equal } from "node:util";
import type { Execution } from "./contracts.ts";
import type { MainSearchOptions, searchMainMemory } from "./main-memory.ts";
import { assertMatterScope } from "./master-attention.ts";
import { SEARCH_POLICY, type SearchResult } from "./memory-search.ts";
import {
  readSource,
  SOURCE_POLICY,
  sourceIdentity,
  type SourceRef,
  type SourceRead,
} from "./memory-sources.ts";
import { hash, type Store } from "./store.ts";
import { WORLD_POLICY } from "./world-catalog.ts";

type Facts = NonNullable<Awaited<ReturnType<typeof searchMainMemory>>["facts"]>;
function check(condition: unknown): asserts condition {
  if (!condition) throw Error("MEMORY_CONTINUATION_SOURCE_UNAVAILABLE");
}
const count = (v: unknown) => Number.isSafeInteger(v) && Number(v) >= 0;
const digest = (v: unknown) =>
  typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
const iso = (v: string) =>
  typeof v === "string" && new Date(v).toISOString() === v;
const keys = (value: object, list: string) =>
  equal(Object.keys(value).sort(), list.split(" ").sort());

function logShape(page: SearchResult, args: MainSearchOptions) {
  const c = page.coverage,
    r = page.range;
  check(
    c &&
      r &&
      keys(
        page,
        "status mode policy hits next_cursor complete partial indexed_journal_sequence range coverage ambiguities",
      ) &&
      keys(
        r,
        "domain genesis filter_digest journal_sequence journal_digest upper_event_sequence source_upper_journal_sequence current_journal_sequence",
      ) &&
      keys(c, "scanned returned skipped unavailable index_lag unread") &&
      page.policy === SEARCH_POLICY &&
      page.indexed_journal_sequence === r.journal_sequence &&
      count(r.source_upper_journal_sequence) &&
      r.journal_sequence <= r.source_upper_journal_sequence &&
      r.source_upper_journal_sequence <= r.current_journal_sequence &&
      r.filter_digest ===
        hash(
          JSON.stringify([
            args.query,
            args.mode ?? "exact",
            args.from ? new Date(args.from).toISOString() : null,
            args.to ? new Date(args.to).toISOString() : null,
            args.kinds
              ? [...new Set(args.kinds.filter((k) => k !== "fact"))].sort()
              : null,
            args.scope_id ?? null,
            args.task_id ?? null,
            args.session_id ?? null,
          ]),
        ) &&
      c.index_lag === r.source_upper_journal_sequence > r.journal_sequence &&
      equal(c.skipped, []) &&
      c.scanned === page.hits.length &&
      Array.isArray(c.unavailable) &&
      c.unavailable.every(
        (row) =>
          keys(row, "status count") &&
          count(row.count) &&
          [
            "missing_cas",
            "corrupt_cas",
            "unavailable",
            "unsupported_format",
            "retired",
          ].includes(row.status),
      ) &&
      page.partial === !page.complete &&
      (!page.complete || (!c.index_lag && !c.unavailable.length)) &&
      page.status ===
        (page.complete
          ? page.hits.length
            ? "ready"
            : "no_hit"
          : c.index_lag && !page.hits.length
            ? "index_lag"
            : "partial"),
  );
}

function worldShape(page: Facts, args: MainSearchOptions) {
  const c = page.coverage,
    r = page.range;
  check(
    keys(
      page,
      "source status conflicts next_cursor complete range coverage hits mode ambiguities",
    ) &&
      keys(
        r,
        "domain genesis contract_version policy filters journal_sequence journal_digest upper_event_sequence as_of current_journal_sequence current_upper_event_sequence after_sequence through_sequence after_id through_id search_policy ranking_digest after_rank through_rank",
      ) &&
      keys(
        c,
        "scanned returned skipped unavailable_ids unread selection_complete matched remaining",
      ) &&
      equal(page.conflicts, []) &&
      equal(c.unavailable_ids, []) &&
      page.source === "world" &&
      r.contract_version === 1 &&
      r.policy === SOURCE_POLICY + ":" + WORLD_POLICY &&
      r.search_policy === "world-search-ranked-v2" &&
      digest(r.ranking_digest) &&
      iso(r.as_of) &&
      count(r.current_upper_event_sequence) &&
      r.after_sequence === 0 &&
      r.through_sequence === 0 &&
      r.after_id === "" &&
      (r.through_id === "" || /^[0-9a-f-]{36}$/.test(r.through_id)) &&
      equal(r.filters, {
        source: "world",
        from: args.from ? new Date(args.from).toISOString() : null,
        to: args.to ? new Date(args.to).toISOString() : null,
        scope_id: args.scope_id ?? null,
        task_id: args.task_id ?? null,
        session_id: args.session_id ?? null,
        event_kinds: null,
        after_sequence: 0,
        subject: args.subject ?? null,
        predicate: args.predicate ?? null,
        topic: args.topic ?? null,
        fact_id: null,
        history: args.history ?? false,
        as_of: null,
      }) &&
      count(c.scanned) &&
      count(c.skipped) &&
      c.scanned >= c.skipped + c.returned &&
      count(r.after_rank) &&
      r.through_rank === r.after_rank + c.returned &&
      r.through_rank === c.matched &&
      c.remaining === 0 &&
      c.selection_complete === true &&
      page.complete === true &&
      page.status === (page.hits.length ? "ready" : "no_hit"),
  );
}

function checkScope(store: Store, sessionID: string, eventID: string) {
  const event = store.eventById(eventID);
  check(event);
  const scope = event.scope;
  if (scope.task_id || scope.execution_id || scope.session_id)
    assertMatterScope(store, sessionID, scope);
  if (scope.execution_id)
    check(
      store.get<Execution>("Execution", scope.execution_id).retention_state !==
        "RETIRED",
    );
}

function liveHit(
  store: Store,
  sessionID: string,
  ref: SourceRef,
  hit: Facts["hits"][number] | SearchResult["hits"][number],
) {
  const source = readSource(store, ref, "snippet" in hit ? hit.offset : 0, 200);
  check(
    equal(source.ref, ref) &&
      ["ready", "sliced"].includes(source.status) &&
      !source.derived &&
      typeof source.body === "string" &&
      equal(source.original_event_ids, hit.original_event_ids) &&
      source.provenance === hit.provenance &&
      source.occurred_at === hit.occurred_at,
  );
  for (const eventID of source.original_event_ids)
    checkScope(store, sessionID, eventID);
  if ("snippet" in hit) {
    check(
      source.body === hit.snippet &&
        source.body_hash === hit.body_hash &&
        source.event_id === hit.event_id &&
        source.kind === hit.kind &&
        source.scope?.session_id === hit.session_id &&
        (source.scope_id ?? null) === hit.scope_id &&
        (source.task_id ?? null) === hit.task_id &&
        equal(
          (source.related_event_ids ?? []).slice(
            0,
            hit.related_event_ids.length,
          ),
          hit.related_event_ids,
        ) &&
        source.total_length === hit.total_length,
    );
    for (const eventID of hit.related_event_ids)
      checkScope(store, sessionID, eventID);
  } else {
    // Freshness can change. Compare the whole assertion, expose today's
    // validity separately, and never promote an old fact to authorization.
    check(
      source.fact &&
        source.current &&
        source.fact.evidence_status === "ACTIVE" &&
        source.current.evidence_status === "ACTIVE" &&
        source.current.status !== "RETRACTED" &&
        equal({ ...source.fact, stale: hit.fact?.stale }, hit.fact),
    );
  }
  return { ref: source.ref, status: source.status, current: source.current };
}

export function searchSources(
  store: Store,
  sessionID: string,
  text: string,
  args: MainSearchOptions,
  boundary: number,
  live: boolean,
) {
  const value: { facts?: Facts; logs?: SearchResult } = JSON.parse(text);
  check(
    JSON.stringify(value) === text &&
      (value.facts || value.logs) &&
      keys(
        value,
        [
          ...(value.facts ? ["facts"] : []),
          ...(value.logs ? ["logs"] : []),
        ].join(" "),
      ) &&
      !!value.facts ===
        (args.source !== "log" &&
          (!args.kinds || args.kinds.includes("fact"))) &&
      !!value.logs ===
        (args.source !== "world" &&
          (!args.kinds || args.kinds.some((k) => k !== "fact"))) &&
      typeof args.query === "string" &&
      args.query.trim() &&
      (!args.session_id || args.session_id === sessionID),
  );
  const refs: SourceRef[] = [];
  const current: {
    ref?: SourceRef;
    status: SourceRead["status"];
    current?: SourceRead["current"];
  }[] = [];
  for (const page of [value.facts, value.logs]) {
    if (!page) continue;
    const r = page.range;
    check(
      r &&
        digest(r.domain) &&
        digest(r.genesis) &&
        count(r.upper_event_sequence) &&
        count(r.journal_sequence) &&
        count(r.current_journal_sequence) &&
        r.journal_sequence <= r.current_journal_sequence &&
        r.current_journal_sequence <= boundary &&
        store.journalDigestAt(r.journal_sequence) === r.journal_digest &&
        Array.isArray(page.hits) &&
        page.hits.length <= (args.limit ?? 10) &&
        page.mode === (args.mode ?? "exact") &&
        page.next_cursor === null &&
        page.coverage?.returned === page.hits.length &&
        page.coverage.unread === false &&
        typeof page.complete === "boolean" &&
        equal(page.ambiguities, []),
    );
    if (live) {
      const identity = sourceIdentity(store);
      check(identity.domain === r.domain && identity.genesis === r.genesis);
    }
    check("source" in page === (page === value.facts));
    if ("source" in page) worldShape(page, args);
    else logShape(page, args);
    for (const hit of page.hits) {
      const ref = hit.ref;
      check(
        ref &&
          keys(
            ref,
            "version domain genesis source id revision journal_sequence payload_hash",
          ) &&
          ref.version === 1 &&
          ref.domain === r.domain &&
          ref.genesis === r.genesis &&
          digest(ref.payload_hash) &&
          count(ref.journal_sequence) &&
          ref.journal_sequence <= r.journal_sequence &&
          Number.isFinite(hit.score) &&
          Array.isArray(hit.original_event_ids) &&
          hit.original_event_ids.length,
      );
      if ("source" in page) {
        check(
          !("snippet" in hit) &&
            keys(
              hit,
              "source fact_id ref status occurred_at provenance original_event_ids fact current truncated score",
            ) &&
            ref.source === "world" &&
            ref.id === hit.fact_id &&
            ref.journal_sequence === r.journal_sequence &&
            hit.source === "world" &&
            hit.status === "ready" &&
            hit.truncated === false &&
            hit.fact?.evidence_status === "ACTIVE" &&
            typeof hit.fact.stale === "boolean" &&
            hit.current?.evidence_status === "ACTIVE" &&
            keys(
              hit.current,
              "status revision evidence_status as_of effective same_revision constraint_authority replaces_id replaced_by_ids",
            ),
        );
      } else {
        check(
          "snippet" in hit &&
            keys(
              hit,
              "event_id occurred_at kind session_id scope_id task_id snippet offset read_offset match_field matches score ref body_hash original_event_ids related_event_ids provenance derived total_length",
            ) &&
            ref.source === "log" &&
            ref.id === hit.event_id &&
            ref.revision === 1 &&
            hit.derived === false &&
            hit.match_field === "body" &&
            hit.read_offset === hit.offset &&
            count(hit.offset) &&
            Array.isArray(hit.related_event_ids) &&
            Array.isArray(hit.matches) &&
            hit.matches.every(
              (m) =>
                keys(m, "start end") &&
                count(m.start) &&
                count(m.end) &&
                m.end >= m.start &&
                m.end <= hit.total_length,
            ),
        );
      }
      if (live) current.push(liveHit(store, sessionID, ref, hit));
      refs.push(ref);
    }
  }
  check(new Set(refs.map((r) => r.source + ":" + r.id)).size === refs.length);
  return { refs, current };
}
