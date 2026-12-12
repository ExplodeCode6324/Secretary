import fs from "node:fs";
import assert from "node:assert/strict";
import { Store } from "../../../src/pi_secretary/src/store.ts";
import { proofSources } from "../../../src/pi_secretary/src/maintenance-cycle.ts";
import {
  sourceIdentity,
  logSourceDocument,
} from "../../../src/pi_secretary/src/memory-sources.ts";
import { hash, digest, read, seal, owned } from "./common.ts";
import { auditLedger } from "./wire.ts";

export async function verify(dir: string) {
  const freeze = read(dir + "/freeze.json");
  const rows = auditLedger(owned(dir + "/calls"), "archive");
  const rejections: any[] = [];
  const end = read(dir + "/end.json");
  const store = await Store.open(dir + "/core");
  try {
    assert.equal(sourceIdentity(store).domain, end.domain);
    assert.equal(store.journalDigestAt(end.sequence), end.digest);
    const cas = fs.readdirSync(dir + "/core/objects");
    for (const id of cas)
      assert.equal(hash(fs.readFileSync(dir + "/core/objects/" + id)), id);
    const all = (type: string): any[] => store.all<any>(type);
    const payloads = store.events("model.payload");
    assert.equal(rows.length, payloads.length);
    assert.equal(rows.length, all("ModelCall").length);
    const metrics = rows
      .map(({ q, r }) => {
        assert.equal(q.freezeHash, digest(freeze));
        const call = store.get<any>("ModelCall", q.call.id);
        const p = store.read<any>(store.eventById(q.event)!.payload);
        assert.equal(p.call_id, call.id);
        assert.equal(p.role, q.role);

        assert.deepEqual(store.read(p.payload_ref), JSON.parse(q.body));

        const context = store.get<any>("Context", call.context_id);
        const request = store.read<any>(call.request);
        if (q.role === "alignment") {
          assert.equal(context.purpose, "ALIGNMENT");
          assert(q.job && q.job.call_id === call.id);
          assert.equal(q.job.request_ref.sha256, call.request.sha256);
          assert.deepEqual(q.selection, store.read(q.job.selection_ref));
          const packet = store.read<any>(q.job.read_ref);
          const sources = JSON.parse(
            JSON.parse(q.body).messages.at(-1).content,
          ).sources;
          const visible = packet.reads.filter((x: any) =>
            ["ready", "sliced"].includes(x.status),
          );
          assert.equal(visible.length, sources.length);
          for (const [n, s] of sources.entries()) {
            assert.equal(s.ref.id, visible[n].ref.id);
            assert.equal(s.body, visible[n].body);
            assert.equal(s.body_hash, visible[n].body_hash);
          }
        }
        if (r.rejected) {
          assert.equal(call.state, "INTERRUPTED");
          assert.equal(call.failure_kind, "PERMANENT");
          assert.equal(call.response, null);
          const job = store.get<any>("AlignmentJob", q.job.id);
          assert.equal(job.state, "FAILED");
          assert(
            !job.result_ref && !job.publication_ref && !job.next_attempt_at,
          );
          rejections.push({
            step: q.step,
            role: q.role,
            start: q.at,
            at: r.at,
            http: r.http,
            code: r.code,
            call: call.id,
            body: q.bodyHash,
            wire: r.sha,
            wireBytes: Buffer.byteLength(q.body),
            responseBytes: Buffer.byteLength(r.wire),
            usage: null,
            debit: "UNKNOWN_NO_REDISPATCH",
          });
          return null;
        }
        assert.equal(call.state, "RESPONSE_SAVED");
        const saved = store.read<any>(call.response);
        assert.deepEqual(saved.content, r.done.content);
        assert.equal(saved.stopReason, r.done.stopReason);
        return {
          step: q.step,
          role: q.role,
          start: q.at,
          ms: Date.parse(r.at) - Date.parse(q.at),
          wireBytes: Buffer.byteLength(q.body),
          responseBytes: Buffer.byteLength(r.wire),
          usage: r.parsed.usage,
          stop: saved.stopReason,
          providerID: r.parsed.id,
          call: call.id,
          hash: q.bodyHash,
          wire: r.sha,
          budget: q.budget,
          context: call.context_id,
          sources: request.messages.length,
          blocks: p.evidence.blocks.filter(
            (b: any) => b.kind === "working_memory",
          ),
          resident: p.resident_input_ids,
        };
      })
      .filter(Boolean);
    const cycles = all("MaintenanceCycle").map((c) => ({
      ...c,
      sources:
        c.state === "COMPLETE"
          ? proofSources(store, c.proof_ref, end.session, store.sequence)
          : undefined,
    }));
    const verified: any[] = [];
    const slices: any[] = [];
    for (const job of all("AlignmentJob")) {
      const get = (ref: any) => (ref ? store.read<any>(ref) : undefined);
      const s = get(job.selection_ref),
        packet = get(job.read_ref),
        decision = get(job.candidate_ref),
        pub = get(job.publication_ref);
      if (s) {
        assert.equal(
          store.journalDigestAt(s.sweep.journal_sequence),
          s.sweep.journal_digest,
        );
        assert.deepEqual(
          packet.reads.map((r: any) => r.ref),
          s.refs,
        );
        assert.deepEqual(
          s.selected.filter((u: any) => u.ref).map((u: any) => u.ref),
          s.refs,
        );
        for (const r of packet.reads) {
          if (r.body !== undefined) {
            const chars = Array.from(r.body);
            if (!r.offset && !r.truncated)
              assert.equal(hash(r.body), r.body_hash);
            assert.equal(
              r.offset + chars.length,
              r.next_offset ?? r.total_length,
            );
            if (r.ref.source === "log") {
              const log = logSourceDocument(store, r.ref.id);
              const original =
                log.event_type === "world.owner_requested"
                  ? JSON.stringify(
                      store.read(store.eventById(r.ref.id)!.payload),
                    )
                  : log.body;
              assert(original !== undefined);
              assert.equal(hash(original), r.body_hash);
              assert.equal(
                Array.from(original)
                  .slice(r.offset, r.offset + chars.length)
                  .join(""),
                r.body,
              );
            }
          }
          slices.push({
            job: job.id,
            sweep: s.sweep.id,
            call: job.call_id,
            lane: job.lane,
            finding: s.finding_id,
            source: r.ref.source,
            id: r.ref.id,
            offset: r.offset,
            next: r.next_offset,
            total: r.total_length,
            hash: r.body_hash,
            bytes: r.body === undefined ? 0 : Buffer.byteLength(r.body),
            status: r.status,
            judged: decision?.judged_ids.includes(r.ref.id),
            published: !!pub,
          });
        }
        if (job.call_id) {
          const call = store.get<any>("ModelCall", job.call_id);
          if (rejections.some((t) => t.call === call.id))
            assert(!job.result_ref);
          else assert.equal(call.response.sha256, job.result_ref.sha256);
        }
      }
      if (pub) {
        assert.equal(pub.job_id, job.id);
        assert.equal(pub.state, job.state);
        const frame = store.projectionFrames[pub.journal_sequence - 1];
        for (const id of [job.id, ...pub.receipts, ...pub.finding_ids])
          assert(frame.mutations.some((m) => m.object_id === id));
        for (const name of [
          "candidate_ref",
          "selection_ref",
          "read_ref",
          "dependencies_ref",
          "result_ref",
        ])
          assert.deepEqual(pub[name], job[name]);
      }
      verified.push({
        job,
        decision,
        pub,
        coverage: get(s?.coverage_ref),
        selected: s?.selected,
        finding: s?.finding_id,
        dependencies: get(job.dependencies_ref),
      });
    }
    const originals = store.logs
      .filter((e) =>
        [
          "input.accepted",
          "main.message",
          "execution.finished",
          "feedback.delivered",
          "notification.queued",
          "world.owner_requested",
        ].includes(e.event_type),
      )
      .map((e) => ({
        sequence: e.sequence,
        id: e.event_id,
        type: e.event_type,
        actor: e.actor,
        scope: e.scope,
        source: logSourceDocument(store, e.event_id),
      }));
    const sweeps = all("AlignmentSweep").map((s) => {
      const cursor = store.read<any>(s.cursor_ref);
      const reviewed = slices.filter(
        (r) =>
          r.sweep === s.id &&
          r.lane === "history" &&
          r.judged &&
          r.published &&
          r.next == null,
      );
      const complement = originals
        .filter(
          (o) =>
            o.sequence <= s.upper_event_sequence &&
            !reviewed.some((r) => r.id === o.id),
        )
        .map((o) => o.id);
      return {
        ...s,
        cursor,
        complement,
        holes: s.holes_ref && store.read(s.holes_ref),
      };
    });
    const findings = all("AlignmentFinding").map((f) => ({
      ...f,
      details: store.read(f.details_ref),
      forward: f.forward_ref && store.read(f.forward_ref),
    }));
    const mutations = store.projectionFrames.flatMap((f) =>
      f.mutations
        .filter((m) =>
          [
            "MemoryDeltaReceipt",
            "Consciousness",
            "WorldAssertion",
            "AlignmentFinding",
            "TaskPlan",
            "AlignmentSchedule",
            "MemoryExtractionJob",
          ].includes(m.object_type),
        )
        .map((m) => ({
          sequence: f.sequence,
          at: f.committed_at,
          row: store.read(m.snapshot),
        })),
    );
    const tools = store
      .events("main.tool.result")
      .map((e) => ({ e, payload: store.read(e.payload) }));
    const report = {
      frames: store.sequence,
      digest: store.digest,
      cas: cas.length,
      metrics,
      ...(rejections.length ? { rejections } : {}),
      cycles,
      verified,
      slices,
      originals,
      sweeps,
      findings,
      mutations,
      tools,
    };
    if (fs.existsSync(dir + "/audit.json"))
      assert.equal(digest(report), digest(read(dir + "/audit.json")));
    else seal(dir + "/audit.json", report);
    return digest(report);
  } finally {
    await store.close();
  }
}
