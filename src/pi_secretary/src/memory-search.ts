import {
  logSourceDocument,
  readLogSource,
  sourceIdentity,
  type SourceRead,
} from "./memory-sources.ts";
import { handledEnvironmentText } from "./input-origin.ts";
import type { Pool, PoolClient } from "pg";
import type {
  Input,
  OperationLogRecord,
  WorldEntity,
  TaskResult,
} from "./contracts.ts";
import { hash, type Store } from "./store.ts";

import {
  lexicalPlan,
  likePattern,
  matchOffsets,
  normalizedText,
  type LexicalPlan,
} from "./memory-lexical.ts";

export const SEARCH_POLICY = 3;
export type SearchKind = "input" | "reply" | "task" | "notification";
export type SearchOptions = {
  query: string;
  mode?: "exact" | "lexical";
  from?: string | null;
  to?: string | null;
  kinds?: SearchKind[] | null;
  scope_id?: string | null;
  task_id?: string | null;
  session_id?: string | null;
  limit?: number;
  cursor?: string | null;
};
export type SearchDocument = {
  event_id: string;
  log_sequence: number;
  occurred_at: string;
  kind: SearchKind;
  session_id: string | null;
  scope_id: string | null;
  task_id: string | null;
  body: string;
  summary: string;
  canonical_id: string;
  original_event_ids: string[];
};
/** Authenticated originals only. Summary remains a separate searchable field. */
export function searchDocument(
  store: Store,
  event: OperationLogRecord,
): SearchDocument | null {
  const source = logSourceDocument(store, event.event_id);
  if (
    source.status !== "ready" ||
    source.derived ||
    !source.kind ||
    !source.body
  )
    return null;
  return {
    event_id: event.event_id,
    log_sequence: event.sequence,
    occurred_at: event.occurred_at,
    kind: source.kind,
    session_id: event.scope.session_id,
    scope_id: source.scope_id ?? null,
    task_id: source.task_id ?? null,
    body: source.body,
    summary: source.summary ?? "",
    canonical_id:
      source.kind === "task"
        ? hash(
            JSON.stringify([
              source.task_id,
              store.read<TaskResult>(event.payload).execution_id,
              source.body_hash,
            ]),
          )
        : event.event_id,
    original_event_ids: source.original_event_ids,
  };
}

export function bodyChunks(body: string) {
  const chars = Array.from(body),
    chunks: { body: string; offset: number }[] = [];
  for (let start = 0; start < chars.length;) {
    let end = start,
      bytes = 0;
    while (end < chars.length && (bytes < 2048 || end - start < 257))
      bytes += Buffer.byteLength(chars[end++]);
    chunks.push({ body: chars.slice(start, end).join(""), offset: start });
    if (end === chars.length) break;
    start = end - 256;
  }
  return chunks;
}

export function readLog(
  store: Store,
  eventID?: string | null,
  offset = 0,
  length = 2000,
) {
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    !Number.isSafeInteger(length) ||
    length < 1 ||
    length > 4000
  )
    throw Error("INVALID_LOG_SLICE");
  if (!eventID)
    return {
      events: store.logs.slice(-20).map((e) => ({
        event_id: e.event_id,
        event_type: e.event_type,
        occurred_at: e.occurred_at,
        scope: e.scope,
      })),
      truncated: store.logs.length > 20,
    };
  return readLogSource(store, eventID, offset, length);
}

function validate(options: SearchOptions) {
  if (
    Object.keys(options).some(
      (k) =>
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
        ].includes(k),
    )
  )
    throw Error("UNSUPPORTED_SEARCH_FILTER");
  const limit = options.limit ?? 10;
  if (
    !options.query?.trim() ||
    Array.from(options.query).length > 256 ||
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 20 ||
    !["exact", "lexical"].includes(options.mode ?? "exact")
  )
    throw Error("INVALID_MEMORY_SEARCH");
  for (const date of [options.from, options.to])
    if (
      date &&
      (!/(Z|[+-]\d\d:\d\d)$/.test(date) || !Number.isFinite(Date.parse(date)))
    )
      throw Error("INVALID_SEARCH_TIME");
  if (
    options.from &&
    options.to &&
    Date.parse(options.from) >= Date.parse(options.to)
  )
    throw Error("INVALID_SEARCH_TIME");
  if (
    options.kinds?.some(
      (k) => !["input", "reply", "task", "notification"].includes(k),
    )
  )
    throw Error("INVALID_SEARCH_KIND");
  for (const key of [options.scope_id, options.task_id, options.session_id])
    if (
      key &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        key,
      )
    )
      throw Error("INVALID_SEARCH_FILTER");
}
type SearchCursor = ReturnType<typeof sourceIdentity> & {
  policy: number;
  filter_digest: string;
  journal_sequence: number;
  journal_digest: string;
  upper_event_sequence: number;
  source_upper_journal_sequence: number;
  plan: LexicalPlan;
  after: { score: number; occurred_at: string; event_id: string } | null;
};
function binding(options: SearchOptions) {
  return hash(
    JSON.stringify([
      options.query,
      options.mode ?? "exact",
      options.from ? new Date(options.from).toISOString() : null,
      options.to ? new Date(options.to).toISOString() : null,
      options.kinds ? [...new Set(options.kinds)].sort() : null,
      options.scope_id ?? null,
      options.task_id ?? null,
      options.session_id ?? null,
    ]),
  );
}
function planAt(
  store: Store,
  options: SearchOptions,
  watermark: number,
): LexicalPlan {
  return (options.mode ?? "exact") === "exact"
    ? { phrase: options.query, groups: [[options.query]], ambiguities: [] }
    : lexicalPlan(options.query, {
        ready: store.recordsAt("WorldGenesis", watermark).length === 1,
        entities: store.recordsAt<WorldEntity>("WorldEntity", watermark),
        facts: [],
      });
}
function decodeCursor(
  store: Store,
  options: SearchOptions,
): SearchCursor | undefined {
  if (!options.cursor) return;
  try {
    const c = JSON.parse(
      Buffer.from(options.cursor, "base64url").toString(),
    ) as SearchCursor;
    const identity = sourceIdentity(store);
    if (
      c.policy !== SEARCH_POLICY ||
      c.domain !== identity.domain ||
      c.genesis !== identity.genesis ||
      c.filter_digest !== binding(options) ||
      !Number.isSafeInteger(c.journal_sequence) ||
      c.journal_sequence < 0 ||
      c.journal_sequence > store.sequence ||
      c.journal_digest !== store.journalDigestAt(c.journal_sequence) ||
      !Number.isSafeInteger(c.upper_event_sequence) ||
      c.upper_event_sequence > store.eventSequence ||
      !Number.isSafeInteger(c.source_upper_journal_sequence) ||
      c.source_upper_journal_sequence < c.journal_sequence ||
      c.source_upper_journal_sequence > store.sequence ||
      JSON.stringify(c.plan) !==
        JSON.stringify(planAt(store, options, c.journal_sequence)) ||
      !Array.isArray(c.plan.groups) ||
      c.plan.groups.some(
        (g) => !Array.isArray(g) || g.some((t) => typeof t !== "string"),
      ) ||
      typeof c.plan.phrase !== "string" ||
      !c.after ||
      !Number.isFinite(c.after.score) ||
      !Number.isFinite(Date.parse(c.after.occurred_at)) ||
      !/^[0-9a-f-]{36}$/i.test(c.after.event_id)
    )
      throw Error();
    return c;
  } catch {
    throw Error("INVALID_SEARCH_CURSOR");
  }
}
/** SQL operates on the complete derived body: term coverage is document-wide,
 * including distant chunks. All patterns are parameters with literal escaping. */
export function searchQuery(
  sourceID: string,
  options: SearchOptions,
  cursor?: SearchCursor,
) {
  validate(options);
  const plan = cursor?.plan ?? lexicalPlan(options.query);
  const values: unknown[] = [
    sourceID,
    options.from ?? null,
    options.to ?? null,
    options.kinds ?? null,
    options.scope_id ?? null,
    options.task_id ?? null,
    options.session_id ?? null,
    cursor?.journal_sequence ?? Number.MAX_SAFE_INTEGER,
    cursor?.upper_event_sequence ?? Number.MAX_SAFE_INTEGER,
  ];
  const param = (v: unknown) => {
    values.push(v);
    return `$${values.length}`;
  };
  const match = (column: string, term: string) =>
    `${column} ILIKE ${param(likePattern(term))} ESCAPE '\\'`;
  let score: string;
  const candidates: string[] = [];
  if ((options.mode ?? "exact") === "exact") {
    const p = param(likePattern(options.query));
    candidates.push(
      `d.body ILIKE ${p} ESCAPE '\\'`,
      `d.summary ILIKE ${p} ESCAPE '\\'`,
    );
    score = `(CASE WHEN d.body ILIKE ${p} ESCAPE '\\' THEN 2 WHEN d.summary ILIKE ${p} ESCAPE '\\' THEN 1 ELSE 0 END)`;
  } else {
    const coverage = plan.groups.map(
      (g) =>
        `(CASE WHEN (${g
          .map((t) => {
            const condition = match("d.normalized_body", t);
            candidates.push(condition);
            return condition;
          })
          .join(" OR ")}) THEN 1 ELSE 0 END)`,
    );
    const summary = plan.groups.map(
      (g) =>
        `(CASE WHEN (${g
          .map((t) => {
            const condition = match("d.normalized_summary", t);
            candidates.push(condition);
            return condition;
          })
          .join(" OR ")}) THEN 1 ELSE 0 END)`,
    );
    score = `(CASE WHEN ${match("d.normalized_body", plan.phrase)} THEN 4000000 ELSE 0 END + 1000000 * (${coverage.join(" + ") || "0"}) / ${Math.max(1, plan.groups.length)} + 1000 * (${summary.join(" + ") || "0"}) / ${Math.max(1, plan.groups.length)})`;
  }
  const after = cursor?.after;
  const continuation = after
    ? `WHERE (score,occurred_at,event_id) < (${param(after.score)}::integer,${param(after.occurred_at)}::timestamptz,${param(after.event_id)}::uuid)`
    : "";
  return {
    text: `WITH scored AS (
      SELECT d.*, ${score}::integer AS score FROM mem.document d
      WHERE d.source_id=$1 AND d.journal_sequence <= $8 AND d.log_sequence <= $9
        AND (${candidates.join(" OR ")})
        AND ($2::timestamptz IS NULL OR d.occurred_at >= $2) AND ($3::timestamptz IS NULL OR d.occurred_at < $3)
        AND ($4::text[] IS NULL OR d.kind=ANY($4)) AND ($5::uuid IS NULL OR d.scope_id=$5)
        AND ($6::uuid IS NULL OR d.task_id=$6) AND ($7::uuid IS NULL OR d.session_id=$7)
    ), canonical AS (
      SELECT DISTINCT ON (canonical_id) * FROM scored WHERE score > 0
      ORDER BY canonical_id,score DESC,log_sequence ASC,event_id ASC
    ) SELECT * FROM canonical ${continuation} ORDER BY score DESC,occurred_at DESC,event_id DESC LIMIT ${param((options.limit ?? 10) + 1)}`,
    values,
  };
}

/** A HOST input is only readable after delivery. Index the original acceptance
 * at its handling watermark, including when PG passed acceptance before delivery.
 * Rebuild uses the same watermark so an older search cursor never gains a row. */
function* indexEvents(store: Store, frame: Store["projectionFrames"][number]) {
  for (const event of frame.log_records) {
    if (
      event.event_type === "input.accepted" &&
      event.actor === "HOST" &&
      frame.mutations.some(
        (m) =>
          m.object_type === "Input" &&
          m.snapshot.sha256 === event.payload.sha256 &&
          store.find<Input>("Input", m.object_id)?.producer === "ENVIRONMENT",
      )
    )
      continue;
    yield event;
    if (event.event_type !== "input.handled") continue;
    for (const mutation of frame.mutations) {
      if (mutation.object_type !== "Input") continue;
      const input = store.find<Input>("Input", mutation.object_id);
      if (input?.producer !== "ENVIRONMENT" || input.state !== "HANDLED")
        continue;
      // A missing original must fail this batch and leave the watermark
      // behind until recovery. Never mark unindexed HOST text as searchable.
      const original = handledEnvironmentText(store, input, frame.sequence);
      if (original?.handledSequence === frame.sequence) yield original.event;
    }
  }
}

/** Disposable SQL projection. The journal and CAS remain the only history authority. */
export class MemorySearch {
  state:
    "not_configured" | "not_migrated" | "rebuilding" | "ready" | "unavailable" =
    "not_migrated";
  indexedSequence = 0;
  private initialized = false;
  private work?: Promise<void>;
  private error?: string;
  constructor(
    readonly store: Store,
    readonly pool: Pool | undefined,
  ) {
    if (!pool) this.state = "not_configured";
  }
  get sourceID() {
    return this.store.projectionFrames[0]?.digest ?? hash("empty-journal");
  }
  status() {
    return {
      status: this.state,
      indexed_journal_sequence: this.indexedSequence,
      partial: this.indexedSequence < this.store.sequence,
      ...(this.error ? { error: this.error } : {}),
    };
  }
  async advance() {
    if (!this.pool) {
      this.state = "not_configured";
      return;
    }
    if (this.work) return this.work;
    this.work = this.project()
      .catch((error) => {
        this.state =
          (error as { code?: string }).code === "42P01"
            ? "not_migrated"
            : "unavailable";
        this.error = String((error as Error).message);
        this.initialized = false;
      })
      .finally(() => {
        this.work = undefined;
      });
    return this.work;
  }
  private async project() {
    const db = await this.pool!.connect();
    try {
      if (!this.initialized) {
        const { rows } = await db.query(
          `SELECT p.*,(SELECT count(*) FROM mem.document) AS actual_documents,(SELECT count(*) FROM mem.chunk) AS actual_chunks FROM mem.checkpoint p`,
        );
        const p = rows[0],
          frame = this.store.projectionFrames.find(
            (f) => f.sequence === Number(p?.journal_sequence),
          );
        if (
          !p ||
          p.source_id !== this.sourceID ||
          p.policy_version !== SEARCH_POLICY ||
          !frame ||
          frame.digest !== p.journal_digest ||
          p.actual_documents !== p.document_count ||
          p.actual_chunks !== p.chunk_count
        ) {
          this.state = "rebuilding";
          await db.query("BEGIN");
          await db.query(
            "TRUNCATE mem.chunk,mem.document,mem.checkpoint,mem.unavailable",
          );
          await db.query("COMMIT");
          this.indexedSequence = 0;
        } else this.indexedSequence = Number(p.journal_sequence);
        this.initialized = true;
      }
      const frames = this.store.projectionFrames
        .filter((f) => f.sequence > this.indexedSequence)
        .slice(0, 100);
      if (frames.length) {
        await db.query("BEGIN");
        for (const frame of frames)
          for (const event of indexEvents(this.store, frame)) {
            if (event.event_type === "input.withdrawn") {
              const input = this.store.read<Input>(event.payload);
              const accepted = [...this.store.inputAcceptedEventIDs(input.id)];
              // Cascading chunk deletion also removes attachment-associated projections.
              await db.query(
                "DELETE FROM mem.document WHERE source_id=$1 AND (event_id=ANY($2::uuid[]) OR original_event_ids && $2::uuid[])",
                [this.sourceID, accepted],
              );
              await db.query(
                "DELETE FROM mem.unavailable WHERE source_id=$1 AND event_id=ANY($2::uuid[])",
                [this.sourceID, accepted],
              );
            }
            const doc = searchDocument(this.store, event);
            if (!doc) {
              if (
                [
                  "input.accepted",
                  "execution.finished",
                  "feedback.delivered",
                  "notification.queued",
                  "main.message",
                ].includes(event.event_type)
              ) {
                const source = logSourceDocument(this.store, event.event_id);
                if (
                  [
                    "missing_cas",
                    "corrupt_cas",
                    "unavailable",
                    "unsupported_format",
                    "retired",
                  ].includes(source.status)
                )
                  await db.query(
                    `INSERT INTO mem.unavailable VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT DO NOTHING`,
                    [
                      this.sourceID,
                      event.event_id,
                      frame.sequence,
                      event.occurred_at,
                      source.kind ??
                        (
                          {
                            "input.accepted": "input",
                            "execution.finished": "task",
                            "feedback.delivered": "task",
                            "notification.queued": "notification",
                          } as Record<string, string>
                        )[event.event_type] ??
                        null,
                      source.scope_id ?? null,
                      source.task_id ?? event.scope.task_id,
                      event.scope.session_id,
                      source.status,
                    ],
                  );
              }
              continue;
            }
            await db.query(
              `INSERT INTO mem.document (source_id,event_id,log_sequence,occurred_at,kind,session_id,scope_id,task_id,body_hash,body,summary,normalized_body,normalized_summary,canonical_id,original_event_ids,journal_sequence)
               VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) ON CONFLICT DO NOTHING`,
              [
                this.sourceID,
                doc.event_id,
                doc.log_sequence,
                doc.occurred_at,
                doc.kind,
                doc.session_id,
                doc.scope_id,
                doc.task_id,
                hash(doc.body),
                doc.body,
                doc.summary,
                normalizedText(doc.body).value,
                normalizedText(doc.summary).value,
                doc.canonical_id,
                doc.original_event_ids,
                frame.sequence,
              ],
            );
            const chunks = bodyChunks(doc.body);
            for (let n = 0; n < chunks.length; n++)
              await db.query(
                "INSERT INTO mem.chunk VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",
                [
                  this.sourceID,
                  doc.event_id,
                  n,
                  chunks[n].offset,
                  chunks[n].body,
                ],
              );
          }
        const last = frames.at(-1)!;
        await db.query(
          `INSERT INTO mem.checkpoint SELECT true,$1,$2,$3,$4,(SELECT count(*) FROM mem.document),(SELECT count(*) FROM mem.chunk)
          ON CONFLICT(singleton) DO UPDATE SET source_id=EXCLUDED.source_id,policy_version=EXCLUDED.policy_version,journal_sequence=EXCLUDED.journal_sequence,journal_digest=EXCLUDED.journal_digest,document_count=EXCLUDED.document_count,chunk_count=EXCLUDED.chunk_count`,
          [this.sourceID, SEARCH_POLICY, last.sequence, last.digest],
        );
        await db.query("COMMIT");
        this.indexedSequence = last.sequence;
      }
      this.state =
        this.indexedSequence >= this.store.sequence ? "ready" : "rebuilding";
      this.error = undefined;
    } catch (error) {
      await db.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      db.release();
    }
  }
  async catchUp() {
    // Finite snapshot: new business commits cannot create an unbounded settle loop.
    const target = this.store.sequence;
    do {
      await this.advance();
    } while (this.initialized && this.indexedSequence < target);
  }
  async idle() {
    await this.work;
  }
  invalidate() {
    this.initialized = false;
    this.state = "rebuilding";
  }
  unavailable(error: unknown) {
    this.initialized = false;
    this.state = "unavailable";
    this.error = String(error);
  }
  async search(options: SearchOptions): Promise<SearchResult> {
    validate(options);
    let cursor = decodeCursor(this.store, options);
    // Capture a SQL snapshot first; background advance must not alter the reported
    // watermark or the canonical membership of this page.
    if (!this.pool)
      return {
        ...this.status(),
        status: "not_configured",
        indexed_journal_sequence: null,
        policy: SEARCH_POLICY,
        hits: [] as SearchHit[],
        next_cursor: null,
        complete: false,
      };
    let db: PoolClient | undefined;
    try {
      db = await this.pool.connect();
      await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
      await db.query("SET LOCAL statement_timeout=5000");
      const checkpoint = (
        await db.query("SELECT * FROM mem.checkpoint WHERE source_id=$1", [
          this.sourceID,
        ])
      ).rows[0];
      if (!checkpoint || checkpoint.policy_version !== SEARCH_POLICY) {
        await db.query("COMMIT");
        void this.advance();
        return {
          ...this.status(),
          status: "rebuilding",
          indexed_journal_sequence: null,
          policy: SEARCH_POLICY,
          hits: [] as SearchHit[],
          next_cursor: null,
          complete: false,
        };
      }
      const queriedWatermark = Number(checkpoint.journal_sequence);
      if (cursor && queriedWatermark < cursor.journal_sequence)
        throw Error("SEARCH_CURSOR_INDEX_BEHIND");
      if (!cursor) {
        const upper =
          this.store.projectionFrames
            .filter((f) => f.sequence <= queriedWatermark)
            .flatMap((f) => f.log_records)
            .at(-1)?.sequence ?? 0;
        cursor = {
          ...sourceIdentity(this.store),
          policy: SEARCH_POLICY,
          filter_digest: binding(options),
          journal_sequence: queriedWatermark,
          journal_digest: checkpoint.journal_digest,
          upper_event_sequence: upper,
          source_upper_journal_sequence: this.store.sequence,
          plan: planAt(this.store, options, queriedWatermark),
          after: null,
        };
      }
      if (
        this.store.journalDigestAt(cursor.journal_sequence) !==
        cursor.journal_digest
      )
        throw Error("SEARCH_INDEX_IDENTITY_MISMATCH");
      const unavailable = (
        await db.query(
          `SELECT status,count(*)::integer AS count FROM mem.unavailable
        WHERE source_id=$1 AND journal_sequence <= $2
        AND ($3::timestamptz IS NULL OR occurred_at >= $3) AND ($4::timestamptz IS NULL OR occurred_at < $4)
        AND ($5::text[] IS NULL OR kind=ANY($5) OR kind IS NULL) AND ($6::uuid IS NULL OR scope_id=$6 OR scope_id IS NULL)
        AND ($7::uuid IS NULL OR task_id=$7 OR task_id IS NULL) AND ($8::uuid IS NULL OR session_id=$8)
        GROUP BY status ORDER BY status`,
          [
            this.sourceID,
            cursor.journal_sequence,
            options.from ?? null,
            options.to ?? null,
            options.kinds ?? null,
            options.scope_id ?? null,
            options.task_id ?? null,
            options.session_id ?? null,
          ],
        )
      ).rows;
      const { rows } = await db.query(
        searchQuery(this.sourceID, options, cursor),
      );
      await db.query("COMMIT");
      const limit = options.limit ?? 10,
        scanned = rows.slice(0, limit),
        hits: SearchHit[] = [],
        skipped: { event_id: string; status: string }[] = [];
      for (const row of scanned) {
        const source = logSourceDocument(this.store, row.event_id);
        if (
          source.status !== "ready" ||
          source.derived ||
          !source.body ||
          source.body_hash !== row.body_hash
        ) {
          skipped.push({
            event_id: row.event_id,
            status:
              source.status === "ready" ? "changed_original" : source.status,
          });
          continue;
        }
        const exact = (options.mode ?? "exact") === "exact";
        const offsets = matchOffsets(source.body, cursor.plan, exact);
        const summaryMatch = !offsets.length && !!source.summary;
        const text = summaryMatch ? source.summary! : source.body;
        const matches = summaryMatch
          ? matchOffsets(text, cursor.plan, exact)
          : offsets;
        const start = Math.max(0, (matches[0]?.start ?? 0) - 50);
        hits.push({
          event_id: row.event_id,
          occurred_at: new Date(row.occurred_at).toISOString(),
          kind: row.kind,
          session_id: row.session_id,
          scope_id: row.scope_id,
          task_id: row.task_id,
          snippet: Array.from(text)
            .slice(start, start + 200)
            .join(""),
          offset: start,
          read_offset: summaryMatch ? 0 : start,
          match_field: summaryMatch ? "summary" : "body",
          matches,
          score: Number(row.score),
          ref: source.ref!,
          body_hash: source.body_hash!,
          original_event_ids: source.original_event_ids,
          related_event_ids: source.related_event_ids ?? [],
          provenance: source.provenance,
          derived: summaryMatch,
          total_length: Array.from(source.body).length,
        });
      }
      const last = scanned.at(-1);
      const next_cursor =
        rows.length > limit && last
          ? Buffer.from(
              JSON.stringify({
                ...cursor,
                after: {
                  score: Number(last.score),
                  occurred_at: new Date(last.occurred_at).toISOString(),
                  event_id: last.event_id,
                },
              }),
            ).toString("base64url")
          : null;
      const lag =
        cursor.journal_sequence < cursor.source_upper_journal_sequence;
      const partial =
        lag ||
        !!next_cursor ||
        unavailable.length > 0 ||
        skipped.length > 0 ||
        !!this.error;
      const result: SearchResult = {
        status: partial
          ? hits.length
            ? "partial"
            : this.error
              ? "unavailable"
              : lag
                ? "index_lag"
                : "partial"
          : hits.length
            ? "ready"
            : "no_hit",
        mode: options.mode ?? "exact",
        policy: SEARCH_POLICY,
        hits,
        next_cursor,
        complete: !partial,
        partial,
        indexed_journal_sequence: cursor.journal_sequence,
        range: {
          ...sourceIdentity(this.store),
          filter_digest: cursor.filter_digest,
          journal_sequence: cursor.journal_sequence,
          journal_digest: cursor.journal_digest,
          upper_event_sequence: cursor.upper_event_sequence,
          source_upper_journal_sequence: cursor.source_upper_journal_sequence,
          current_journal_sequence: this.store.sequence,
        },
        coverage: {
          scanned: scanned.length,
          returned: hits.length,
          skipped,
          unavailable,
          index_lag: lag,
          unread: !!next_cursor,
        },
        ambiguities: cursor.plan.ambiguities,
      };
      void this.advance();
      return result;
    } catch (error) {
      await db?.query("ROLLBACK").catch(() => {});
      if (/SEARCH_CURSOR|SEARCH_INDEX_IDENTITY/.test(String(error)))
        throw error;
      return {
        status:
          (error as { code?: string }).code === "57014"
            ? "search_timeout"
            : (error as { code?: string }).code === "42P01"
              ? "not_migrated"
              : "unavailable",
        hits: [] as SearchHit[],
        next_cursor: options.cursor ?? null,
        complete: false,
        partial: true,
        indexed_journal_sequence: cursor?.journal_sequence ?? null,
        policy: SEARCH_POLICY,
      };
    } finally {
      db?.release();
    }
  }
}
export type SearchHit = {
  event_id: string;
  occurred_at: string;
  kind: SearchKind;
  session_id: string | null;
  scope_id: string | null;
  task_id: string | null;
  snippet: string;
  offset: number;
  read_offset: number;
  match_field: "body" | "summary";
  matches: { start: number; end: number }[];
  score: number;
  ref: NonNullable<SourceRead["ref"]>;
  body_hash: string;
  original_event_ids: string[];
  related_event_ids: string[];
  provenance?: string;
  derived: boolean;
  total_length: number;
};

export type SearchResult = {
  status:
    | "not_configured"
    | "not_migrated"
    | "rebuilding"
    | "ready"
    | "no_hit"
    | "index_lag"
    | "partial"
    | "search_timeout"
    | "unavailable";
  hits: SearchHit[];
  next_cursor: string | null;
  complete: boolean;
  partial?: boolean;
  policy?: number;
  mode?: "exact" | "lexical";
  error?: string;
  indexed_journal_sequence: number | null;
  range?: ReturnType<typeof sourceIdentity> & {
    filter_digest: string;
    journal_sequence: number;
    journal_digest: string;
    upper_event_sequence: number;
    source_upper_journal_sequence: number;
    current_journal_sequence: number;
  };
  coverage?: {
    scanned: number;
    returned: number;
    skipped: { event_id: string; status: string }[];
    unavailable: { status: string; count: number }[];
    index_lag: boolean;
    unread: boolean;
  };
  ambiguities?: LexicalPlan["ambiguities"];
};
