// Read-only reconciliation of exported WP6 evidence. JSON output is private.
// Invoke with a stopped, verified arm directory. Never import product code.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
const root = path.resolve(process.argv[2]);
const bytes = (n) => fs.readFileSync(path.join(root, n));
const load = (n) => JSON.parse(bytes(n));
const sha = (value) => createHash("sha256").update(value).digest("hex");
const digest = (o) => sha(JSON.stringify(o));
const subset = (a, b) => a.filter((v) => !b.includes(v));
const delta = (a, b) => Date.parse(b) - Date.parse(a);
const uniq = (a) => [...new Set(a)];
const count = (rows) =>
  Object.fromEntries(
    uniq(rows).map((r) => [r, rows.filter((v) => v === r).length]),
  );
const receipt = load(
    fs.existsSync(root + "/verified.json") ? "verified.json" : "failed.json",
  ),
  report = load("audit.json"),
  freeze = load("freeze.json"),
  end = load("end.json");
assert.equal(fs.realpathSync(root), root);
assert.equal(receipt.audit, digest(report));
for (const [name, hash] of Object.entries(receipt.files))
  assert.equal(sha(bytes(name)), hash, name);
assert.deepEqual(
  load("restore-check.json").original,
  load("restore-check.json").copy,
);
const restored = receipt.files["restoration.json"]
  ? load("restoration.json")
  : undefined;
if (restored) {
  assert(!restored.offline);
  assert.equal(restored.original, digest(freeze));
  for (const [name, value] of Object.entries(restored.calls))
    assert.equal(receipt.files["calls/" + name], value);
  for (const m of report.metrics) {
    const file = m.call + ".request";
    const q = load("calls/" + file);
    if (restored.calls[file]) continue;
    assert.equal(q.restoreHash, digest(restored));
    assert(!restored.denied.includes(q.call.logical_key));
    if (restored.denied.length) assert(q.step > restored.step);
  }
}
assert(
  load("pg-stopped.json").identity.pid === (restored?.pg.pid ?? freeze.pg.pid),
);
assert(
  load("restore-stopped.json").identity.pid ===
    load("restore-verified.json").pid,
);
function get(ref) {
  assert(
    ref.path === "objects/" + ref.sha256 && /^[0-9a-f]{64}$/.test(ref.sha256),
  );
  const b = bytes("core/" + ref.path);
  assert.equal(sha(b), ref.sha256);
  assert.equal(b.length, ref.bytes);
  return JSON.parse(b);
}
const chain = ["0".repeat(64)],
  events = [],
  records = [];
const journal = bytes("core/journal.jsonl").toString();
assert(journal.endsWith("\n"));
for (const line of journal.trimEnd().split("\n")) {
  const frame = JSON.parse(line),
    payload = Buffer.from(frame.payload_b64, "base64");
  assert.equal(sha(payload), frame.sha256);
  const tx = JSON.parse(payload);
  assert.equal(tx.sequence, chain.length);
  assert.equal(tx.previous_digest, chain.at(-1));
  chain.push(frame.sha256);
  for (const event of tx.log_records) {
    assert.equal(event.sequence, events.length + 1);
    events.push({ ...event, frame: tx.sequence });
  }
  for (const m of tx.mutations) {
    const row = get(m.snapshot);
    assert.equal(row.revision, m.new_revision);
    assert.equal(row.id, m.object_id);
    records.push({ seq: tx.sequence, epoch: tx.owner_epoch, row });
  }
}
assert.equal(chain.at(-1), report.digest);
assert.equal(chain.length - 1, report.frames);
assert.equal(chain[end.sequence], end.digest);
const originals = events.filter((e) =>
  [
    "input.accepted",
    "main.message",
    "execution.finished",
    "feedback.delivered",
    "notification.queued",
    "world.owner_requested",
  ].includes(e.event_type),
);
assert.deepEqual(
  originals.map((o) => o.event_id),
  report.originals.map((o) => o.id),
);
const select = (t) => records.filter((r) => r.row.record_type === t);
const latest = (t, seq) => [
  ...new Map(
    select(t)
      .filter((r) => r.seq <= seq)
      .map(({ row }) => [row.id, row]),
  ).values(),
];
const worldAt = (seq) => latest("WorldAssertion", seq);
const source = (id) => originals.find((e) => e.event_id === id);
const validated = [];
const reads = new Map(),
  decisions = new Map();
for (const { job, decision, pub } of report.verified) {
  if (!job.selection_ref) continue;
  const s = get(job.selection_ref),
    read = get(job.read_ref);
  assert.equal(s.sweep.journal_digest, chain[s.sweep.journal_sequence]);
  assert.equal(
    s.sweep.upper_event_sequence,
    events.filter((e) => e.frame <= s.sweep.journal_sequence).length,
  );
  assert.equal(s.sweep.domain, end.domain);
  assert.equal(s.sweep.genesis, end.genesis);
  assert.equal(s.lane, job.lane);
  assert.deepEqual(
    s.refs,
    read.reads.map((r) => r.ref),
  );
  assert.deepEqual(
    s.selected.filter((u) => u.ref).map((u) => u.ref),
    s.refs,
  );
  if (pub) {
    assert.equal(pub.job_id, job.id);
    assert.deepEqual(decision, get(job.candidate_ref));
    assert.equal(
      pub.journal_sequence,
      records.find(
        (x) =>
          x.row.id === job.id &&
          x.row.publication_ref?.sha256 === job.publication_ref.sha256,
      ).seq,
    );
  }
  if (decision)
    assert.deepEqual(
      decision.assessments.map((a) => a.id),
      decision.judged_ids,
    );
  reads.set(job.id, read.reads);
  decisions.set(job.id, decision);
  const call = job.call_id && load("calls/" + job.call_id + ".request");
  const visible = read.reads.filter(
    (r) => r.status === "ready" || r.status === "sliced",
  );
  if (call) {
    assert.equal(call.job.id, job.id);
    const input = JSON.parse(JSON.parse(call.body).messages.at(-1).content);
    assert.equal(input.sources.length, visible.length);
    for (const [i, s] of input.sources.entries()) {
      assert.equal(s.key, "s" + (i + 1));
      for (const k of [
        "ref",
        "offset",
        "body_hash",
        "total_length",
        "body",
        "provenance",
      ])
        assert.deepEqual(s[k], visible[i][k]);
    }
    if (decision) {
      const response = load("calls/" + job.call_id + ".result").done;
      const parsed = JSON.parse(
        response.content
          .filter((c) => c.type === "text")
          .map((c) => c.text)
          .join("")
          .trim()
          .replace(/^```(?:json)?\s*/i, "")
          .replace(/\s*```$/, ""),
      );
      for (const assessment of parsed.assessments) {
        const i = input.sources.find((s) =>
          [s.key, s.ref.id].includes(assessment.id),
        );
        assert(i);
        assert(
          decision.assessments.some(
            (a) =>
              a.id === i.ref.id &&
              a.verdict === assessment.verdict &&
              a.reason === assessment.reason,
          ),
        );
      }
      assert.equal(parsed.proposals.length, decision.proposals.length);
    }
  } else assert.equal(visible.length, 0);
  for (const r of read.reads) {
    assert.equal(r.ref.domain, end.domain);
    assert.equal(r.ref.genesis, end.genesis);
    if (r.ref.source === "log") {
      const e = source(r.ref.id);
      assert(e);
      assert.equal(e.frame, r.ref.journal_sequence);
      assert.equal(e.payload.sha256, r.ref.payload_hash);
    } else {
      const f = worldAt(r.ref.journal_sequence).find((f) => f.id === r.ref.id);
      assert.equal(f?.revision, r.ref.revision);
      if (r.body !== undefined) {
        const value =
          typeof f.value === "string" ? f.value : JSON.stringify(f.value);
        assert.equal(sha(value), r.body_hash);
        assert.equal(
          Array.from(value)
            .slice(r.offset, r.next_offset ?? r.total_length)
            .join(""),
          r.body,
        );
      }
    }
  }
  validated.push({
    job: job.id,
    selection: job.selection_ref.sha256,
    reads: read.reads.length,
    model: visible.length,
    world: visible.filter((r) => r.source === "world").length,
    judgments: decision?.judged_ids.length,
    published: pub?.journal_sequence,
  });
}
const intervals = [];
for (const { seq, row: f } of select("AlignmentFinding")) {
  if (!f.forward_ref) continue;
  const p = get(f.forward_ref),
    c = get(p.coverage_ref);
  assert.equal(chain[p.journal_sequence], p.journal_digest);
  assert.equal(
    p.upper_event_sequence,
    events.filter((e) => e.frame <= p.journal_sequence).length,
  );
  assert.equal(c.journal_digest, p.journal_digest);
  assert.equal(c.from_sequence, p.from_sequence);
  assert.equal(f.source_sequence, p.from_sequence);
  assert.equal(p.finding_key, f.finding_key);
  const entries = c.entries.map((e) => e.id);
  const missing = subset(
    originals
      .filter(
        (o) =>
          o.sequence > p.from_sequence && o.sequence <= p.upper_event_sequence,
      )
      .map((o) => o.event_id),
    entries,
  );
  // Preserve the old raw set difference, including retired revisions.
  // Only effective authorities belong to the forward gate. All owner
  // changes remain independently present in the history inventory.
  const authorities = worldAt(p.journal_sequence);
  const allWorldDifference = subset(
    authorities.map((f) => f.id),
    entries,
  );
  const worldMissing = subset(
    authorities
      .filter((f) => f.status === "LIVE")
      .flatMap((f) => [f.id, ...f.evidence_event_ids]),
    entries,
  );
  const associated = subset(
    originals
      .filter(
        (o) =>
          o.event_type === "execution.finished" &&
          o.sequence <= p.upper_event_sequence,
      )
      .map((o) => o.event_id),
    entries,
  );
  const used = [];
  for (const e of c.entries) {
    let offset = 0;
    for (const part of e.parts) {
      const r = reads.get(part.job_id).find((v) => v.ref.id === e.id);
      assert.equal(part.start, offset);
      assert.equal(part.start, r.offset ?? 0);
      assert.equal(part.end, r.next_offset ?? r.total_length ?? 0);
      assert.equal(
        part.verdict,
        decisions.get(part.job_id).assessments.find((v) => v.id === e.id)
          .verdict,
      );
      assert(
        report.verified.some(
          (j) => j.job.id === part.job_id && j.finding === f.id,
        ),
      );
      offset = part.end;
      used.push(part.job_id);
    }
    if (e.done) assert.equal(offset, e.offset);
  }
  const effective = report.verified.some(
    (v) =>
      v.pub?.journal_sequence === seq &&
      v.pub.finding_ids.includes(f.id) &&
      v.job.state === "COMMITTED",
  );
  const check = effective && f.state === "ADOPTED";
  const complete =
    c.remaining === 0 &&
    c.hole_count === 0 &&
    !missing.length &&
    !worldMissing.length &&
    !associated.length;
  intervals.push({
    seq,
    id: f.id,
    revision: f.revision,
    from: p.from_sequence,
    through: p.upper_event_sequence,
    bound: p.journal_sequence,
    disposition: p.disposition,
    state: f.state,
    entries: entries.length,
    missing,
    worldMissing,
    allWorldDifference,
    associated,
    parts: used.length,
    jobs: uniq(used),
    complete,
    effective,
    adoptionValid: check
      ? complete &&
        p.disposition === "CONFIRMED" &&
        p.journal_sequence === seq - 1
      : null,
  });
}
const files = Object.keys(receipt.files);
const steps = files
  .filter(
    (n) =>
      /^step-.*-before.json$/.test(n) &&
      files.includes(n.replace("-before", "-after")),
  )
  .sort()
  .map((n) => {
    const a = load(n),
      b = load(n.replace("-before", "-after"));
    for (const v of [a, b]) {
      assert.equal(chain[v.sequence], v.digest);
      assert.equal(v.headerHash, sha(v.header));
      assert.equal(v.session, end.session);
      assert.equal(v.domain, end.domain);
    }
    const input = files.includes("input-" + a.step + ".json")
      ? load("input-" + a.step + ".json")
      : null;
    const calls = report.metrics.filter((m) => m.step === a.step);
    const main = calls.filter((m) => m.role === "main");
    let prompt;
    if (input) {
      const event = source(input.eventIDs[0]);
      assert.equal(input.raw, get(event.payload).payload.sha256);
      assert.equal(load("answer-" + a.step + ".json").status.state, "HANDLED");
      prompt = main.map((m) => {
        const q = load("calls/" + m.call + ".request");
        const body = JSON.parse(q.body);
        const headers = body.messages
          .filter(
            (msg) =>
              typeof msg.content === "string" &&
              msg.content.startsWith(
                "Working memory (source history remains queryable): ",
              ),
          )
          .map((msg) => sha(msg.content));
        return {
          call: m.call,
          headers,
          matched: headers.includes(a.headerHash),
          resident: m.resident,
          original: q.body.includes("栎木 G7V-42 缎面"),
          code: q.body.includes("YL0943"),
          tools: body.messages
            .filter((msg) => msg.role === "tool")
            .map((msg) => msg.tool_call_id),
        };
      });
    }
    return {
      step: a.step,
      op: a.op,
      ms: delta(a.at, b.at),
      calls: count(calls.map((m) => m.role)),
      inputWait: input ? delta(input.at, main[0].start) : null,
      inflight: input?.job?.id,
      pre: a.headerHash,
      post: b.headerHash,
      same: a.header === b.header,
      sameMemory: digest(a.memory) === digest(b.memory),
      sameItems: digest(a.items) === digest(b.items),
      sameExtraction:
        digest(a.MemoryExtractionJob) === digest(b.MemoryExtractionJob),
      sameProof: digest(a.proof) === digest(b.proof),
      before: a.event,
      after: b.event,
      watermark: b.memory.covered_event_sequence ?? 0,
      index: b.index,
      proofBounds: b.proof.map((p) => p.bound),
      sweeps: b.AlignmentSweep.map((s) => [
        s.generation,
        s.state,
        s.reviewed_count,
        s.hole_count,
      ]),
      prompt,
    };
  });
const aligned = report.metrics.filter((m) => m.role === "alignment");
const sums = (ms) => ({
  requests: ms.length,
  input: ms.reduce((n, m) => n + m.usage.prompt_tokens, 0),
  output: ms.reduce((n, m) => n + m.usage.completion_tokens, 0),
  wire: ms.reduce((n, m) => n + m.wireBytes, 0),
  ms: ms.reduce((n, m) => n + m.ms, 0),
});
const sizes = (ss) => {
  const unique = [
    ...new Map(
      ss.map((s) => [[s.source, s.id, s.hash, s.offset, s.next].join("/"), s]),
    ).values(),
  ];
  const bytes = (x) => x.reduce((n, s) => n + s.bytes, 0);
  return {
    slices: ss.length,
    unique: unique.length,
    bytes: bytes(ss),
    distinctBytes: bytes(unique),
    reReadBytes: bytes(ss) - bytes(unique),
    world: ss.filter((s) => s.source === "world").length,
    log: ss.filter((s) => s.source === "log").length,
  };
};
const findings = report.findings.map((f) => {
  const checks = report.verified.filter((v) => v.finding === f.id);
  const rows = report.slices.filter((s) => s.finding === f.id);
  return {
    id: f.id,
    scope: f.scope,
    state: f.state,
    change: f.details.proposal?.change,
    reason: f.details.reason,
    source: f.source_sequence,
    upper: f.forward_upper_sequence,
    ...sums(
      aligned.filter((m) => checks.some((v) => v.job.call_id === m.call)),
    ),
    ...sizes(rows),
  };
});
const schedules = select("AlignmentSchedule").map((r) => r.row);
const coalesced = Object.values(
  Object.fromEntries(
    schedules
      .filter((s) => s.pending)
      .map((s) => [s.pending.id, s.pending.coalesced]),
  ),
).reduce((n, v) => n + v, 0);
const jobs = report.verified.map((v) => v.job);
const deltas = select("MemoryDeltaReceipt")
  .map((r) => r.row)
  .filter((r) => r.origin === "ALIGNMENT");
// A derived main.message may retain a next_offset from the API's
// initial lookup. It carries no independent body. Require its own
// classification and separately require each authenticated original.
const history = report.sweeps.map((s) => {
  const expected = originals
    .filter((e) => e.sequence <= s.upper_event_sequence)
    .map((e) => e.event_id);
  const rows = report.slices.filter(
    (r) => r.lane === "history" && r.sweep === s.id && r.published && r.judged,
  );
  const classified = uniq(
    rows
      .filter(
        (r) => r.next == null || ["derived", "withdrawn"].includes(r.status),
      )
      .map((r) => r.id),
  );
  const unreviewed = subset(expected, classified);
  const derived = rows.filter((r) => r.status === "derived").map((r) => r.id);
  const unreviewedOriginals = uniq(
    derived.flatMap((id) =>
      report.originals
        .find((o) => o.id === id)
        .source.original_event_ids.filter(
          (oid) => expected.includes(oid) && !classified.includes(oid),
        ),
    ),
  );
  return {
    generation: s.generation,
    total: expected.length,
    unreviewed,
    derived,
    unreviewedOriginals,
    rawDifference: s.complement,
  };
});
// Include all versions, including pending and expired authorizations.
// Do not infer approval from World, an assistant claim or a search hit.
const authorizations = select("AuthorizationRequest").map(({ seq, row }) => ({
  seq,
  id: row.id,
  state: row.state,
  op: row.operation_id,
  action: row.action.action,
  source: get(row.action.parameters_ref),
}));
const operations = select("Operation").map(({ seq, row }) => ({
  seq,
  id: row.id,
  state: row.state,
  action: row.action.action,
  hash: row.action.parameters_ref.sha256,
}));
const assertions = select("WorldAssertion").map(({ seq, row }) => ({
  seq,
  id: row.id,
  status: row.status,
  revision: row.revision,
  origin: row.source_kind,
  evidence: row.evidence_event_ids,
}));
const transitions = select("MemoryDeltaReceipt").map(({ seq, row }) => {
  // The baseline predates v2 delta payload retention.
  if (freeze.arm === "candidate") assert(row.payload_ref);
  const input = row.payload_ref && get(row.payload_ref);
  const result = get(row.result_ref);
  for (const id of row.source_event_ids)
    assert(events.some((e) => e.event_id === id));
  return {
    seq,
    id: row.id,
    origin: row.origin,
    actor: row.actor,
    change: row.change,
    target: row.target_id,
    kind: row.target_kind,
    from: row.expected_revision,
    to: row.actual_revision,
    sources: row.source_event_ids,
    input,
    result,
  };
});
const savedFaults = select("CompactionJob")
  .filter(({ row }) => row.state === "FAILED")
  .map(({ seq, row }) => ({
    seq,
    job: row.id,
    round: row.retry_round,
    remaining: row.next_attempt_at,
    errors: row.validation_errors,
  }));
const approvals = files
  .filter((n) => /^step-.*-before.json$/.test(n))
  .sort()
  .map((n) => {
    const b = load(n);
    const flags = (type) => count(latest(type, b.sequence).map((r) => r.state));
    return {
      step: b.step,
      op: b.op,
      seq: b.sequence,
      event: b.event,
      requests: flags("AuthorizationRequest"),
      operations: flags("Operation"),
      assertions: count(worldAt(b.sequence).map((r) => r.status)),
      cycles: latest("MaintenanceCycle", b.sequence).map((r) => [
        r.state,
        r.source_end_sequence,
        r.reason,
      ]),
    };
  });

// Count only actual consuming Main wires. Catalog/search hits alone do
// not substitute for the full single-body or range read in this trace.
const worldReads = [];
const cold = [];
const first = load("input-0.json");
for (const metric of report.metrics.filter((m) => m.role === "main")) {
  const q = load("calls/" + metric.call + ".request");
  const b = JSON.parse(q.body);
  for (const msg of b.messages.filter((m) => m.role === "tool")) {
    let response;
    try {
      response = JSON.parse(msg.content);
    } catch {
      continue;
    }
    if (response?.source !== "world") continue;
    for (const row of response.rows ?? [response]) {
      if (row.status !== "ready" || !row.fact_id) continue;
      worldReads.push({
        step: q.step,
        call: metric.call,
        tool: msg.tool_call_id,
        fact: row.fact_id,
        range: !!response.rows,
        owner: !!row.owner_evidence,
        hash: sha(msg.content),
      });
    }
  }
  if (freeze.scenario === "T4") {
    const tags = (value) =>
      [
        "栎木 G7V-42 缎面",
        "YL0943",
        "登记持续事项，潮汐海报复印前须先核对原稿",
      ].map((s) => value.includes(s));
    cold.push({
      step: q.step,
      call: metric.call,
      wire: tags(q.body),
      resident: metric.resident?.includes(first.accepted),
      messages: b.messages.flatMap((m, i) => {
        const body = JSON.stringify(m);
        const present = tags(body);
        return present.some(Boolean)
          ? [
              {
                i,
                role: m.role,
                tool: m.tool_call_id,
                present,
                hash: sha(body),
              },
            ]
          : [];
      }),
    });
  }
}
const recovery = files.includes("recovery-binding.json")
  ? load("recovery-binding.json")
  : undefined;
if (recovery) {
  assert.equal(recovery.original, digest(freeze));
  for (const [file, expected] of Object.entries(recovery.calls))
    assert.equal(sha(bytes("calls/" + file)), expected);
  let prefix = createHash("sha256"),
    matched = false;
  for (const line of journal.trimEnd().split("\n")) {
    prefix.update(line + "\n");
    if (prefix.copy().digest("hex") === recovery.journal) {
      matched = true;
      break;
    }
  }
  assert(matched);
  const reopened = load("claimed-recovery.json");
  const accepted = load("input-" + recovery.step + ".json");
  assert.equal(reopened.accepted, accepted.accepted);
  assert.equal(reopened.domain, accepted.domain);
  assert(reopened.epoch > accepted.epoch);
  assert.equal(reopened.session, accepted.session);
  assert.deepEqual(reopened.recovery, recovery);
  for (const m of report.metrics) {
    const file = m.call + ".request";
    if (!recovery.calls[file])
      assert.equal(load("calls/" + file).recoveryHash, digest(recovery));
  }
}

const offline = {
  worldReads,
  cold,
  recovery,
  authorizations,
  operations,
  assertions,
  transitions,
  savedFaults,
  approvals,
  history,
  status: receipt.status ?? "CAPTURE_VERIFIED",
  run: freeze.runID,
  arm: freeze.arm,
  scenario: freeze.scenario,
  live: freeze.live,
  until: receipt.at,
  duration: delta(freeze.at, receipt.at),
  audit: receipt.audit,
  receipt: digest(receipt),
  freeze: digest(freeze),
  frames: report.frames,
  cas: report.cas,
  roles: count(report.metrics.map((m) => m.role)),
  total: sums(report.metrics),
  alignment: sums(aligned),
  lanes: count(jobs.map((j) => j.lane)),
  states: count(jobs.map((j) => j.state)),
  coalesced,
  read: sizes(report.slices),
  forward: sizes(report.slices.filter((s) => s.lane === "forward-check")),
  findings,
  steps,
  intervals,
  validated,
  deltas,
  ordinary: report.cycles.map((c) => [
    c.state,
    c.source_end_sequence,
    c.first_error,
  ]),
  firstErrors: jobs
    .filter((j) => j.first_error)
    .map((j) => [j.id, j.first_error]),
  gaps: files.filter((n) => n.startsWith("gap-")).map(load),
  sweeps: report.sweeps.map((s) => [
    s.generation,
    s.state,
    s.upper_event_sequence,
    s.reviewed_count,
    s.hole_count,
    history.find((h) => h.generation === s.generation).unreviewed.length,
    s.complement.length,
  ]),
};
console.log(JSON.stringify(offline, null, 2));
