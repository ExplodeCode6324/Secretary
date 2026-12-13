// Stopped-bundle audit. No Store.open, client, credentials or model invocation.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { digest, hash, manifest, owned, read } from "../issue145/common.ts";
import { toolCalls } from "../issue127/wire.ts";
import { audit, verifyThinking, parse } from "./wire.ts";
import { endpoint } from "./plan.ts";
import { routes } from "./diagnostics.ts";
import type { Step } from "./plan.ts";

type Row = Record<string, any>;
type Call = { q: Row; r: Row; body: Row; payload: Row };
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

function journal(dir: string) {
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
  return { get, bytes, events, history, chain, latest, changes };
}
type Journal = ReturnType<typeof journal>;
function cold(
  j: Journal,
  calls: Call[],
  exits: Row[],
  step: number,
  targets: { atom: string; original: string }[],
  answer: string,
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
        m.toolName === "memory_read" &&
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
function projections(j: Journal, main: Call[]) {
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
      const originals = manifest.sources.flatMap((s: Row) => {
        const m = j.get(s.message_ref);
        if (!m.secretary_input) return [];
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
          exits.some((e) => e.id === x.id)
        )
          continue;
        const prior = main.findLast(
          (c) =>
            c.q.sequence <= cs.frame &&
            c.payload.resident_input_ids?.includes(x.id),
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
          fragmentCount: samples.filter((s: string) =>
            next.q.body.includes(JSON.stringify(s).slice(1, -1)),
          ).length,
        });
      }
  }
  return {
    cycles,
    exits,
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
  assert.equal(load("reserved").token, closed.token);
  const names = Object.keys(all);
  const incomplete = names.filter(
    (n) =>
      n.endsWith(".request") && !names.includes(n.slice(0, -8) + ".result"),
  );
  const basic = {
    head: snapshot.head,
    token: closed.token,
    scenario: snapshot.scenario,
    live: snapshot.live,
    quick: snapshot.quick ?? false,
    expected,
    incomplete,
  };
  if (closed.exit !== 0 || incomplete.length || !names.includes("end.json"))
    return {
      ...basic,
      status: "INCOMPLETE",
      failure: names.includes("first-failure.json")
        ? load("first-failure")
        : null,
    };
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
      assert.equal(a.sha, b.sha);
      assert.equal(digest(a.result), a.sha);
      assert.equal(
        j.chain[Number(a.before.journal_sequence)],
        a.before.journal_digest,
      );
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
      verifyThinking(q.role, body, off);
      if (off && q.role === "alignment")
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
    assert.equal(diagnosis.budget.effective_context_window, 100000);
    assert.equal(payload.inputTokens, q.budget.estimated_tokens);
    assert.equal(payload.outputTokens, body.max_tokens);
    return { q, r, payload, body };
  });
  assert.equal(
    j.events.filter((e) => e.event_type === "model.payload").length,
    ledger.length,
  );
  const metrics = ledger.map(({ q, r, payload, body }) => {
    const u = r.parsed.usage;
    const [prompt, cached, completion, reasoning] = numbers([
      u?.prompt_tokens,
      u?.prompt_tokens_details?.cached_tokens ?? u?.prompt_cache_hit_tokens,
      u?.completion_tokens,
      u?.completion_tokens_details?.reasoning_tokens ??
        u?.opencode?.tokens?.reasoning,
    ]);
    return {
      id: q.call.id,
      phase: q.epoch,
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
      ids: r.parsed.ids,
      billing: u?.opencode?.billing_source ?? "UNKNOWN",
      listCost: u?.opencode?.list_cost ?? null,
      paid: u?.cost ?? null,
      allowance: u?.opencode?.allowance ?? null,
      billedTokens: u?.opencode?.tokens ?? null,
      goSession: q.session ?? null,
      header: memory(body),
      prefix: payload.evidence.prefix_match_bytes,
      body: q.bodyHash,
      wire: r.sha,
      finish: r.parsed.finish,
    };
  });
  const main = ledger.filter((x) => x.q.role === "main");
  const projection = projections(j, main);
  const steps: Step[] = snapshot.script;
  const questions = steps.flatMap(([op], i) =>
    op === "ask" ? [{ step: i, answer: load("reply-" + i).answer }] : [],
  );
  const last = questions.at(-1);
  const targets = steps.flatMap(([op, v]) => {
    if (op !== "main" && op !== "inventory") return [];
    const atoms =
      snapshot.scenario === "cold"
        ? expected.slice(0, 4)
        : snapshot.scenario === "T4"
          ? ["栎木 G7V-42 缎面", "YL0943"]
          : [];
    return atoms
      .filter((atom: string) => String(v).includes(atom))
      .map((atom: string) => ({ atom, original: String(v) }));
  });
  const coldEvidence = last
    ? cold(j, ledger, projection.exits, last.step, targets, last.answer)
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
    metrics,
    questions,
    input,
    checkpoints,
    projection,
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
  const requests = calls.map(({ q, r, payload, body }) => {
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
      ...(previous && digest(memory(previous.body)) === digest(memory(body))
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
      mainHeader: memory(body),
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
