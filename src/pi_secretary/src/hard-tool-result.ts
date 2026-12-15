import type {
  CompactionJob,
  Consciousness,
  Context,
  Input,
  ObjectRef,
  OperationLogRecord,
} from "./contracts.ts";
import { searchSources } from "./hard-tool-search.ts";
import type { MainSearchOptions } from "./main-memory.ts";
import type { AgentMessage } from "./model.ts";
import { hash, id, MESSAGE_LIST_MEDIA, type Store } from "./store.ts";

const receiptType = "main.memory.continuation";
const hardType = "context.hard_limit";
const toolName = "memory_search";
const searchMedia = "application/vnd.secretary.memory-search.v1+json";
type Frame = Store["projectionFrames"][number];
type Result = Extract<AgentMessage, { role: "toolResult" }>;
type Assistant = Extract<AgentMessage, { role: "assistant" }>;
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);
function requireProof(ok: unknown): asserts ok {
  if (!ok) throw Error("MEMORY_CONTINUATION_PROOF_INVALID");
}
function one<T>(items: T[]): T {
  requireProof(items.length === 1);
  return items[0];
}
function sameSession(
  e: OperationLogRecord,
  sessionID: string,
  actor: "MAIN" | "HOST" = "MAIN",
) {
  return (
    e.stream === "MAIN" &&
    e.actor === actor &&
    e.scope.session_id === sessionID &&
    e.scope.task_id === null &&
    e.scope.execution_id === null
  );
}
function frameFor(store: Store, event: OperationLogRecord) {
  const frame = store.projectionFrames.find((f) =>
    f.log_records.some((e) => e.event_id === event.event_id),
  );
  requireProof(
    frame &&
      same(store.eventById(event.event_id), event) &&
      same(
        one(frame.log_records.filter((e) => e.event_id === event.event_id)),
        event,
      ),
  );
  return frame;
}
function checkpoint(
  store: Store,
  sessionID: string,
  event: OperationLogRecord,
) {
  requireProof(
    event.event_type === "main.message" && sameSession(event, sessionID),
  );
  const frame = frameFor(store, event);
  const log = one(
    frame.log_records.filter((e) => e.event_type === "model.context"),
  );
  const m = one(frame.mutations.filter((m) => m.object_type === "Context"));
  const c = store.read<Context>(m.snapshot);
  requireProof(
    sameSession(log, sessionID, "HOST") &&
      same(log.payload, m.snapshot) &&
      c.id === m.object_id &&
      c.session_id === sessionID &&
      c.purpose === "MAIN" &&
      c.capture_kind === "CHECKPOINT" &&
      !c.execution_id &&
      c.input_ids.length > 0 &&
      store.firstSequence("Context", c.id) === frame.sequence,
  );
  requireProof(
    c.raw_context.media_type === MESSAGE_LIST_MEDIA &&
      same(JSON.parse(store.bytes(c.raw_context).toString()), {
        encoding: "message-refs-v1",
        messages: c.messages.map((m) => m.content),
      }),
  );
  return c;
}
function rawMessage(store: Store, c: Context, index: number) {
  const entry = c.messages[index];
  requireProof(entry);
  // Read only the two original occurrences. Unrelated input bytes can be withdrawn.
  const raw = store.read<AgentMessage>(entry.content);
  requireProof(entry.content.sha256 === hash(JSON.stringify(raw)));
  return raw;
}

function handled(
  store: Store,
  sessionID: string,
  c: Context,
  after: number,
  boundary: number,
  live: boolean,
) {
  const event = one(
    store
      .events("input.handled")
      .filter(
        (e) =>
          sameSession(e, sessionID, "HOST") &&
          e.sequence > after &&
          store
            .read<{ inputs: string[] }>(e.payload)
            .inputs.some((i) => c.input_ids.includes(i)),
      ),
  );
  const frame = frameFor(store, event);
  requireProof(
    frame.sequence <= boundary &&
      same(store.read(event.payload), { inputs: c.input_ids }),
  );
  for (const id of c.input_ids) {
    const mutation = one(
      frame.mutations.filter(
        (m) => m.object_type === "Input" && m.object_id === id,
      ),
    );
    const input = store.read<Input>(mutation.snapshot);
    requireProof(
      input.id === id &&
        input.loop_id === c.loop_id &&
        input.session_id === sessionID &&
        input.state === "HANDLED",
    );
    if (live) requireProof(store.get<Input>("Input", id).state === "HANDLED");
  }
  return event.event_id;
}

function textOf(result: Result) {
  const part = result.content[0];
  requireProof(
    result.toolName === toolName &&
      result.isError === false &&
      result.content.length === 1 &&
      part?.type === "text" &&
      typeof part.text === "string" &&
      same(part, { type: "text", text: part.text }),
  );
  return part.text;
}
function replace(result: Result, eventID: string): Result {
  return {
    ...result,
    content: [
      {
        type: "text",
        text: JSON.stringify({ cropped: "tool_result", event_id: eventID }),
      },
    ],
  };
}
function marker(m: AgentMessage) {
  if (
    m.role !== "toolResult" ||
    m.toolName !== toolName ||
    m.content[0]?.type !== "text"
  )
    return;
  let value;
  try {
    value = JSON.parse(m.content[0].text);
  } catch {
    return;
  }
  if (value?.cropped !== "tool_result") return;
  requireProof(
    typeof value.event_id === "string" &&
      value.event_id &&
      same(m, replace(m, value.event_id)),
  );
  return value.event_id as string;
}

// Rebuild the unique key lookup incrementally after restart. This index stores
// only journal identities. The addressed payload is always read again.
const toolIndex = new WeakMap<
  Store,
  { size: number; events: Map<string, OperationLogRecord | null> }
>();
function toolEvent(store: Store, sessionID: string, key: string) {
  let index = toolIndex.get(store);
  if (!index) toolIndex.set(store, (index = { size: 0, events: new Map() }));
  const events = store.events("main.tool.result");
  while (index.size < events.length) {
    const next = events[index.size];
    const k = store.read<{ key: string }>(next.payload).key;
    index.events.set(k, index.events.has(k) ? null : next);
    index.size++;
  }
  const event = index.events.get(key);
  requireProof(event && sameSession(event, sessionID));
  return event;
}

// Find the two original MAIN events and their co-published checkpoints. Position
// within the protocol group survives projection. Absolute projected indices do not.
function capture(
  store: Store,
  sessionID: string,
  event: OperationLogRecord,
  boundary: number,
  live: boolean,
) {
  const c = checkpoint(store, sessionID, event);
  const resultIndex = c.messages.length - 1;
  const result = rawMessage(store, c, resultIndex);
  requireProof(
    result.role === "toolResult" &&
      same(c.messages[resultIndex].content, event.payload) &&
      c.messages[resultIndex].tool_call_id === result.toolCallId,
  );
  const text = textOf(result);
  const assistantIndex = c.messages.findLastIndex(
    (m) => m.role === "assistant",
  );
  const assistant = rawMessage(store, c, assistantIndex);
  requireProof(
    assistant.role === "assistant" &&
      assistant.stopReason === "toolUse" &&
      assistantIndex > (c.protected_from_index ?? -1),
  );
  const call = one(
    assistant.content.filter(
      (p) => p.type === "toolCall" && p.id === result.toolCallId,
    ),
  );
  requireProof(call.type === "toolCall" && call.name === toolName);
  const previous = one(
    store
      .indexed<Context>("Context", "loop_id", [c.loop_id])
      .filter(
        (ctx) =>
          ctx.session_id === sessionID &&
          ctx.capture_kind === "CHECKPOINT" &&
          ctx.messages.length === assistantIndex + 1 &&
          same(
            ctx.messages[assistantIndex].content,
            c.messages[assistantIndex].content,
          ) &&
          store.projectionFrames[
            store.firstSequence("Context", ctx.id) - 1
          ]?.log_records.some((e) => e.event_type === "main.message"),
      ),
  );
  const assistantEvent = one(
    store.projectionFrames[
      store.firstSequence("Context", previous.id) - 1
    ].log_records.filter((e) => e.event_type === "main.message"),
  );
  const { display_call_id: _display, ...message } = store.read<
    Assistant & { display_call_id?: string }
  >(assistantEvent.payload);
  requireProof(
    checkpoint(store, sessionID, assistantEvent).id === previous.id &&
      same(message, assistant) &&
      same(previous.input_ids, c.input_ids) &&
      previous.messages.every((m, i) => same(m.content, c.messages[i].content)),
  );
  const argsHash = hash(JSON.stringify(call.arguments));
  const key = [c.loop_id, assistantIndex, call.id, toolName, argsHash].join(
    ":",
  );
  const tool = toolEvent(store, sessionID, key);
  requireProof(
    assistantEvent.sequence < tool.sequence &&
      tool.sequence < event.sequence &&
      same(store.read(tool.payload), {
        key,
        result: { content: result.content },
      }),
  );
  const handledID = handled(
    store,
    sessionID,
    c,
    event.sequence,
    boundary,
    live,
  );
  const sources = searchSources(
    store,
    sessionID,
    text,
    call.arguments as MainSearchOptions,
    frameFor(store, tool).sequence - 1,
    live,
  );
  const sha = hash(text);
  const binding = {
    hard_crop_version: 1,
    kind: toolName,
    session_id: sessionID,
    loop_id: c.loop_id,
    checkpoint_id: c.id,
    assistant_checkpoint_id: previous.id,
    handled_event_id: handledID,
    assistant_index: assistantIndex,
    result_index: resultIndex,
    assistant_event_id: assistantEvent.event_id,
    message_event_id: event.event_id,
    tool_event_id: tool.event_id,
    tool_call_id: call.id,
    arguments_sha256: argsHash,
    text_sha256: sha,
    sources: sources.refs,
    key: hash(
      JSON.stringify([
        "hard-tool-result-v1",
        sessionID,
        c.loop_id,
        assistantIndex,
        resultIndex,
        event.event_id,
        tool.event_id,
        call.id,
        toolName,
        argsHash,
        sha,
      ]),
    ),
  };
  return { binding, assistant, result, text, current: sources.current };
}

type Capture = ReturnType<typeof capture>;
export type HardToolPlan = {
  eventID: string;
  replacement: AgentMessage;
  binding: Capture["binding"];
};

function position(
  prefix: AgentMessage[],
  index: number,
  origin: Capture,
  expected: AgentMessage,
) {
  const at =
    index - (origin.binding.result_index - origin.binding.assistant_index);
  requireProof(
    at >= 0 &&
      same(prefix[at], origin.assistant) &&
      same(prefix[index], expected) &&
      prefix.filter((m) => m.role === "toolResult" && same(m, expected))
        .length === 1,
  );
  const pending = new Map<string, string>();
  for (const p of origin.assistant.content)
    if (p.type === "toolCall") {
      requireProof(!pending.has(p.id));
      pending.set(p.id, p.name);
    }
  let i = at + 1;
  for (; i < prefix.length; i++) {
    const m = prefix[i];
    if (m.role !== "toolResult") break;
    requireProof(pending.get(m.toolCallId) === m.toolName);
    pending.delete(m.toolCallId);
  }
  requireProof(!pending.size && i > index);
}
// For ordinary completed-group identity checks only, after the caller has
// authenticated the mapping. Never use as a rendering or read permission.
export function originalHardTool(
  store: Store,
  sessionID: string,
  message: AgentMessage,
): AgentMessage {
  const eventID = marker(message);
  if (!eventID) return message;
  const receipt = store.eventById(eventID);
  requireProof(
    receipt &&
      sameSession(receipt, sessionID) &&
      receipt.event_type === receiptType,
  );
  const binding = store.read<HardToolPlan["binding"]>(receipt.payload);
  const event = store.eventById(binding.message_event_id);
  requireProof(
    binding.hard_crop_version === 1 &&
      binding.kind === toolName &&
      binding.session_id === sessionID &&
      event &&
      event.event_type === "main.message" &&
      sameSession(event, sessionID),
  );
  const result = store.read<AgentMessage>(event.payload);
  requireProof(
    result.role === "toolResult" &&
      hash(textOf(result)) === binding.text_sha256 &&
      same(message, replace(result, eventID)),
  );
  return result;
}

function eventByMessage(
  store: Store,
  sessionID: string,
  original: AgentMessage,
) {
  const sha = hash(JSON.stringify(original));
  return one(
    store
      .events("main.message")
      .filter((e) => sameSession(e, sessionID) && e.payload.sha256 === sha),
  );
}
function receiptsWithKey(store: Store, sessionID: string, key: string) {
  return store
    .events(receiptType)
    .filter(
      (e) =>
        sameSession(e, sessionID) &&
        store.read<{ key?: string }>(e.payload).key === key,
    );
}
export function planHardTool(
  store: Store,
  sessionID: string,
  prefix: AgentMessage[],
  index: number,
): HardToolPlan | undefined {
  const m = prefix[index];
  if (
    m?.role !== "toolResult" ||
    m.toolName !== toolName ||
    m.isError ||
    marker(m)
  )
    return;
  try {
    const origin = capture(
      store,
      sessionID,
      eventByMessage(store, sessionID, m),
      store.sequence,
      true,
    );
    position(prefix, index, origin, origin.result);
    const eventID = id(),
      replacement = replace(origin.result, eventID);
    if (
      Buffer.byteLength(JSON.stringify(replacement)) >=
      Buffer.byteLength(JSON.stringify(m))
    )
      return;
    if (receiptsWithKey(store, sessionID, origin.binding.key).length) return;
    return { eventID, replacement, binding: origin.binding };
  } catch {
    // A new, unprovable candidate cannot authorize a cut.
    return;
  }
}
function stagedOrigin(store: Store, sessionID: string, plan: HardToolPlan) {
  const message = store.eventById(plan.binding.message_event_id);
  requireProof(
    message &&
      !store.eventById(plan.eventID) &&
      !receiptsWithKey(store, sessionID, plan.binding.key).length,
  );
  const origin = capture(store, sessionID, message, store.sequence, true);
  requireProof(
    same(origin.binding, plan.binding) &&
      same(plan.replacement, replace(origin.result, plan.eventID)) &&
      eventByMessage(store, sessionID, origin.result).event_id ===
        message.event_id,
  );
  return origin;
}

function verifyPayload(
  store: Store,
  event: OperationLogRecord,
  origin: Capture,
  live: boolean,
) {
  const sha = origin.binding.text_sha256;
  const ref: ObjectRef = {
    path: "objects/" + sha,
    sha256: sha,
    bytes: Buffer.byteLength(origin.text),
    media_type: searchMedia,
  };
  requireProof(same(store.read(event.payload), { ...origin.binding, ref }));
  if (live) requireProof(store.bytes(ref).equals(Buffer.from(origin.text)));
}
export function stageHardTools(
  store: Store,
  sessionID: string,
  plans: HardToolPlan[],
): OperationLogRecord[] {
  requireProof(
    new Set(plans.map((p) => p.binding.key)).size === plans.length &&
      new Set(plans.map((p) => p.eventID)).size === plans.length,
  );
  return plans.map((plan) => {
    const origin = stagedOrigin(store, sessionID, plan);
    const event = store.event(
      receiptType,
      { ...origin.binding, ref: store.put(origin.text, searchMedia) },
      { session_id: sessionID, task_id: null, execution_id: null },
      "MAIN",
    );
    event.event_id = plan.eventID;
    verifyPayload(store, event, origin, true);
    return event;
  });
}

export function verifyStagedTools(
  store: Store,
  sessionID: string,
  plans: HardToolPlan[],
  events: OperationLogRecord[],
) {
  const receipts = events.filter((e) => e.event_type === receiptType);
  requireProof(
    same(
      receipts.map((e) => e.event_id),
      plans.map((p) => p.eventID),
    ) &&
      new Set(plans.map((p) => p.binding.key)).size === plans.length &&
      new Set(plans.map((p) => p.eventID)).size === plans.length,
  );
  for (const [i, event] of receipts.entries()) {
    requireProof(sameSession(event, sessionID));
    verifyPayload(store, event, stagedOrigin(store, sessionID, plans[i]), true);
  }
}

// Read the first publication, even if a later ordinary compaction has consumed
// the whole protocol group. Do not use the mutable Consciousness head here.
function publication(store: Store, sessionID: string, frame: Frame) {
  const audit = one(frame.log_records.filter((e) => e.event_type === hardType));
  const hard = store.read<{
    version: number;
    mode: string;
    session_id: string;
    job_id: string;
    continuation_event_ids: string[];
    considered_journal_sequence: number;
  }>(audit.payload);
  const receipts = frame.log_records.filter(
    (e) => e.event_type === receiptType,
  );
  requireProof(
    sameSession(audit, sessionID, "HOST") &&
      hard.version === 1 &&
      hard.mode === "HARD_CAP" &&
      hard.session_id === sessionID &&
      hard.considered_journal_sequence === frame.sequence - 1 &&
      same(
        hard.continuation_event_ids,
        receipts.map((e) => e.event_id),
      ) &&
      new Set(hard.continuation_event_ids).size === receipts.length &&
      receipts.every((e) => sameSession(e, sessionID)),
  );
  const job = store.read<CompactionJob>(
    one(
      frame.mutations.filter(
        (m) => m.object_type === "CompactionJob" && m.object_id === hard.job_id,
      ),
    ).snapshot,
  );
  const cs = store.read<Consciousness>(
    one(frame.mutations.filter((m) => m.object_type === "Consciousness"))
      .snapshot,
  );
  const mapping = cs.context_compaction;
  requireProof(
    mapping &&
      mapping.job_id === hard.job_id &&
      cs.session_id === sessionID &&
      store.firstSequence("CompactionJob", hard.job_id) === frame.sequence &&
      job.id === hard.job_id &&
      job.state === "COMMITTED" &&
      job.mode === "CONTEXT_COMPACTION" &&
      job.session_id === sessionID &&
      job.base_revision === cs.revision - 1 &&
      same(job.source_refs, [mapping.source_ref]) &&
      same(job.candidate_ref, mapping.messages_ref),
  );
  const source = store.read<AgentMessage[]>(mapping.source_ref);
  const after = store.read<AgentMessage[]>(mapping.messages_ref);
  const origins = new Map<string, Capture>();
  let last = -1,
    previous = -1;
  for (const event of receipts) {
    const saved = store.read<HardToolPlan["binding"]>(event.payload);
    const message = store.eventById(saved.message_event_id);
    requireProof(
      message &&
        one(receiptsWithKey(store, sessionID, saved.key)).event_id ===
          event.event_id,
    );
    const origin = capture(
      store,
      sessionID,
      message,
      frame.sequence - 1,
      false,
    );
    verifyPayload(store, event, origin, false);
    const index = after.findIndex((m) => marker(m) === event.event_id);
    const original = source.findIndex((m) => same(m, origin.result));
    requireProof(
      index > last &&
        original > previous &&
        after.filter((m) => marker(m) === event.event_id).length === 1,
    );
    position(source, original, origin, origin.result);
    position(after, index, origin, replace(origin.result, event.event_id));
    last = index;
    previous = original;
    origins.set(event.event_id, origin);
  }
  return origins;
}

/** A has already authenticated every removed whole occurrence. The remaining
 * two ordered prefixes must be identical except for exactly these pointers. */
export function validateHardTools(
  store: Store,
  sessionID: string,
  before: AgentMessage[],
  after: AgentMessage[],
  eventIDs: string[],
  issued: number | HardToolPlan[],
): void {
  requireProof(
    before.length === after.length &&
      new Set(eventIDs).size === eventIDs.length,
  );
  let origins: Map<string, Capture>;
  if (typeof issued === "number") {
    const frame = store.projectionFrames[issued - 1];
    requireProof(
      frame?.sequence === issued &&
        same(
          frame.log_records
            .filter((e) => e.event_type === receiptType)
            .map((e) => e.event_id),
          eventIDs,
        ),
    );
    origins = eventIDs.length
      ? publication(store, sessionID, frame)
      : new Map();
  } else {
    requireProof(
      same(
        issued.map((p) => p.eventID),
        eventIDs,
      ),
    );
    origins = new Map(
      issued.map((p) => [p.eventID, stagedOrigin(store, sessionID, p)]),
    );
  }
  const publications = new Map<number, Map<string, Capture>>();
  const seen = new Set<string>(),
    changed: string[] = [];
  for (const [index, m] of after.entries()) {
    const prev = before[index];
    const eventID = marker(m);
    if (!eventID) {
      requireProof(same(m, prev));
      continue;
    }
    requireProof(!seen.has(eventID));
    seen.add(eventID);
    const origin = origins.get(eventID);
    if (origin) {
      position(before, index, origin, origin.result);
      position(after, index, origin, replace(origin.result, eventID));
      changed.push(eventID);
    } else {
      requireProof(same(prev, m));
      const event = store.eventById(eventID);
      requireProof(event && event.event_type === receiptType);
      const frame = frameFor(store, event);
      requireProof(
        frame.sequence <
          (typeof issued === "number" ? issued : store.sequence + 1),
      );
      if (!publications.has(frame.sequence))
        publications.set(frame.sequence, publication(store, sessionID, frame));
      const prior = publications.get(frame.sequence)?.get(eventID);
      requireProof(prior);
      position(after, index, prior, replace(prior.result, eventID));
    }
  }
  requireProof(same(changed, eventIDs));
}

/** Return undefined exclusively for a standalone legacy receipt. Any other
 * failure is terminal. Do not surface CAS paths or diagnostics to the model. */
export function readHardTool(
  store: Store,
  sessionID: string,
  event: OperationLogRecord,
) {
  try {
    requireProof(
      event.event_type === receiptType && sameSession(event, sessionID),
    );
    const frame = frameFor(store, event);
    if (!frame.log_records.some((e) => e.event_type === hardType)) {
      const saved = store.read<{
        ref: ObjectRef;
        sources?: unknown[];
        execution_id?: string;
        external_event_id?: string;
      }>(event.payload);
      const fields = Object.keys(saved).sort().join(",");
      requireProof(
        saved.ref.media_type === "application/json" &&
          saved.ref.path === "objects/" + saved.ref.sha256 &&
          !frame.mutations.length &&
          frame.log_records.length === 1 &&
          ((!!saved.execution_id &&
            (fields === "execution_id,ref" ||
              (fields === "execution_id,external_event_id,ref" &&
                !!saved.external_event_id))) ||
            (Array.isArray(saved.sources) &&
              (fields === "ref,sources" ||
                (fields === "external_event_id,ref,sources" &&
                  !!saved.external_event_id)))) &&
          !store
            .events(hardType)
            .some((e) =>
              store
                .read<{ continuation_event_ids?: string[] }>(e.payload)
                .continuation_event_ids?.includes(event.event_id),
            ),
      );
      return;
    }
    const original = publication(store, sessionID, frame).get(event.event_id);
    requireProof(original);
    const current = capture(
      store,
      sessionID,
      store.eventById(original.binding.message_event_id)!,
      frame.sequence - 1,
      true,
    );
    verifyPayload(store, event, current, true);
    return { body: current.text, sources: current.current };
  } catch {
    throw Error("MEMORY_CONTINUATION_SOURCE_UNAVAILABLE");
  }
}
