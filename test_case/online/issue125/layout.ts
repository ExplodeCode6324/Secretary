import assert from "node:assert/strict";
import { isOwnedHeader } from "../../../src/pi_secretary/src/context-memory.ts";
import { digest, hash } from "../issue145/common.ts";

type Row = Record<string, any>;

// The inventory and Task contain no attachments. Bind actual, ordered wire
// occurrences to the immutable request, its checkpoint and the claimed batch.
// A genuine user may quote either host message verbatim.
export function layout(
  context: Row,
  source: Row,
  prompt: Row,
  get: (ref: Row) => Row,
  messages: Row[],
  blocks: Row[],
) {
  assert.equal(context.capture_kind, "MODEL_REQUEST");
  assert.equal(source.capture_kind, "CHECKPOINT");
  assert.equal(source.id, context.source_context_id);
  assert.equal(context.loop_id, prompt.id);
  assert.equal(source.loop_id, prompt.id);
  assert.equal(source.session_id, prompt.session_id);
  assert.equal(context.session_id, prompt.session_id);
  assert.equal(prompt.memory_layout_version, 2);
  assert.deepEqual(source.memory_message_ref, context.memory_message_ref);
  assert.deepEqual(source.memory_snapshot_ref, context.memory_snapshot_ref);
  assert.deepEqual(source.input_ids, context.input_ids);
  const header = get(context.memory_message_ref);
  const cs = get(context.memory_snapshot_ref);
  assert(
    cs.session_id === prompt.session_id &&
      cs.revision === context.consciousness_revision,
  );
  assert(
    isOwnedHeader(
      {
        sessionID: cs.session_id,
        consciousnessID: cs.id,
        revision: cs.revision,
      },
      header,
    ),
  );
  assert.equal(header.secretary_memory_header.revision, cs.revision);
  assert.equal(header.secretary_memory_header.version, 2);
  const turn = get(prompt.turn_context_message);
  assert.deepEqual(turn.secretary_turn_context, {
    version: 1,
    session_id: cs.session_id,
    loop_id: context.loop_id,
    content_sha256: hash(turn.content),
  });
  assert.equal(prompt.turn_context_hash, hash(turn.content));
  const raw = context.messages.map((m: Row) => get(m.content));
  const parts = blocks.filter((b) => b.message_count === 1);
  assert.equal(raw.length, messages.length);
  assert.equal(parts.length, messages.length);
  const at = raw.findIndex((m: Row) => m.secretary_memory_header);
  assert(
    at > 0 && raw.filter((m: Row) => m.secretary_memory_header).length === 1,
  );
  assert.equal(raw.filter((m: Row) => m.secretary_turn_context).length, 1);
  assert.deepEqual(raw[at], header);
  assert.deepEqual(raw[at + 1], turn);
  assert.equal(parts[at].kind, "working_memory");
  assert.equal(parts[at + 1].kind, "dynamic_turn_context");
  assert.equal(parts.filter((m) => m.kind === "working_memory").length, 1);
  assert.equal(
    parts.filter((m) => m.kind === "dynamic_turn_context").length,
    1,
  );
  for (const [i, m] of messages.entries()) {
    assert.equal(m.role, context.messages[i].role);
    if (m.role === "user") {
      assert.equal(parts[i].sha256, digest(m));
      assert.deepEqual(m.content, raw[i].content);
    }
  }
  const boundary = source.protected_from_index;
  assert(Number.isSafeInteger(boundary) && boundary >= 0);
  assert.deepEqual(
    source.messages.slice(boundary).map((m: Row) => m.content.sha256),
    context.messages.slice(at + 1).map((m: Row) => m.content.sha256),
  );
  const batch = raw.slice(at + 2, at + 2 + context.input_ids.length);
  assert.deepEqual(
    batch.map((m: Row) => m.secretary_input?.input_id),
    context.input_ids,
  );
  assert(
    raw
      .slice(at + 2 + batch.length)
      .every((m: Row) => m.role === "assistant" || m.role === "toolResult"),
  );
  return {
    loop: context.loop_id,
    version: 2,
    checkpoint: source.id,
    boundary,
    inputs: context.input_ids,
    inputPositions: raw.flatMap((m: Row, index: number) => {
      const tag = m.secretary_input;
      if (!tag) return [];
      assert.equal(tag.session_id, prompt.session_id);
      assert.equal(tag.content_sha256, hash(m.content));
      return [{ id: tag.input_id, index }];
    }),
    index: at,
    block: parts[at].index,
    sha: hash(header.content),
    bytes: Buffer.byteLength(header.content),
    frozen: context.memory_message_ref.sha256,
    revision: cs.revision,
  };
}

// Same-loop tool calls and recovery must use the exact frozen pair. A new
// loop gets a distinct host envelope even when the memory text is unchanged.
export function frozenTurns(turns: Row[]) {
  const seen = new Map<string, string>();
  const inputs = new Map<string, string>();
  for (const turn of turns) {
    const signature = digest([
      turn.inputs,
      turn.frozen,
      turn.snapshot,
      turn.host,
      turn.revision,
    ]);
    if (seen.has(turn.loop))
      assert.equal(seen.get(turn.loop), signature, "TURN_SNAPSHOT_DRIFT");
    seen.set(turn.loop, signature);
    for (const id of turn.inputs) {
      if (inputs.has(id))
        assert.equal(inputs.get(id), turn.loop, "INPUT_LOOP_DRIFT");
      inputs.set(id, turn.loop);
    }
  }
  return { turns: seen.size, continuations: turns.length - seen.size };
}
