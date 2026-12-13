/** Persisted read witnesses only: no source search/read, index refresh, provider,
 * maintenance drain or product-state mutation. Reading is not correct use. */
import type { App } from "./app.ts";
import type {
  MainPromptSnapshot,
  CompactionJob,
  SettingsApplication,
  Context,
  ModelCall,
  ObjectRef,
  OperationLogRecord,
} from "./contracts.ts";
import { ApiError } from "./api/protocol.ts";
import { hash } from "./store.ts";
import { contentText } from "@earendil-works/pi-ai";
import { isVerifiedTurnContextMessage } from "./turn-context.ts";

type Value = Record<string, any>;
type Owner = {
  id: string;
  kind: "main" | "tool" | "maintenance";
  session: string;
  value:
    | MainPromptSnapshot
    | CompactionJob
    | SettingsApplication
    | OperationLogRecord;
  ref?: ObjectRef;
  loop: string;
  tool?: string;
  toolCall?: string;
  argumentHash?: string;
};
type Projection = {
  frame: number;
  owners: Map<string, Owner>;
  contexts: Map<string, Context>;
  calls: Map<string, ModelCall>;
  payloads: Map<string, Value>;
};
const projections = new WeakMap<App["store"], Projection>();
const MAX = 20;
const MAX_BYTES = 16 * 1024 * 1024;
const refView = (ref?: ObjectRef | null) =>
  ref
    ? {
        content_version: ref.sha256,
        bytes: String(ref.bytes),
        media_type: ref.media_type,
      }
    : null;
// Explicit metadata allowlist. In particular no text/body/value/query/snippet,
// free-form error, reason, scope, entity names, tool arguments or CAS path.
export const RECALL_METADATA_FIELDS = {
  string:
    "status source_status role facts logs source event_id fact_id id domain genesis payload_hash body_hash query_hash policy profile_mode recall_mode trigger selection_hash source_hash supplement_hash supplement_policy version mode as_of journal_digest filter_digest through_id after_id match_field kind provenance evidence_status replaces_id source_id item_id source_ref semantic_at text_hash tool_name session_id task_id scope_id from to argument_hash tool_call_id reference_status carrier_status request_status observation meaning reason_hash continuation_event_id".split(
      " ",
    ),
  number:
    "contract_version revision journal_sequence world_journal_sequence indexed_journal_sequence upper_event_sequence source_upper_journal_sequence current_journal_sequence current_upper_event_sequence after_sequence through_sequence offset next_offset total_length read_offset match_offset score scanned returned count end source_end completed batch chunks hit_count read_count selected_count injected_count profile_count range_count entry_count observation_count slice_count page_count request_count policy_version segment_index".split(
      " ",
    ),
  boolean:
    "effective same_revision constraint_authority derived complete partial truncated unread index_lag required injection_capacity_deferred has_more metadata_truncated".split(
      " ",
    ),
  list: "original_event_ids replaced_by_ids item_ids".split(" "),
  object: "ref current range coverage filters sources".split(" "),
};
function metadata(value: unknown, depth = 0): Value {
  const input = value && typeof value === "object" ? (value as Value) : {};
  const out: Value = {};
  let truncated = false;
  for (const key of RECALL_METADATA_FIELDS.string)
    if (typeof input[key] === "string") {
      if (input[key].length <= 256) out[key] = input[key];
      else truncated = true;
    }
  if (typeof input.version === "number") out.version = input.version;
  if (typeof input.policy === "number") out.policy = input.policy;
  for (const key of RECALL_METADATA_FIELDS.number)
    if (
      input[key] === null ||
      (typeof input[key] === "number" && Number.isFinite(input[key]))
    )
      out[key] = input[key];
  for (const key of RECALL_METADATA_FIELDS.boolean)
    if (typeof input[key] === "boolean") out[key] = input[key];
  for (const key of RECALL_METADATA_FIELDS.list)
    if (Array.isArray(input[key])) {
      out[key] = input[key]
        .slice(0, MAX)
        .filter((s: unknown) => typeof s === "string" && s.length <= 256);
      if (input[key].length !== out[key].length) truncated = true;
    }
  if (depth < 4)
    for (const key of RECALL_METADATA_FIELDS.object)
      if (input[key] && typeof input[key] === "object")
        out[key] = metadata(input[key], depth + 1);
  if (input.filters && typeof input.filters === "object")
    out.filter_digest = hash(JSON.stringify(input.filters));
  if (depth >= 4 && RECALL_METADATA_FIELDS.object.some((key) => input[key]))
    truncated = true;
  if (typeof input.reason === "string") out.reason_hash = hash(input.reason);
  if (truncated) out.metadata_truncated = true;
  return out;
}
function read(
  app: App,
  ref?: ObjectRef | null,
): { status: string; value: Value } {
  if (!ref) return { status: "unavailable", value: {} };
  if (ref.bytes > MAX_BYTES)
    return { status: "capacity_unavailable", value: {} };
  try {
    const value = app.store.read<Value>(ref);
    return value && typeof value === "object" && !Array.isArray(value)
      ? { status: "available", value }
      : { status: "unavailable", value: {} };
  } catch {
    return { status: "unavailable", value: {} };
  }
}
function advance(app: App) {
  let p = projections.get(app.store);
  if (!p)
    projections.set(
      app.store,
      (p = {
        frame: 0,
        owners: new Map(),
        contexts: new Map(),
        calls: new Map(),
        payloads: new Map(),
      }),
    );
  while (p.frame < app.store.projectionFrames.length) {
    const frame = app.store.projectionFrames[p.frame++];
    for (const m of frame.mutations) {
      if (m.object_type === "Context")
        p.contexts.set(m.object_id, app.store.read(m.snapshot));
      else if (m.object_type === "ModelCall")
        p.calls.set(m.object_id, app.store.read(m.snapshot));
      else if (
        ["MainPromptSnapshot", "CompactionJob", "SettingsApplication"].includes(
          m.object_type,
        )
      ) {
        const v = app.store.read<
          MainPromptSnapshot | CompactionJob | SettingsApplication
        >(m.snapshot);
        p.owners.set(v.id, {
          id: v.id,
          kind: v.record_type === "MainPromptSnapshot" ? "main" : "maintenance",
          session: v.session_id,
          value: v,
          ref:
            v.record_type === "MainPromptSnapshot"
              ? v.recall_ref
              : v.supplement_ref,
          loop: v.id,
        });
      }
    }
    for (const e of frame.log_records) {
      if (e.event_type === "model.payload") {
        const v = read(app, e.payload);
        if (v.status === "available") p.payloads.set(v.value.call_id, v.value);
      }
      if (e.event_type !== "main.tool.result") continue;
      const v = read(app, e.payload).value;
      const match =
        typeof v.key === "string"
          ? /:((?:memory_)(?:search|read|list)):([a-f0-9]{64})$/.exec(v.key)
          : null;
      if (match && e.scope.session_id)
        p.owners.set(e.event_id, {
          id: e.event_id,
          kind: "tool",
          session: e.scope.session_id,
          value: e,
          ref: e.payload,
          loop: v.key.split(":")[0],
          tool: match[1],
          toolCall: v.key.slice(
            v.key.indexOf(":", v.key.indexOf(":") + 1) + 1,
            match.index,
          ),
          argumentHash: match[2],
        });
    }
  }
  return p;
}
type Row = {
  category: string;
  metadata: Value;
  reference: ReturnType<typeof refView>;
};
const row = (
  category: string,
  value: unknown,
  ref?: ObjectRef | null,
): Row => ({ category, metadata: metadata(value), reference: refView(ref) });
function recorded(app: App, owner: Owner) {
  const result = read(app, owner.ref);
  if (owner.kind !== "tool" || result.status !== "available") return result;
  try {
    const content = result.value.result?.content;
    const text = Array.isArray(content)
      ? content
          .filter((p: Value) => p.type === "text")
          .map((p: Value) => p.text)
          .join("")
      : "";
    const value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value)
      ? { status: "available", value }
      : { status: "unavailable", value: {} };
  } catch {
    return { status: "unavailable", value: {} };
  }
}
function observations(app: App, owner: Owner, v: Value): Row[] {
  const rows: Row[] = [];
  const add = (category: string, values: unknown) => {
    if (Array.isArray(values))
      for (const value of values) rows.push(row(category, value));
  };
  const source = (category: string, value: Value | undefined) => {
    if (!value) return;
    rows.push(row(category, { ...value, has_more: !!value.next_cursor }));
    add(category + ".hit", value.hits ?? value.rows);
    add(category + ".skipped", value.coverage?.skipped);
    add(
      category + ".unavailable",
      value.coverage?.unavailable ?? value.coverage?.unavailable_ids,
    );
  };
  if (owner.kind === "main") {
    source("world.query", v);
    add("world.selected", v.world_selected);
    add(
      "world.profile",
      v.profile_refs?.map((ref: Value) => ({ ref })),
    );
    add(
      "world.injected",
      v.injected_fact_ids?.map((fact_id: string) => ({ fact_id })),
    );
    source("log.query", v.logs);
    add("log.read", v.logs?.reads);
    add("log.selected", v.logs?.selected);
    add("log.injected", v.logs?.injected);
  } else if (owner.kind === "tool") {
    source("tool.result", v);
    source("world.query", v.facts);
    source("log.query", v.logs);
    if (v.continuation)
      rows.push(
        row("tool.continuation", {
          continuation_event_id: v.continuation.event_id,
          ...v.continuation,
        }),
      );
  } else {
    for (const entry of v.entries ?? []) {
      rows.push(
        row("supplement.entry", {
          ...entry,
          slice_count: entry.slices?.length ?? 0,
        }),
      );
      for (const slice of entry.slices ?? [])
        rows.push(
          row(
            "supplement.slice",
            { ref: entry.ref, offset: slice.offset, end: slice.end },
            slice.ref,
          ),
        );
    }
    for (const range of v.ranges ?? []) {
      rows.push(
        row("supplement.range", {
          ...range.options,
          reason: range.reason,
          complete: range.done,
          has_more: !!range.cursor,
          page_count: range.pages?.length ?? 0,
        }),
      );
      for (const page of range.pages ?? []) {
        source("supplement.page", page);
      }
    }
    add("supplement.observation", v.observations);
    const progress = progressView(app, owner);
    rows.push({
      category: "summary.progress",
      metadata: metadata({
        status: progress.status,
        completed: progress.candidate.completed,
        batch: progress.candidate.batch,
        chunks: progress.plan.chunks?.length,
        supplement_policy: progress.plan.supplement_policy,
        supplement_hash: progress.plan.supplement_hash,
        source_hash: progress.plan.source_hash,
      }),
      reference: progress.reference,
    });
    for (const [segment_index, text] of (
      progress.plan.supplemental_context ?? []
    ).entries()) {
      if (text === "[]") continue;
      try {
        for (const part of JSON.parse(text))
          rows.push(
            row("summary.segment", {
              ...part,
              segment_index,
              body_hash: hash(text),
            }),
          );
      } catch {
        rows.push(
          row("summary.segment", { segment_index, status: "unavailable" }),
        );
      }
    }
    for (const authority of progress.plan.authorities ?? [])
      rows.push(row("summary.authority", authority));
    for (const id of progress.plan.deferred_supplements ?? [])
      rows.push(row("summary.deferred", { id }));
    for (const kind of ["constraint_additions", "constraint_retractions"])
      for (const change of progress.candidate[kind] ?? [])
        rows.push(
          row("summary." + kind, {
            item_id: change.item_id,
            source_ref: change.source_ref,
            ...metadata(change.authority),
          }),
        );
  }
  return rows;
}
function progressView(app: App, owner: Owner) {
  const o = owner.value as CompactionJob | SettingsApplication;
  if (o.record_type === "CompactionJob") {
    const p = read(app, o.progress_ref);
    return {
      status: p.status,
      reference: refView(o.progress_ref),
      plan: p.value.plan ?? {},
      candidate: p.value.candidate ?? {},
    };
  }
  const source = read(app, o.source_ref),
    candidate = read(app, o.candidate_ref);
  return {
    status:
      source.status === "available" && candidate.status === "available"
        ? "available"
        : "unavailable",
    reference: refView(o.candidate_ref),
    plan: source.value.plan ?? {},
    candidate: candidate.value,
  };
}
function ownerCalls(p: Projection, owner: Owner) {
  return [...p.calls.values()].filter((call) => {
    const ctx = p.contexts.get(call.context_id);
    return (
      ctx &&
      ctx.purpose !== "ALIGNMENT" &&
      ctx.loop_id === owner.loop &&
      ctx.session_id === owner.session &&
      (owner.kind !== "maintenance" || ctx.request_budget?.role === "summary")
    );
  });
}
function requestRows(
  app: App,
  p: Projection,
  owner: Owner,
  start: number,
  end: number,
): Row[] {
  return ownerCalls(p, owner).map((call, index) => {
    const ctx = p.contexts.get(call.context_id)!;
    const payload = p.payloads.get(call.id);
    let carrier = "unknown";
    const linkage: Value = {};
    if (
      index >= start &&
      index < end &&
      owner.kind === "main" &&
      payload?.payload_ref
    ) {
      const snapshot = owner.value as MainPromptSnapshot;
      if (!snapshot.turn_context_message) carrier = "not_recorded";
      else
        try {
          const captured = read(app, snapshot.turn_context_message);
          const message = captured.value;
          if (
            captured.status !== "available" ||
            !isVerifiedTurnContextMessage(app.store, message)
          )
            carrier = "unavailable";
          else {
            const evidence = read(app, payload.payload_ref);
            const body =
              evidence.value.encoding === "image-evidence-v1"
                ? evidence.value.value
                : evidence.value;
            const messages = body.messages ?? body.input;
            carrier =
              evidence.status !== "available"
                ? "unavailable"
                : Array.isArray(messages) &&
                    messages.some(
                      (m: Value) =>
                        (typeof m.content === "string"
                          ? m.content
                          : Array.isArray(m.content)
                            ? m.content.map((c: Value) => c.text ?? "").join("")
                            : "") === contentText(message.content),
                    )
                  ? "verified_in_final_payload"
                  : "absent_from_final_payload";
          }
        } catch {
          carrier = "unavailable";
        }
    }
    if (
      index >= start &&
      index < end &&
      owner.kind !== "main" &&
      payload?.payload_ref
    ) {
      const evidence = read(app, payload.payload_ref);
      const body =
        evidence.value.encoding === "image-evidence-v1"
          ? evidence.value.value
          : evidence.value;
      const messages = body.messages ?? body.input;
      if (evidence.status !== "available") carrier = "unavailable";
      else if (owner.kind === "tool") {
        const receipt = read(app, owner.ref).value;
        const expected = receipt.result?.content
          ?.filter((c: Value) => c.type === "text")
          .map((c: Value) => c.text)
          .join("");
        carrier =
          typeof expected !== "string"
            ? "unavailable"
            : Array.isArray(messages) &&
                messages.some(
                  (m: Value) =>
                    (m.role === "tool" || m.type === "function_call_output") &&
                    (m.tool_call_id ?? m.call_id) === owner.toolCall &&
                    (typeof (m.content ?? m.output) === "string"
                      ? (m.content ?? m.output)
                      : Array.isArray(m.content)
                        ? m.content.map((c: Value) => c.text ?? "").join("")
                        : "") === expected,
                )
              ? "verified_tool_result_in_final_payload"
              : "absent_from_final_payload";
      } else {
        const progress = progressView(app, owner);
        const segments = new Set(
          (progress.plan.supplemental_context ?? []).filter(
            (s: string) => s !== "[]",
          ),
        );
        carrier =
          progress.status !== "available"
            ? "unknown"
            : !segments.size
              ? "not_recorded"
              : "absent_from_final_payload";
        for (const m of Array.isArray(messages) ? messages : [])
          try {
            const text =
              typeof m.content === "string"
                ? m.content
                : Array.isArray(m.content)
                  ? m.content.map((c: Value) => c.text ?? "").join("")
                  : "";
            const input = JSON.parse(text);
            if (segments.has(input.supplemental_context)) {
              carrier = "verified_supplement_in_final_payload";
              linkage.body_hash = hash(input.supplemental_context);
              linkage.segment_index = (
                progress.plan.supplemental_context ?? []
              ).indexOf(input.supplemental_context);
              linkage.supplement_hash = progress.plan.supplement_hash;
            }
          } catch {
            /* Non-summary message. */
          }
      }
    }
    return {
      category: "request",
      reference: refView(payload?.payload_ref),
      metadata: {
        ...metadata(linkage),
        id: call.id,
        status: call.state,
        source_id: ctx.id,
        kind: ctx.request_budget?.role ?? "unknown",
        observation: owner.kind === "tool" ? "same_loop_only" : "owner_loop",
        carrier_status: carrier,
        request_status: payload ? "available" : "unavailable",
      },
    };
  });
}
function ownerRow(app: App, p: Projection, owner: Owner): Row {
  const r = recorded(app, owner),
    v = r.value;
  const common = {
    id: owner.id,
    kind: owner.kind,
    reference_status: r.status,
    observation: "recorded_read_evidence",
    meaning: "correct_use_unknown",
    request_count: ownerCalls(p, owner).length,
  };
  if (owner.kind === "main")
    return row(
      "owner",
      {
        status: v.status ?? "unknown",
        ...metadata(v),
        ...common,
        profile_count: v.profile_refs?.length ?? v.profile_ids?.length ?? null,
        selected_count: v.world_selected?.length ?? v.fact_ids?.length ?? null,
        injected_count: v.injected_fact_ids?.length ?? null,
      },
      owner.ref,
    );
  if (owner.kind === "tool")
    return row(
      "owner",
      {
        ...metadata(v),
        // Owner identity is independent of the source kind/id in a read result.
        ...common,
        tool_name: owner.tool,
        argument_hash: owner.argumentHash,
        tool_call_id: owner.toolCall,
        has_more:
          !!v.next_cursor || !!v.facts?.next_cursor || !!v.logs?.next_cursor,
      },
      owner.ref,
    );
  const progress = progressView(app, owner);
  return row(
    "owner",
    {
      ...common,
      status: v.state ?? "unknown",
      policy: v.policy,
      selection_hash: v.selection_hash,
      source_end: v.source_end,
      journal_sequence: v.journal_sequence,
      range_count: v.ranges?.length ?? null,
      entry_count: v.entries?.length ?? null,
      observation_count: v.observations?.length ?? null,
      completed: progress.candidate.completed ?? null,
      batch: progress.candidate.batch ?? null,
      chunks: progress.plan.chunks?.length ?? null,
      supplement_policy: progress.plan.supplement_policy,
      supplement_hash: progress.plan.supplement_hash,
      source_hash: progress.plan.source_hash,
    },
    owner.ref,
  );
}
export function recallDiagnostics(app: App, q: URLSearchParams) {
  const kind = q.get("kind"),
    id = q.get("id"),
    view = q.get("view") ?? "owners",
    rawLimit = q.get("limit") ?? "20";
  if (
    (kind && !["main", "tool", "maintenance"].includes(kind)) ||
    !["owners", "observations", "requests"].includes(view) ||
    (view !== "owners" && !id)
  )
    throw new ApiError("INVALID_QUERY");
  if (!/^(?:[1-9]|1[0-9]|20)$/.test(rawLimit))
    throw new ApiError("INVALID_LIMIT");
  const p = advance(app),
    session = app.host.sessionID,
    boundary = app.store.sequence;
  const owners = [...p.owners.values()].filter(
    (o) =>
      o.session === session &&
      (!kind || kind === o.kind) &&
      (!id || id === o.id),
  );
  if (id && !owners.length) throw new ApiError("NOT_FOUND", 404);
  const filter = [kind, id, view];
  let offset = 0;
  if ((q.get("cursor")?.length ?? 0) > 4096)
    throw new ApiError("STALE_OR_INVALID_CURSOR", 409);
  if (q.has("cursor"))
    try {
      const c = JSON.parse(
        Buffer.from(q.get("cursor")!, "base64url").toString(),
      );
      if (
        c.session !== session ||
        c.epoch !== String(app.store.epoch) ||
        c.boundary !== boundary ||
        c.digest !== app.store.digest ||
        JSON.stringify(c.filter) !== JSON.stringify(filter) ||
        !Number.isSafeInteger(c.offset) ||
        c.offset < 1
      )
        throw Error();
      offset = c.offset;
    } catch {
      throw new ApiError("STALE_OR_INVALID_CURSOR", 409);
    }
  const rows =
    view === "owners"
      ? owners
      : view === "requests"
        ? requestRows(app, p, owners[0], offset, offset + Number(rawLimit))
        : observations(app, owners[0], recorded(app, owners[0]).value);
  if (offset > rows.length) throw new ApiError("STALE_OR_INVALID_CURSOR", 409);
  const end = Math.min(rows.length, offset + Number(rawLimit));
  const items =
    view === "owners"
      ? (rows as Owner[]).slice(offset, end).map((o) => ownerRow(app, p, o))
      : (rows as Row[]).slice(offset, end);
  return {
    recall_capability_version: 1,
    session_id: session,
    view,
    status: id ? recorded(app, owners[0]).status : "available",
    total: rows.length,
    items,
    next_cursor:
      end < rows.length
        ? Buffer.from(
            JSON.stringify({
              session,
              epoch: String(app.store.epoch),
              boundary,
              digest: app.store.digest,
              filter,
              offset: end,
            }),
          ).toString("base64url")
        : null,
  };
}
