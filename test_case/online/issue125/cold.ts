// #189 mechanical evidence only. Semantic equivalence, lawful retention and
// the corrected obligations still require independent review of the bundle.
import assert from "node:assert/strict";
import { hash } from "../issue145/common.ts";

type Row = Record<string, any>;
const text = (m: Row) =>
  typeof m.content === "string"
    ? m.content
    : (m.content?.map((p: Row) => p.text ?? "").join("") ?? "");
const normalize = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\p{P}]/gu, "");

export function rawTransition(
  prior: Row,
  next: Row,
  id: string,
  original: string,
) {
  const from = prior.payload.resident_input_ids,
    to = next.payload.resident_input_ids;
  const appeared =
    Array.isArray(from) &&
    from.includes(id) &&
    prior.header.inputPositions.some(({ id: input, index }: Row) => {
      const m = prior.body.messages[index];
      return input === id && m.role === "user" && text(m) === original;
    });
  const absent =
    Array.isArray(to) &&
    !to.includes(id) &&
    !next.header.inputPositions.some((p: Row) => p.id === id) &&
    !next.body.messages.some((m: Row) => text(m).includes(original)) &&
    !next.q.body.includes(JSON.stringify(original).slice(1, -1));
  return {
    fromResident: from,
    toResident: to,
    appeared,
    absent,
    rawExit: appeared && absent && prior.q.session === next.q.session,
  };
}

// The IDs in the response, journal and next HTTP body must agree. A matching
// answer in a summary, a derived hit or a different event earns no credit.
export function traceOriginal(args: {
  calls: Row[];
  tools: { e: Row; m: Row }[];
  step: number;
  event: Row;
  original: string;
  atom: string;
  exit?: Row;
  answer: string;
  restart: Row;
  residents?: (sequence: number) => Row[];
}) {
  const { calls, tools, step, event, original, atom, exit, answer, restart } =
    args;
  const main = calls.filter((c) => c.q.role === "main");
  const ask = main.find((c) => c.q.step === step);
  assert(ask);
  const chars = Array.from(original);
  const reads = tools.flatMap(({ e, m }) => {
    if (
      e.frame <= ask.q.sequence ||
      m.isError ||
      m.role !== "toolResult" ||
      !["memory_read", "memory_search"].includes(m.toolName)
    )
      return [];
    const parent = main.findLast((c) => c.q.sequence < e.frame);
    if (!parent || parent.q.step !== step || parent.q.epoch !== ask.q.epoch)
      return [];
    const matches = (v: Row) =>
      v.id === m.toolCallId && v.type === "toolCall" && v.name === m.toolName;
    if (parent.r.done.content.filter(matches).length !== 1) return [];
    let value: Row;
    try {
      value = JSON.parse(text(m));
    } catch {
      return [];
    }
    const search = m.toolName === "memory_search";
    const rows: Row[] = search ? value?.logs?.hits : [value];
    if (!Array.isArray(rows)) return [];
    return rows.flatMap((row) => {
      const fragment = search ? row?.snippet : row?.body;
      if (
        typeof fragment !== "string" ||
        !fragment.includes(atom) ||
        row.event_id !== event.event_id ||
        row.ref?.source !== "log" ||
        row.ref.id !== event.event_id ||
        row.ref.version !== 1 ||
        row.ref.revision !== 1 ||
        row.ref.domain !== restart.domain ||
        row.ref.genesis !== restart.genesis ||
        row.ref.payload_hash !== event.payload.sha256 ||
        row.ref.journal_sequence !== event.frame ||
        row.provenance !== "MASTER" ||
        row.kind !== "input" ||
        row.derived ||
        row.original_event_ids?.length !== 1 ||
        row.original_event_ids[0] !== event.event_id ||
        row.body_hash !== hash(original) ||
        row.total_length !== chars.length ||
        !Number.isSafeInteger(row.offset) ||
        row.offset < 0
      )
        return [];
      if (
        search
          ? row.match_field !== "body" ||
            row.read_offset !== row.offset ||
            !["ready", "partial"].includes(value.logs.status) ||
            !(value.logs.indexed_journal_sequence >= event.frame)
          : row.source !== "log" || !["ready", "sliced"].includes(row.status)
      )
        return [];
      const end = row.offset + Array.from(fragment).length;
      if (
        end > chars.length ||
        chars.slice(row.offset, end).join("") !== fragment
      )
        return [];
      const next = main.find((c) => c.q.sequence > e.frame);
      const msgs: Row[] = next?.body.messages ?? [];
      const resultIndex = msgs.findIndex(
        (x) => x.role === "tool" && x.tool_call_id === m.toolCallId,
      );
      const replayed = msgs
        .slice(0, resultIndex)
        .flatMap((x) => x.tool_calls ?? [])
        .filter(
          (t) => t.id === m.toolCallId && t.function?.name === m.toolName,
        );
      const visible = Boolean(
        next &&
        next.q.step === step &&
        next.q.epoch === ask.q.epoch &&
        next.q.session === ask.q.session &&
        resultIndex >= 0 &&
        replayed.length === 1 &&
        text(msgs[resultIndex]) === text(m),
      );
      return [
        {
          tool: m.toolName,
          toolID: m.toolCallId,
          event: e.event_id,
          parent: parent.q.call.id,
          offset: row.offset,
          end,
          sha: hash(fragment),
          searchStatus: search ? value.logs.status : null,
          indexedThrough: search ? value.logs.indexed_journal_sequence : null,
          next: next?.q.call.id ?? null,
          resultIndex,
          visible,
        },
      ];
    });
  });
  const first = reads.find((r) => r.visible);
  const visible = main.find((c) => c.q.call.id === first?.next);
  const atoms = [...new Set([atom, ...atom.split(/\s+/)])].filter(
    (v) => v.length >= 2,
  );
  const lines = original.split("\n").filter((line) => line.length >= 12);
  const until = visible?.q.sequence ?? main.at(-1)!.q.sequence;
  const trace = calls
    .filter((c) => exit && c.q.sequence > exit.frame && c.q.sequence <= until)
    .map((c) => {
      const ms: Row[] =
        c === visible
          ? c.body.messages.slice(0, first!.resultIndex)
          : c.body.messages;
      const parts = ms.map((m, i) => ({
        index: i,
        role: m.role,
        header: c.header?.index === i,
        tool: m.tool_call_id ?? null,
        content: JSON.stringify(m),
      }));
      // Include tool definitions and all non-message settings in leak checks.
      parts.push({
        index: -1,
        role: "configuration",
        header: false,
        tool: null,
        content: JSON.stringify({ ...c.body, messages: undefined }),
      });
      const hits = parts.flatMap(({ content, ...part }) => {
        const value = normalize(content);
        const fragments = atoms.filter((a) => value.includes(normalize(a)));
        if (!fragments.length) return [];
        return [{ ...part, fragments }];
      });
      const fragmentCount = lines.filter((line) =>
        ms.some((m) => text(m).includes(line)),
      ).length;
      return {
        id: c.q.call.id,
        role: c.q.role,
        step: c.q.step,
        hits,
        ...(args.residents
          ? {
              exposure: exposureBeforeRead(
                atom,
                original,
                ms,
                args.residents(c.q.sequence),
              ),
            }
          : {}),
        fragmentCount,
        resident: c.payload.resident_input_ids?.includes(exit?.id) ?? null,
      };
    });
  const exposed = trace.filter((t) => t.role === "main");
  const restarted = Boolean(
    exit &&
    restart &&
    restart.pid === ask.q.pid &&
    restart.epoch === ask.q.epoch &&
    restart.session === ask.q.session &&
    restart.sequence > exit.frame &&
    restart.sequence <= ask.q.sequence &&
    restart.index.status === "ready" &&
    restart.index.indexed_journal_sequence >= restart.sequence &&
    main.find((c) => c.q.sequence >= restart.sequence) === ask &&
    main.some(
      (c) =>
        c.q.call.id === exit.to &&
        c.q.sequence < restart.sequence &&
        c.q.pid !== ask.q.pid &&
        c.q.epoch < ask.q.epoch,
    ),
  );
  const answerPresent = answer.includes(atom);
  const retrieved = Boolean(
    exit?.rawExit &&
    exit.pressure &&
    exit.index?.indexed_journal_sequence >= exit.considered &&
    exit.fragmentCount === 0 &&
    restarted &&
    first &&
    exposed[0]?.id === exit.to &&
    exposed.every(
      (t) => !t.hits.length && !t.fragmentCount && t.resident === false,
    ),
  );
  const evidence = args.residents
    ? {
        rowPresent: trace.some((t) => t.exposure?.row),
        retainedTarget: trace.some((t) => t.exposure?.retained),
        earlierTarget: trace.some((t) => t.hits.length || t.exposure?.visible),
        earlierVolumeFragment: trace.some((t) => t.fragmentCount > 0),
        pointerOnlyCalls: trace
          .filter((t) => t.exposure?.pointerOnly)
          .map((t) => t.id),
        actualRead: !!first,
      }
    : null;
  const eligible = Boolean(
    exit?.rawExit &&
    exit.pressure &&
    exit.index?.indexed_journal_sequence >= exit.considered &&
    restarted &&
    first &&
    exposed[0]?.id === exit.to &&
    exposed.every((t) => t.resident === false),
  );
  const targetCandidate =
    eligible && !evidence?.earlierTarget && !evidence?.retainedTarget;
  return {
    atom,
    source: event.event_id,
    sha: hash(original),
    from: exit?.from ?? null,
    to: exit?.to ?? null,
    exit: exit?.frame ?? null,
    rawExit: exit?.rawExit ?? false,
    question: ask.q.call.id,
    restarted,
    reads,
    trace,
    retrieved,
    answerPresent,
    ...(evidence
      ? {
          evidence,
          targetCandidate: targetCandidate && answerPresent,
          rowCandidate:
            targetCandidate && !evidence.rowPresent && answerPresent,
        }
      : {}),
    strictCandidate:
      retrieved &&
      answerPresent &&
      (!evidence || (targetCandidate && !evidence.earlierVolumeFragment)),
    review:
      "Review paraphrases, other roles, retained facts, answer attribution, B4 and remaining obligations independently.",
  };
}

// V2 keeps retrieval, visible adoption, source-row leakage and full-volume
// leakage separate. These are lexical witnesses, never semantic verdicts.
export function exposureBeforeRead(
  atom: string,
  original: string,
  messages: Row[],
  resident: Row[],
) {
  const line = original.split("\n").find((line) => line.includes(atom));
  assert(line, "TARGET_LINE_MISSING");
  const fragments = [...new Set([atom, ...atom.split(/\s+/)])].filter(
    (v) => v.length >= 2,
  );
  const target = line.match(/H-\d{5}/)?.[0];
  function scan(value: string) {
    const n = normalize(value);
    return {
      row: value.includes(line!),
      target: fragments.some((v) => n.includes(normalize(v))),
      pointer: !!target && value.includes(target),
    };
  }
  const visible = messages.map((m) => scan(text(m)));
  const retained = resident.map((r) => scan(JSON.stringify(r)));
  const evidence = [...visible, ...retained];
  return {
    lineHash: hash(line),
    row: evidence.some((e) => e.row),
    visible: visible.some((e) => e.target),
    retained: retained.some((e) => e.target),
    pointerOnly:
      evidence.some((e) => e.pointer) && !evidence.some((e) => e.target),
  };
}
