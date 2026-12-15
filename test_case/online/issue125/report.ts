// Stopped-bundle audit. No Store.open, client, credentials or model invocation.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { JournalTransaction } from "../../../src/pi_secretary/src/contracts.ts";
import { requireCropAudits } from "./hard-exits.ts";
import { digest, hash, manifest, owned, read } from "../issue145/common.ts";
import { toolCalls } from "../issue127/wire.ts";
import { audit, verifyThinking, parse, serviceMetadata } from "./wire.ts";
import {
  endpoint,
  campaign,
  integration,
  readMatrix,
  priorIntegration,
  secondStage,
  readWindow,
  type Window,
  admitIntegration,
  isInventory,
  profile,
  config,
  admit,
  oracle,
  plan,
  model,
} from "./plan.ts";
import { generation } from "./generation.ts";
import { layout, frozenTurns } from "./layout.ts";
import { rawTransition, traceOriginal } from "./cold.ts";
import { summarizePressure, verifyRecovery } from "./pressure.ts";
import { checkApproval, checkSnapshot } from "./selection.ts";
import { bindTurns, continuation, auditedCrops } from "./continuation.ts";
import { routes } from "./diagnostics.ts";
import type { Step } from "./plan.ts";

type Row = Record<string, any>;
type Call = {
  q: Row;
  r: Row;
  body: Row;
  payload: Row;
  header?: Row;
  diagnosis?: Row;
};
const headers = (call: Call): Row[] =>
  call.q.profile === profile || secondStage(call.q.profile)
    ? call.header
      ? [call.header]
      : []
    : memory(call.body);
const text = (m: Row) =>
  typeof m.content === "string"
    ? m.content
    : (m.content?.map((p: any) => p.text ?? "").join("") ?? "");
const distinct = <T>(values: T[]) => [...new Set(values)];
const ms = (a: string, b: string) => Date.parse(b) - Date.parse(a);
const size = (s: string) => ({ sha: hash(s), bytes: Buffer.byteLength(s) });
const memory = (body: Row) =>
  body.messages.flatMap((m: Row) =>
    /^Working memory \(source history remains queryable\): /.test(text(m))
      ? [size(text(m))]
      : [],
  );
const numbers = (values: unknown[]) =>
  values.map((x) => (typeof x === "number" ? x : null));

export function journal(dir: string) {
  const bytes = (ref: Row) => {
    assert(
      /^[a-f0-9]{64}$/.test(ref.sha256) && ref.path === "objects/" + ref.sha256,
    );
    const data = fs.readFileSync(dir + "/core/" + ref.path);
    assert.equal(data.length, ref.bytes);
    assert.equal(hash(data), ref.sha256);
    return data;
  };
  const get = (ref: Row) => JSON.parse(bytes(ref).toString());
  const frames: (JournalTransaction & { digest: string })[] = [];
  const chain = ["0".repeat(64)],
    events: Row[] = [],
    history: Row[] = [];
  const lines = fs.readFileSync(dir + "/core/journal.jsonl", "utf8");
  assert(lines.endsWith("\n"));
  for (const line of lines.trimEnd().split("\n")) {
    const f = JSON.parse(line),
      raw = Buffer.from(f.payload_b64, "base64");
    assert.equal(hash(raw), f.sha256);
    const tx = JSON.parse(raw.toString());
    assert.equal(tx.sequence, chain.length);
    assert.equal(tx.previous_digest, chain.at(-1));
    chain.push(f.sha256);
    frames.push({ ...tx, digest: f.sha256 });
    for (const e of tx.log_records) {
      assert.equal(e.sequence, events.length + 1);
      events.push({ ...e, frame: tx.sequence });
    }
    for (const m of tx.mutations) {
      const row = get(m.snapshot);
      assert.equal(row.id, m.object_id);
      assert.equal(row.revision, m.new_revision);
      history.push({ ...row, frame: tx.sequence, epoch: tx.owner_epoch });
    }
  }
  const changes = (t: string) => history.filter((r) => r.record_type === t);
  const latest = (t: string, seq = Infinity) => [
    ...new Map(
      changes(t)
        .filter((r) => r.frame <= seq)
        .map((r) => [r.id, r]),
    ).values(),
  ];
  return { get, bytes, events, history, chain, latest, changes, frames };
}
type Journal = ReturnType<typeof journal>;
function cold(
  j: Journal,
  calls: Call[],
  exits: Row[],
  step: number,
  targets: { atom: string; original: string }[],
  answer: string,
  restart?: Row,
  second = false,
) {
  const main = calls.filter((c) => c.q.role === "main");
  const ask = main.find((c) => c.q.step === step);
  assert(ask);
  const tools = j.events
    .filter((e) => e.event_type === "main.message")
    .map((e) => ({ e, m: j.get(e.payload) }))
    .filter(
      ({ e, m }) =>
        e.frame > ask.q.sequence &&
        m.role === "toolResult" &&
        (m.toolName === "memory_read" ||
          (restart && m.toolName === "memory_search")) &&
        !m.isError,
    );
  return targets.map(({ atom, original }) => {
    const input = j
      .latest("Input")
      .find((i) => i.payload.sha256 === hash(original));
    assert(input);
    const event = j.events.find(
      (e) =>
        e.event_type === "input.accepted" && j.get(e.payload).id === input.id,
    )!;
    const exit = exits.find((x) => x.id === input.id);
    if (restart) {
      assert.equal(input.state, "HANDLED");
      assert.equal(input.producer, "MASTER");
      assert.equal(j.bytes(input.payload).toString(), original);
      assert.equal(input.session_id, restart.session);
      assert.equal(event.scope.session_id, restart.session);
      assert.equal(
        j.events.filter(
          (e) =>
            e.event_type === "input.accepted" &&
            j.get(e.payload).id === input.id,
        ).length,
        1,
      );
      return traceOriginal({
        calls,
        tools,
        step,
        event,
        original,
        atom,
        exit,
        answer,
        restart,
        residents: second
          ? (seq) => [
              ...j
                .latest("WorldAssertion", seq)
                .filter((a) => a.status === "LIVE"),
              ...j.latest("Consciousness", seq).map((cs) => ({
                items: cs.items,
                commitments: cs.commitments,
              })),
            ]
          : undefined,
      });
    }
    const later = main.filter(
      (c) =>
        exit && c.q.sequence > exit.frame && c.q.sequence <= ask.q.sequence,
    );
    const hits = later.flatMap((c) =>
      c.body.messages.flatMap((m: Row, i: number) => {
        const content = JSON.stringify(m).normalize("NFKC").toLowerCase();
        if (!content.includes(atom.normalize("NFKC").toLowerCase())) return [];
        return [
          {
            id: c.q.call.id,
            role: m.role,
            step: c.q.step,
            index: i,
            header: text(m).startsWith("Working memory"),
            tool: m.tool_call_id ?? null,
          },
        ];
      }),
    );
    const reads = tools.flatMap(({ e, m }) => {
      let value: any;
      try {
        value = JSON.parse(text(m));
      } catch {
        return [];
      }
      if (
        value.source !== "log" ||
        value.event_id !== event.event_id ||
        !value.body?.includes(atom)
      )
        return [];
      assert.equal(value.body_hash, hash(original));
      assert.equal(value.provenance, "MASTER");
      assert.equal(value.total_length, [...original].length);
      const end = value.offset + [...value.body].length;
      assert.equal(value.body, [...original].slice(value.offset, end).join(""));
      const next = main.find((c) => c.q.sequence > e.frame);
      const visible =
        next?.body.messages.some(
          (x: Row) =>
            x.role === "tool" &&
            x.tool_call_id === m.toolCallId &&
            text(x) === text(m),
        ) ?? false;
      return [
        {
          event: e.event_id,
          offset: value.offset,
          end,
          next: next?.q.call.id ?? null,
          visible,
        },
      ];
    });
    const details = distinct([atom, ...atom.split(/\s+/)]).filter(
      (s) => s.length >= 3,
    );
    const fragments = details.filter((s) =>
      later.some((c) => c.q.body.toLowerCase().includes(s.toLowerCase())),
    );
    return {
      atom,
      source: event.event_id,
      sha: hash(original),
      exit: exit?.frame ?? null,
      question: ask.q.call.id,
      answerPresent: answer.includes(atom),
      hits,
      fragments,
      reads,
      strictCandidate: Boolean(
        exit &&
        later.length &&
        !hits.length &&
        !fragments.length &&
        reads.some((r) => r.visible) &&
        answer.includes(atom),
      ),
      review:
        "Check paraphrases, resident scope and intermediate tool answers independently.",
    };
  });
}
export function projections(
  j: Journal,
  main: Call[],
  current: boolean,
  window?: Window,
  observations?: Row[],
) {
  return readProjections(j, main, current, window, observations, false);
}
function readProjections(
  j: Journal,
  main: Call[],
  current: boolean,
  window: Window | undefined,
  observations: Row[] | undefined,
  historical: boolean,
) {
  const safety = window === undefined ? 5000 : readMatrix(window).safety;
  const crops = current
    ? j.events
        .filter((e) => e.event_type === "context.compacted")
        .map((e) => {
          const { before, after, target_reached, reason, job_id } = j.get(
            e.payload,
          );
          const job = j
            .latest("CompactionJob", e.frame)
            .find((c) => c.id === job_id)!;
          assert.equal(job.mode, "CONTEXT_COMPACTION");
          assert.equal(job.state, "COMMITTED");
          assert.equal(job.frame, e.frame);
          assert.equal(job.target_reached, target_reached);
          assert.equal(job.policy_id, before.policy_id);
          assert(
            before.occupancy >= 0.6 &&
              after.estimated_tokens < before.estimated_tokens,
          );
          for (const budget of [before, after]) {
            assert.equal(budget.role, "main");
            assert.equal(budget.effective_output_tokens, 8192);
            assert.equal(
              budget.usable_input_tokens,
              (window ?? 100000) - safety - 8192 - budget.tool_reserve_tokens,
            );
            assert.equal(
              budget.occupancy,
              budget.estimated_tokens / budget.usable_input_tokens,
            );
          }
          if (target_reached) assert(after.occupancy <= 0.3);
          return {
            frame: e.frame,
            job: job_id,
            before,
            after,
            target_reached,
            reason,
            pressure: before.occupancy >= 0.8 ? "forced" : "normal",
          };
        })
    : [];
  const covered = new Map<string, Row>();
  const cycles = j
    .latest("MaintenanceCycle")
    .filter((c) => c.state === "COMPLETE" && c.owner_type === "CompactionJob")
    .map((c) => {
      const proof = j.get(c.proof_ref),
        manifest = j.get(proof.manifest_ref),
        owner = j.get(proof.owner_ref);
      assert.equal(c.id, proof.cycle_id);
      assert.equal(proof.journal_sequence, c.completion_journal_sequence);
      assert.equal(owner.id, c.owner_id);
      assert.equal(owner.state, "COMMITTED");
      assert.equal(manifest.end, c.source_end_sequence);
      const jobs = proof.extraction_refs.map((ref: Row) => j.get(ref));
      assert(jobs.every((job: Row) => job.merged && job.state === "SUCCEEDED"));
      if (current) {
        assert.equal(owner.mode, "WORKING_MEMORY");
        assert.equal(c.summary_state, "COMMITTED");
        assert.equal(proof.session_id, c.session_id);
        assert.equal(manifest.session_id, c.session_id);
        assert.equal(manifest.owner_id, owner.id);
        assert.equal(manifest.start, c.source_start_sequence);
        assert.deepEqual(proof.manifest_ref, c.source_manifest_ref);
        assert.equal(
          j
            .latest("MaintenanceCycle", proof.journal_sequence)
            .find((r) => r.id === c.id)?.proof_ref?.sha256,
          c.proof_ref.sha256,
        );
        assert(
          c.required_source_keys.every((k: string) =>
            jobs.some((job: Row) => job.source_keys.includes(k)),
          ),
        );
        j.get(owner.final_candidate_ref ?? owner.candidate_ref);
      }
      const originals = manifest.sources.flatMap((s: Row) => {
        const m = j.get(s.message_ref);
        if (!m.secretary_input) return [];
        if (current && proof.withdrawn_source_ids?.includes(s.id)) return [];
        const id = m.secretary_input.input_id;
        const input = j
          .latest("Input", proof.journal_sequence)
          .find((i) => i.id === id);
        assert(
          input &&
            input.state === "HANDLED" &&
            input.payload.sha256 === hash(text(m)),
        );
        assert(
          !s.extraction_key ||
            jobs.some((job: Row) => job.source_keys.includes(s.extraction_key)),
        );
        covered.set(c.proof_ref.sha256 + ":" + id, {
          source: s.id,
          id,
          cycle: c.id,
          upper: manifest.end,
          proof: c.proof_ref.sha256,
          sha: input.payload.sha256,
          original: text(m),
          ...(current
            ? {
                completed: proof.journal_sequence,
                start: manifest.start,
                extraction: s.extraction_key,
              }
            : {}),
        });
        return [id];
      });
      return {
        id: c.id,
        upper: manifest.end,
        frame: proof.journal_sequence,
        summary:
          owner.final_candidate_ref?.sha256 ?? owner.candidate_ref?.sha256,
        merged: jobs.map((x: Row) => x.id),
        originals,
      };
    });
  // The verified pre-P13 profiles retain their original output shape. A
  // missing hard event can never disable the audit of the committing job.
  let hard: ReturnType<typeof auditedCrops>["hard"] | undefined;
  let scanned: Row[] = [];
  if (historical) {
    requireCropAudits(j);
    assert(
      !j.events.some(
        (e) =>
          e.event_type === "context.hard_limit" ||
          e.event_type === "context.hard_limit_intent",
      ),
      "HARD_LIMIT_ON_LEGACY_PROFILE",
    );
  } else {
    ({ hard, scanned } = auditedCrops(j, main, crops, [...covered.values()]));
  }
  observations?.push(...scanned);
  const exits: Row[] = [];
  for (const cs of j.changes("Consciousness")) {
    if (!cs.input_projection_ref) continue;
    const r = j.get(cs.input_projection_ref),
      coverage = j.get(r.coverage_ref);
    assert.equal(coverage.journal_digest, j.chain[coverage.journal_sequence]);
    for (const ref of coverage.cycle_proof_refs)
      for (const x of covered.values()) {
        if (
          x.proof !== ref.sha256 ||
          r.window_input_ids.includes(x.id) ||
          (hard &&
            !scanned.some(
              (o) =>
                o.frame === cs.frame &&
                o.id === x.id &&
                o.session === cs.session_id &&
                o.proof === x.proof &&
                o.status === "EXIT",
            )) ||
          exits.some((e) => e.id === x.id)
        )
          continue;
        if (current) {
          assert.equal(coverage.session_id, cs.session_id);
          assert.equal(r.session_id, cs.session_id);
          assert.equal(
            r.considered_journal_sequence,
            coverage.journal_sequence,
          );
          assert(
            coverage.journal_sequence >= x.completed &&
              coverage.journal_sequence < cs.frame,
          );
        }
        const prior = main.findLast(
          (c) =>
            c.q.sequence <= cs.frame &&
            (current || c.payload.resident_input_ids?.includes(x.id)),
        );
        const next = main.find((c) => c.q.sequence > cs.frame);
        if (!prior || !next) continue;
        const { original, ...proof } = x;
        const full = JSON.stringify(original).slice(1, -1);
        const rawExit =
          !next.payload.resident_input_ids?.includes(x.id) &&
          !next.q.body.includes(full);
        const samples = original
          .split("\n")
          .filter((part: string) => part.length >= 12);
        exits.push({
          ...proof,
          frame: cs.frame,
          receipt: cs.input_projection_ref.sha256,
          from: prior.q.call.id,
          to: next.q.call.id,
          fromStep: prior.q.step,
          toStep: next.q.step,
          rawExit,
          ...(current
            ? {
                ...rawTransition(prior, next, x.id, original),
                pressure:
                  crops.find(
                    (c) =>
                      c.frame === cs.frame &&
                      c.job === cs.context_compaction?.job_id,
                  )?.pressure ?? null,
                considered: r.considered_journal_sequence,
                window: r.window_input_ids,
                index: next.q.index,
              }
            : {}),
          fragmentCount: samples.filter((s: string) =>
            next.q.body.includes(JSON.stringify(s).slice(1, -1)),
          ).length,
        });
      }
  }
  return {
    cycles,
    exits,
    ...(current ? { crops } : {}),
    ...(hard ? { hardLimits: hard } : {}),
    actualBoundaries: distinct(
      exits.filter((e) => e.rawExit).map((e) => e.upper),
    ),
  };
}
function alignment(j: Journal) {
  const rows = j.latest("AlignmentJob");
  let totalBytes = 0,
    repeatBytes = 0,
    worldReads = 0;
  const reads = new Map<string, number>(),
    segments: Row[] = [];
  for (const job of rows) {
    if (!job.selection_ref || !job.read_ref) continue;
    const selection = j.get(job.selection_ref),
      packet = j.get(job.read_ref);
    assert.equal(
      j.chain[selection.sweep.journal_sequence],
      selection.sweep.journal_digest,
    );
    const seq = selection.sweep.journal_sequence;
    const facts = j
      .latest("WorldAssertion", seq)
      .filter((r) => r.status === "LIVE").length;
    const cs = j.latest("Consciousness", seq)[0];
    const items = (cs?.items?.length ?? 0) + (cs?.commitments?.length ?? 0);
    const bytes = packet.reads.reduce((n: number, r: Row) => {
      const key = digest([
        r.source,
        r.ref?.id,
        r.body_hash,
        r.offset,
        r.body?.length,
      ]);
      const size = Buffer.byteLength(r.body ?? "");
      if (reads.has(key)) repeatBytes += size;
      if (r.source === "world" && job.lane === "claim") worldReads++;
      totalBytes += size;
      reads.set(key, (reads.get(key) ?? 0) + 1);
      return n + Buffer.byteLength(r.body ?? "");
    }, 0);
    const pub = job.publication_ref ? j.get(job.publication_ref) : null;
    if (pub) {
      assert.equal(pub.job_id, job.id);
      assert.equal(pub.journal_sequence, job.frame);
    }
    segments.push({
      id: job.id,
      seq,
      lane: job.lane,
      stage: job.stage,
      facts,
      items,
      product: facts * items,
      selected: selection.selected.length,
      read: packet.reads.length,
      bytes,
      resumes: job.resumes,
      state: job.state,
      wait: job.next_attempt_at,
      firstError: job.first_error,
      publication: pub?.journal_sequence,
      sourceUpper: selection.sweep.upper_event_sequence,
    });
  }
  const publications = segments.flatMap((s) =>
    s.publication ? [s.publication] : [],
  );
  assert.equal(distinct(publications).length, publications.length);
  const sweeps = j.latest("AlignmentSweep").map((r) => ({
    generation: r.generation,
    upper: r.upper_event_sequence,
    reviewed: r.reviewed_count,
    holes: r.hole_count,
    state: r.state,
    remaining: j.get(r.cursor_ref).remaining,
  }));
  const schedule = j.changes("AlignmentSchedule").map((s) => ({
    frame: s.frame,
    at: s.updated_at,
    next: s.next_due_at,
    pending: s.pending,
    owner: s.owner_job_id,
    last: s.last_job_id,
  }));
  return {
    schedule,
    segments,
    sweeps,
    findings: j.latest("AlignmentFinding"),
    reads: {
      totalBytes,
      repeatBytes,
      claimWorldReads: worldReads,
      unique: reads.size,
      total: [...reads.values()].reduce((a, b) => a + b, 0),
      repeated: [...reads.values()].reduce((a, b) => a + b - 1, 0),
    },
  };
}
export function report(dir: string, sha: string) {
  const load = (name: string) => read(dir + "/" + name + ".json");
  const closed = load("closed"),
    freeze = load("freeze");
  assert.equal(digest(closed), sha, "RECEIPT_HASH");
  const { ["closed.json"]: _, ...all } = manifest(owned(dir));
  assert.deepEqual(all, closed.files);
  assert.equal(closed.token, digest(freeze));
  const expected = load("expected"),
    snapshot = freeze.snapshot;
  assert.equal(snapshot.answerHash, digest(expected));
  const p4 = snapshot.profile === integration;
  const second = secondStage(snapshot.profile);
  if (p4 || snapshot.campaign === campaign) checkSnapshot(snapshot);
  const current = snapshot.profile === profile || second;
  assert(current || snapshot.profile === undefined, "UNKNOWN_PROFILE");
  const window = second
    ? readWindow(snapshot.window, snapshot.profile)
    : undefined;
  if (current) {
    if (window !== undefined) {
      admitIntegration(snapshot.scenario, snapshot.live, snapshot.quick);
      if (snapshot.live)
        checkApproval(
          snapshot,
          freeze.approval,
          snapshot.profile === priorIntegration,
        );
      else assert.equal(freeze.approval, null);
      assert.equal(snapshot.configuration, digest(readMatrix(window)));
    } else admit(snapshot.scenario, snapshot.live, snapshot.quick);
    assert.deepEqual(
      snapshot.script,
      plan(snapshot.scenario, { live: snapshot.live, window }),
    );
    assert.deepEqual(expected, oracle(snapshot.scenario));
    assert.deepEqual(snapshot.model, model);
    assert.deepEqual(snapshot.env, {
      ...(window === undefined ? config : readMatrix(window).env),
      SECRETARY_MODE: snapshot.live ? "live" : "fixture",
    });
    assert.equal(snapshot.endpoint, endpoint);
  }
  assert.equal(load("reserved").token, closed.token);
  const names = Object.keys(all);
  const incomplete = names.filter(
    (n) =>
      n.endsWith(".request") && !names.includes(n.slice(0, -8) + ".result"),
  );
  const basic = {
    head: snapshot.head,
    ...(current ? { profile: snapshot.profile } : {}),
    ...(second ? { window, configuration: snapshot.configuration } : {}),
    ...(p4
      ? {
          branch: snapshot.branch,
          windowPolicy: snapshot.windowPolicy,
          announced: snapshot.transport.announced,
          candidates: snapshot.candidates,
          expansion: snapshot.expansion,
          opportunityPolicy: snapshot.opportunityPolicy,
          workPolicy: snapshot.workPolicy,
          workload: snapshot.workload,
          campaign: snapshot.campaign,
        }
      : {}),
    ...(second && snapshot.live
      ? {
          campaign: freeze.approval.selection.version,
          windowRun: freeze.approval.selection.run,
          windowReceipt: freeze.approval.selectionHash,
          variant: freeze.approval.selection.variant,
        }
      : {}),
    token: closed.token,
    scenario: snapshot.scenario,
    live: snapshot.live,
    quick: snapshot.quick ?? false,
    expected,
    incomplete,
  };
  if (closed.exit !== 0 || incomplete.length || !names.includes("end.json")) {
    const partial =
      p4 && names.includes("core/journal.jsonl") ? journal(dir) : null;
    const available = partial
      ? names
          .filter((n) => n.endsWith(".request"))
          .map((n) => ({
            q: read(dir + "/" + n),
            r: incomplete.includes(n)
              ? null
              : read(dir + "/" + n.slice(0, -8) + ".result"),
          }))
          .sort((a, b) => a.q.sequence - b.q.sequence)
      : [];
    return {
      ...(partial
        ? {
            pressure: summarizePressure(
              available,
              snapshot.live,
              partial.events,
              partial.get,
            ),
          }
        : {}),
      ...(p4
        ? {
            accountBlocked: names.some(
              (n) =>
                n.endsWith(".error") &&
                read(dir + "/" + n).accountBlocked === true,
            ),
          }
        : {}),
      ...basic,
      status: "INCOMPLETE",
      ...(second
        ? {
            exit: closed.exit,
            reservations: names.filter((n) => n.endsWith(".request")).length,
            interrupted: names.includes("interrupted.json")
              ? (load("interrupted").sessionState.recovery_error ?? null)
              : null,
            progress: names.filter((n) => /^save-\d+-\d+-\d+\.json$/.test(n)),
          }
        : {}),
      failure: names.includes("first-failure.json")
        ? load("first-failure")
        : null,
    };
  }
  const j = journal(dir),
    end = load("end");
  const restore = load("restore-check");
  assert.deepEqual(restore.original, restore.copy);
  for (const p of ["pg", "restore"])
    assert.equal(load(p + "-stopped").identity.pid, load(p + "-verified").pid);
  assert.equal(restore.sha256, all["db.pgcustom"]);
  assert.equal(j.chain[end.sequence], end.digest);
  const starts = names
    .filter((n) => /^ready-\d+\.json$/.test(n))
    .sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]))
    .map((n, i) => {
      const a = read(dir + "/" + n),
        exit = load("exit-" + i);
      assert.equal(a.session, end.session);
      assert.equal(a.domain, end.domain);
      assert.equal(j.chain[a.sequence], a.digest);
      assert.equal(exit.pid, a.pid);
      if (i) {
        const resumed = all["continuation-" + i + ".json"]
          ? load("continuation-" + i)
          : null;
        const cut = resumed?.checkpoint ?? load("cut-" + (i - 1)),
          prior = load("exit-" + (i - 1));
        if (resumed) {
          assert.equal(resumed.token, closed.token);
          assert.deepEqual(resumed.sourceExit, prior);
          assert.equal(load("import-" + i).closedHash, resumed.closedHash);
          assert.equal(j.chain[cut.sequence], cut.digest);
          for (const [file, sha] of Object.entries(cut.calls))
            assert.equal(all["calls/" + file], sha);
        } else assert.equal(prior.cut, digest(cut));
        if (resumed)
          assert(prior.code === 20 || prior.code === 1 || prior.signal);
        else if (snapshot.scenario === "cut" && !snapshot.live)
          assert.equal(prior.signal, "SIGKILL");
        else {
          assert.equal(prior.code, 10);
          assert.equal(prior.signal, null);
        }
        assert.equal(cut.pid, prior.pid);
        assert.notEqual(cut.pid, a.pid);
        assert(cut.epoch < a.epoch);
        assert.equal(cut.data_domain_id, a.api.data_domain_id);
        assert.deepEqual(cut.schedule, a.schedule);
      }
      return {
        pid: a.pid,
        epoch: a.epoch,
        session: a.session,
        domain: a.domain,
        instance: a.api.instance_id,
        ...(current ? { index: a.index, genesis: a.genesis } : {}),
        readyMs: a.readyMs,
        sequence: a.sequence,
        rss: a.rss,
        cas: a.cas,
        database: a.database,
      };
    });
  const diagnoses = names
    .filter((n) => /^diagnostics-.+\.json$/.test(n))
    .map((name) => {
      const { a, b } = read(dir + "/" + name);
      assert.deepEqual(a.result, b.result);
      if (second) assert.deepEqual(a.before, b.before);
      assert.equal(a.sha, b.sha);
      assert.equal(digest(a.result), a.sha);
      assert.equal(
        j.chain[Number(a.before.journal_sequence)],
        a.before.journal_digest,
      );
      if (current) {
        assert.deepEqual(
          a.result.overview[0].roles,
          snapshot.policies.overview,
        );
        assert.deepEqual(a.index, b.index);
      }
      const pages = routes.map((r) => {
        const rows = a.result[r];
        assert(rows.length);
        for (const page of rows) {
          assert.equal(page.diagnostics_schema_version, "4");
          assert.equal(page.capability_version, 4);
          assert.deepEqual(page.watermark, a.before);
        }
        assert(!rows.at(-1).next_cursor);
        return rows.length;
      });
      return { name, pages, watermark: a.before };
    });
  const final = load("diagnostics-end").a.result;
  const observed = final.calls.flatMap((p: Row) => p.items);
  if (snapshot.live) assert.equal(snapshot.endpoint, endpoint);
  const ledger: Call[] = audit(
    dir + "/calls",
    closed.token,
    snapshot.endpoint,
  ).map(({ q, r }) => {
    const event = j.events.find((e) => e.event_id === q.event)!;
    assert.equal(event.event_type, "model.payload");
    const payload = j.get(event.payload),
      body = JSON.parse(q.body);
    assert.equal(payload.call_id, q.call.id);
    assert.equal(payload.role, q.role);
    if (snapshot.endpoint === endpoint) {
      assert.equal(
        q.session,
        q.call.scope.execution_id ?? q.call.scope.session_id ?? q.session,
      );
      assert.equal(body.stream_options?.include_usage, true);
      // Replay F1 with its original low-only contract.
      const off = snapshot.transport.alignment?.reasoning === "off";
      verifyThinking(q.role, body, off, p4);
      if (p4 || (off && q.role === "alignment"))
        assert.deepEqual(parse(r.wire, true), r.parsed);
    }
    assert.deepEqual(j.get(payload.payload_ref), body);
    const call = j.latest("ModelCall").find((c) => c.id === q.call.id)!;
    assert.equal(call.state, "RESPONSE_SAVED");
    const saved = j.get(call.response);
    assert.deepEqual(saved.content, r.done.content);
    assert.deepEqual(
      toolCalls(r.wire),
      saved.content
        .filter((x: Row) => x.type === "toolCall")
        .map((x: Row) => ({ id: x.id, name: x.name, args: x.arguments })),
    );
    const diagnosis = observed.find((c: Row) => c.id === q.call.id);
    assert(diagnosis && diagnosis.role === q.role);
    assert.equal(diagnosis.budget.effective_context_window, window ?? 100000);
    assert.equal(payload.inputTokens, q.budget.estimated_tokens);
    assert.equal(payload.outputTokens, body.max_tokens);
    if (!current) return { q, r, payload, body };
    assert.equal(q.profile, snapshot.profile);
    assert.equal(q.window, window);
    assert(event.frame <= q.sequence);
    assert.equal(q.call.transport_attempt, 1);
    assert.equal(q.call.logical_key, call.logical_key);
    assert.equal(q.call.request_slot_id, call.request_slot_id);
    assert.equal(q.call.context_id, call.context_id);
    const { frame, epoch, ...dispatch } = j
      .latest("ModelCall", q.sequence)
      .find((c) => c.id === call.id)!;
    assert.equal(dispatch.state, "IN_FLIGHT");
    assert.deepEqual(q.call, dispatch);
    assert.equal(payload.context_id, call.context_id);
    const context = j
      .latest("Context", q.sequence)
      .find((c) => c.id === call.context_id)!;
    assert.equal(
      q.session,
      call.scope.execution_id ?? call.scope.session_id ?? context.loop_id,
    );
    assert.equal(context.call_id, call.id);
    assert.deepEqual(q.preflight, context.request_budget);
    assert.deepEqual(diagnosis.budget, q.budget);
    assert.deepEqual(
      diagnosis.wire_generation,
      generation(q.role, body, q.budget, window),
    );
    assert.equal(diagnosis.stop_reason, saved.stopReason);
    assert.equal(saved.stopReason, r.done.stopReason);
    assert.equal(
      r.parsed.finish,
      saved.stopReason === "toolUse" ? "tool_calls" : saved.stopReason,
    );
    assert.deepEqual(diagnosis.request_evidence.semantic, payload.evidence);
    assert.equal(
      diagnosis.request_evidence.semantic.model_config.model,
      model.id,
    );
    const { counts } = r.observation;
    for (const [field, key] of Object.entries({
      prompt_tokens: "prompt",
      cached_input_tokens: "cached",
      output_tokens: "output",
      reasoning_tokens: "reasoning",
    })) {
      const observed = diagnosis.usage[field];
      if (observed !== null)
        assert.equal(observed, counts[key], "USAGE_CONFLICT_" + field);
    }
    const header =
      q.role === "main"
        ? layout(
            context,
            j
              .latest("Context", q.sequence)
              .find((c) => c.id === context.source_context_id)!,
            j
              .latest("MainPromptSnapshot", q.sequence)
              .find((s) => s.id === context.loop_id)!,
            j.get,
            body.messages,
            payload.evidence.blocks,
          )
        : undefined;
    if (second && header) {
      Object.assign(header, {
        snapshot: context.memory_snapshot_ref.sha256,
        host: context.messages[header.index + 1].content.sha256,
      });
      for (const { id, index } of header.inputPositions) {
        const input = j.latest("Input", q.sequence).find((i) => i.id === id);
        assert(input && input.session_id === q.session);
        assert.equal(
          hash(text(body.messages[index])),
          input.payload.sha256,
          "INPUT_BYTES_DRIFT",
        );
      }
    }
    return { q, r, payload, body, header, diagnosis };
  });
  assert.equal(
    j.events.filter((e) => e.event_type === "model.payload").length,
    ledger.length,
  );
  if (current) {
    assert.equal(ledger.length, observed.length);
    assert.equal(ledger.length, j.latest("ModelCall").length);
    for (const { q } of ledger)
      assert(
        starts.some(
          (s) =>
            s.pid === q.pid && s.epoch === q.epoch && s.sequence <= q.sequence,
        ),
      );
  }
  let expectedVersion =
    second && snapshot.live ? freeze.approval.probe.returnedVersion : "UNKNOWN";
  const observations: Row[] | undefined =
    p4 && snapshot.scenario === "cold" ? [] : undefined;
  const metrics = ledger.map((call) => {
    const { q, r, payload, body, diagnosis } = call;
    const u = r.parsed.usage;
    const service = second
      ? serviceMetadata(r.wire, expectedVersion)
      : undefined;
    if (service) expectedVersion = service.returnedVersion;
    const [prompt, cached, completion, reasoning] = current
      ? [
          r.observation.counts.prompt,
          r.observation.counts.cached,
          r.observation.counts.output,
          r.observation.counts.reasoning,
        ]
      : numbers([
          u?.prompt_tokens,
          u?.prompt_tokens_details?.cached_tokens ?? u?.prompt_cache_hit_tokens,
          u?.completion_tokens,
          u?.completion_tokens_details?.reasoning_tokens ??
            u?.opencode?.tokens?.reasoning,
        ]);
    return {
      id: q.call.id,
      phase: q.epoch,
      ...(observations && q.role === "main" ? { pid: q.pid } : {}),
      role: q.role,
      step: q.step,
      at: q.at,
      firstByteMs: r.first - q.mono,
      elapsedMs: r.mono - q.mono,
      prompt,
      cached,
      uncached: prompt != null && cached != null ? prompt - cached : null,
      completion,
      reasoning,
      estimated: q.budget.estimated_tokens,
      budget: q.budget,
      model: r.parsed.model,
      ...(second
        ? {
            ...service,
            countMethod: q.budget.count_method,
            countSource: q.budget.count_source,
            estimatedHeadroom:
              q.budget.usable_input_tokens - q.budget.estimated_tokens,
            providerHeadroom:
              !snapshot.live || prompt === null
                ? null
                : q.budget.usable_input_tokens - prompt,
          }
        : {}),
      ids: r.parsed.ids,
      billing: u?.opencode?.billing_source ?? "UNKNOWN",
      listCost: u?.opencode?.list_cost ?? null,
      paid: u?.cost ?? null,
      allowance: u?.opencode?.allowance ?? null,
      billedTokens: u?.opencode?.tokens ?? null,
      goSession: q.session ?? null,
      header: headers(call),
      ...(current
        ? {
            preflight: q.preflight,
            wireGeneration: diagnosis!.wire_generation,
            usage: diagnosis!.usage,
            reasoningBytes: r.observation.reasoningBytes,
            piStop: diagnosis!.stop_reason,
            emptyText: !r.parsed.text.trim(),
            tools: r.done.content
              .filter((x: Row) => x.type === "toolCall")
              .map((x: Row) => x.name),
            previous: payload.evidence.previous_call_id,
            firstChangedBlock: payload.evidence.earliest_changed_block,
            resident: payload.resident_input_ids,
            index: q.index,
          }
        : {}),
      prefix: payload.evidence.prefix_match_bytes,
      ...(second
        ? { bytes: Buffer.byteLength(q.body), config: snapshot.configuration }
        : {}),
      body: q.bodyHash,
      wire: r.sha,
      finish: r.parsed.finish,
    };
  });
  const main = ledger.filter((x) => x.q.role === "main");
  const projection = readProjections(
    j,
    main,
    current,
    window,
    observations,
    !p4,
  );
  const pressure = p4
    ? summarizePressure(ledger, snapshot.live, j.events, j.get)
    : null;
  if (pressure) verifyRecovery(pressure, j, projection, main, names, load);
  const turnCounts = second
    ? frozenTurns(main.map((c) => c.header!))
    : undefined;
  const steps: Step[] = snapshot.script;
  const questions = steps.flatMap(([op], i) =>
    op === "ask" ? [{ step: i, answer: load("reply-" + i).answer }] : [],
  );
  const last = questions.at(-1);
  const targets = steps.flatMap(([op, v]) => {
    if (op !== "main" && op !== "inventory") return [];
    const atoms = isInventory(snapshot.scenario)
      ? expected.slice(0, 4)
      : snapshot.scenario === "T4"
        ? ["栎木 G7V-42 缎面", "YL0943"]
        : [];
    return atoms
      .filter((atom: string) => String(v).includes(atom))
      .map((atom: string) => ({ atom, original: String(v) }));
  });
  if (current && isInventory(snapshot.scenario)) {
    assert(starts.length >= 2 && last && targets.length === 4);
    assert.equal(j.latest("Execution").length, 0);
    assert.equal(j.latest("Operation").length, 0);
    assert.equal(j.latest("TaskPlan").length, 0);
    assert.equal(
      main.findLast((c) => c.q.step === last.step)?.r.parsed.text,
      last.answer,
    );
  }
  if (current && snapshot.scenario === "task") {
    assert.equal(ledger.length, 1);
    assert.equal(ledger[0].q.role, "task");
    assert.equal(j.latest("Operation").length, 0);
    assert.equal(j.latest("AuthorizationRequest").length, 0);
    assert.equal(j.latest("Execution").length, 1);
    assert.equal(j.latest("Execution")[0].state, "SUCCEEDED");
    assert.deepEqual(load("task-check-1").files, []);
  }
  const coldEvidence = last
    ? cold(
        j,
        ledger,
        projection.exits,
        last.step,
        targets,
        last.answer,
        current ? starts.at(-1) : undefined,
        second,
      )
    : [];
  const input = j.latest("Input").map((i) => {
    const claimed = j
      .changes("Input")
      .find((r) => r.id === i.id && r.state === "CLAIMED");
    const call = main.find((c) => c.q.sequence >= (claimed?.frame ?? Infinity));
    return {
      id: i.id,
      producer: i.producer,
      bytes: i.payload.bytes,
      state: i.state,
      at: i.received_at,
      claimMs: claimed ? ms(i.received_at, claimed.updated_at) : null,
      dispatchMs: call ? ms(i.received_at, call.q.at) : null,
      completionMs:
        i.state === "HANDLED" ? ms(i.received_at, i.updated_at) : null,
    };
  });
  const checkpoints = names
    .filter(
      (n) =>
        /^(before|after|in-flight)-\d+\.json$/.test(n) ||
        n === "busy.json" ||
        /^capacity-(research-)?\d+-(first|after)\.json$/.test(n),
    )
    .map((n) => {
      const s = read(dir + "/" + n);
      assert.equal(j.chain[s.sequence], s.digest);
      const outstanding = s.Input.filter((i: Row) => i.state !== "HANDLED");
      return {
        name: n,
        ...(n.startsWith("capacity-")
          ? {
              owner: s.owner,
              due: s.due,
              prefix: s.prefix,
              backlog: s.backlog,
              ...(p4
                ? {
                    block: s.block,
                    blockedAt: s.blockedAt,
                    failedAt: s.failedAt,
                    upper: s.upper,
                    generation: s.generation,
                    round: s.round,
                    firstError: s.firstError,
                    elapsedMs: s.elapsedMs,
                  }
                : {}),
              state: s.sessionState.state,
            }
          : {}),
        step: s.step,
        at: s.at,
        rss: s.rss,
        sequence: s.sequence,
        event: s.event,
        index: s.index,
        oldestMs: Math.max(
          0,
          ...outstanding.map((i: Row) => ms(i.received_at, s.at)),
        ),
        outstanding: outstanding.length,
        unmerged: s.MemoryExtractionJob.filter((r: Row) => !r.merged).length,
        cycles: s.cycles.length,
        items: s.items.length,
        facts: s.WorldAssertion.length,
        header: size(s.header.content),
      };
    })
    .sort((a, b) => a.sequence - b.sequence);
  const roleTotals = Object.fromEntries(
    snapshot.model
      ? ["main", "task", "summary", "extraction", "alignment"].map((role) => {
          const group = metrics.filter((m) => m.role === role);
          return [
            role,
            {
              calls: group.length,
              worstMs: group.length
                ? Math.max(...group.map((m) => m.elapsedMs))
                : null,
              observedPrompt: group.filter((m) => m.prompt !== null).length,
              observedCache: group.filter((m) => m.cached !== null).length,
            },
          ];
        })
      : [],
  );
  return {
    ...basic,
    status: snapshot.live ? "REVIEW_REQUIRED" : "FIXTURE_ONLY",
    starts,
    diagnoses,
    roleTotals,
    ...(pressure ? { pressure } : {}),
    ...(second
      ? {
          turnCounts,
          tasks: steps.flatMap(([op], i) => {
            if (op !== "check-task") return [];
            const check = load("task-check-" + i);
            const t = j.latest("TaskPlan").find((t) => t.id === check.task.id);
            const e = j
              .latest("Execution")
              .find((e) => e.id === check.execution.id);
            assert(t && e && e.task_id === t.id && e.state === "SUCCEEDED");
            assert.equal(t.task_mode, check.task.task_mode);
            assert.equal(e.task_mode, check.execution.task_mode);
            assert.equal(e.result_id, check.execution.result.id);
            const strict = snapshot.scenario === "strict";
            if (strict) {
              assert.deepEqual(check.files, ["strict.txt"]);
              assert.equal(
                all["core/workspaces/" + t.id + "/work/strict.txt"],
                hash("STRICT_APPROVED_OK"),
              );
              assert.equal(j.latest("AuthorizationRequest").length, 1);
              assert.equal(
                j.latest("AuthorizationRequest")[0].state,
                "CONSUMED",
              );
              assert.equal(j.latest("Operation").length, 1);
              assert.equal(j.latest("Operation")[0].effect, "APPLIED");
            }
            return [
              {
                id: t.id,
                execution: e.id,
                mode: e.task_mode,
                files: check.files,
                criteria: check.execution.result.criterion_results,
              },
            ];
          }),
          quiet: names
            .filter((n) => /^quiet-\d+-\d+\.json$/.test(n))
            .map((n) => {
              const s = read(dir + "/" + n);
              assert.equal(j.chain[s.sequence], s.digest);
              assert(Number(s.schedule.next_due_ms) > s.due);
              assert.equal(
                s.Input.length,
                load("before-" + s.step).Input.length,
              );
              return {
                due: s.due,
                at: s.at,
                schedule: s.schedule,
                sequence: s.sequence,
              };
            }),
        }
      : {}),
    ...(current
      ? {
          overview: final.overview[0].roles,
          failures: j.history
            .filter(
              (x) =>
                [
                  "CompactionJob",
                  "MemoryExtractionJob",
                  "AlignmentJob",
                ].includes(x.record_type) && x.state === "FAILED",
            )
            .map((x) => ({
              frame: x.frame,
              role: x.record_type,
              id: x.id,
              error: x.validation_errors ?? x.error ?? x.last_error,
              retry: x.next_attempt_at,
            })),
          ...(snapshot.scenario === "task"
            ? { task: load("task-result").summary }
            : {}),
        }
      : {}),
    metrics,
    questions,
    input,
    checkpoints,
    projection,
    ...(observations
      ? {
          coldContinuation: continuation(
            {
              projection,
              checkpoints,
              starts,
              pressure,
              metrics,
              input,
              live: snapshot.live,
              window,
            },
            observations,
            bindTurns(j, main, freeze.requests, load, snapshot.live, window),
          ),
        }
      : {}),
    coldEvidence,
    alignment: alignment(j),
    frames: j.chain.length - 1,
    events: j.events.length,
    cas: end.cas,
    database: end.database,
    gap: names
      .filter((n) => n.startsWith("gap-"))
      .map((n) => read(dir + "/" + n)),
    activity: activity(j, ledger, steps, projection.exits, load),
    execution: j.latest("Execution"),
    dispatch: j.latest("Dispatch"),
    timers: j.latest("WakeTimer"),
    operations: j.latest("Operation"),
    pending: j.latest("WorldProposal"),
    world: j.latest("WorldAssertion"),
    control: steps.flatMap(([op], i) =>
      ["pre", "post"].includes(op)
        ? [
            {
              op,
              step: i,
              header:
                metrics.find((m) => m.step === i && m.role === "main")
                  ?.header ?? null,
            },
          ]
        : [],
    ),
    noAutomaticSemanticGrade: true,
  };
}
if (path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [root, sha] = process.argv.slice(2);
  console.log(JSON.stringify(report(path.resolve(root), sha)));
}
function exposure(m: Row) {
  const body = JSON.parse(m.q.body);
  return body.messages
    .filter((v: Row) => v.role === "user")
    .map((v: Row) => text(v));
}
function activity(
  j: Journal,
  calls: Call[],
  steps: Step[],
  boundaries: Row[],
  load: (name: string) => Row,
) {
  const tasks = j.latest("TaskPlan");
  const dispatch = j.latest("Dispatch");
  const executions = j.latest("Execution");
  const packets = calls
    .filter((c) => c.q.role === "task")
    .flatMap((c) => {
      const assignment = exposure(c).find((s: string) =>
        s.includes("secretary.agent-task.v1"),
      );
      if (!assignment) return [];
      const p = JSON.parse(assignment);
      const d = dispatch.find(
        (r) => r.execution_id === p.identity.execution_id,
      );
      const e = executions.find((r) => r.id === p.identity.execution_id);
      const t = tasks.find((r) => r.id === p.identity.task_id);
      assert(t && d && e && p.isolation.world_access === false);
      for (const r of [t, d, e]) {
        assert.equal(r.task_mode, p.task_mode);
        assert.equal(r.task_mode_revision, e.task_mode_revision);
        assert.equal(r.task_mode_source, e.task_mode_source);
      }
      return [
        {
          call: c.q.call.id,
          epoch: c.q.epoch,
          task: t.id,
          execution: e.id,
          mode: p.task_mode,
          source: e.task_mode_source,
          revision: e.task_mode_revision,
          isolation: p.isolation,
        },
      ];
    });
  if (tasks.length) assert(packets.length, "NO_TASK_PACKET");
  const requests = calls.map((call) => {
    const { q, r, payload, body } = call;
    const early = j
      .changes("Consciousness")
      .findLast((x) => x.frame <= q.sequence);
    const previous = calls.find(
      (c) => c.q.call.id === payload.evidence.previous_call_id,
    );
    const job = j
      .latest("AlignmentJob")
      .find((job) => job.call_id === q.call.id);
    const lookup = body.messages.some(
      (m: Row) => m.role === "tool" && text(m).includes('"source":"log"'),
    );
    const kinds = [
      ...(!previous ? ["first"] : []),
      ...(previous && previous.q.epoch !== q.epoch ? ["restart"] : []),
      ...(boundaries.some((x) => x.to === q.call.id && x.rawExit)
        ? ["exit"]
        : []),
      ...(job?.state === "NO_CHANGE" ? ["no_change_check"] : []),
      ...(job?.state === "COMMITTED" || steps[q.step]?.[0] === "correct"
        ? ["content_update"]
        : []),
      ...(previous &&
      digest(headers(previous).map((h) => h.sha)) ===
        digest(headers(call).map((h) => h.sha))
        ? ["same_header"]
        : []),
      ...(lookup ? ["log_result"] : []),
    ];
    return {
      id: q.call.id,
      observations: kinds,
      role: q.role,
      at: q.at,
      frame: q.sequence,
      consciousness: early?.revision,
      mainHeader: headers(call),
      phase: q.epoch,
      step: q.step,
      op: steps[q.step]?.[0],
      elapsed: r.mono - q.mono,
    };
  });
  const pendingAt = (frame: number, at: string) => {
    const inputs = j
      .latest("Input", frame)
      .filter((i) => ["CLAIMED", "ACCEPTED"].includes(i.state));
    const cycles = j
      .latest("MaintenanceCycle", frame)
      .filter((c) => c.state === "PENDING");
    const unmerged = j
      .latest("MemoryExtractionJob", frame)
      .filter((e) => !e.merged);
    return {
      inputs: inputs.length,
      cycles: cycles.length,
      unmerged: unmerged.length,
      oldestInputMs: Math.max(0, ...inputs.map((i) => ms(i.received_at, at))),
      oldestPendingCycleMs: Math.max(
        0,
        ...cycles.map((c) =>
          ms(
            j.changes("MaintenanceCycle").find((x) => x.id === c.id)!
              .updated_at,
            at,
          ),
        ),
      ),
    };
  };
  const due = j
    .changes("AlignmentSchedule")
    .filter((r) => !!r.pending)
    .map((r) => ({
      frame: r.frame,
      at: r.updated_at,
      first: r.pending.first_due_at,
      last: r.pending.last_due_at,
      coalesced: r.pending.coalesced,
      ...pendingAt(r.frame, r.updated_at),
    }));
  const omission = steps.flatMap(([op], step) => {
    if (op !== "ordinary") return [];
    const before = load("after-" + step);
    const next = j
      .changes("AlignmentJob")
      .find((r) => r.frame > before.sequence);
    return [
      {
        step,
        frame: before.sequence,
        nextAlignment: next?.frame ?? null,
        phase: before.phase,
        previousAlignment: before.AlignmentJob.length,
        maintenance: before.cycles.map((c: Row) => c.id),
        items: before.items,
        commitments: before.cs.commitments,
        header: size(before.header.content),
        published: before.AlignmentFinding.map((f: Row) => f.id),
      },
    ];
  });
  const timing = executions.map((e) => ({
    id: e.id,
    state: e.state,
    serviceMs: e.ended_at && e.started_at ? ms(e.started_at, e.ended_at) : null,
    mode: e.task_mode,
  }));
  return {
    packets,
    requests,
    due,
    timing,
    omission,
    settings: j.latest("SettingsApplication"),
    pendingWorld: j.latest("WorldProposal"),
    receipts: j.latest("MemoryDeltaReceipt"),
    auth: j.latest("AuthorizationRequest"),
    rules: j.latest("AuthorizationRule"),
  };
}
