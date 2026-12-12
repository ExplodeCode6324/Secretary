// Explicit harness-only continuation from immutable saved success. Never opens
// or truncates the source Store; only a new private fork can acquire a writer.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { contentText } from "@earendil-works/pi-ai";
import { maintenanceOriginalWitness } from "./scenarios.ts";
import { oldRules, taskBodies } from "./workload.ts";
import { Store } from "../../../src/pi_secretary/src/store.ts";
import type {
  CompactionJob,
  MemoryExtractionJob,
  ModelCall,
} from "../../../src/pi_secretary/src/contracts.ts";
import { digest } from "./workload.ts";
import {
  eOwnerBinding,
  assertEOwnerBinding,
  type EOwnerBinding,
} from "./e-owner.ts";
import { writePrivateJSON } from "./facility.ts";

const approvedOriginHead = "9c68b8635aa44902570b7cd357b51a7dec34b601";
export function assertContinuationFreeze(
  original: any,
  current: any,
  protectedBefore: string,
  protectedAfter: string,
) {
  assert.equal(
    original.head,
    approvedOriginHead,
    "CONTINUATION_ORIGIN_NOT_APPROVED",
  );
  assert.equal(
    original.sourceHash,
    digest(
      JSON.stringify({
        head: original.head,
        changed: digest(Buffer.alloc(0)),
        untracked: [],
      }),
    ),
    "ORIGIN_NOT_COMMITTED_FREEZE",
  );
  assert.equal(
    protectedAfter,
    protectedBefore,
    "CONTINUATION_PRODUCT_OR_PROMPTS_CHANGED",
  );
  for (const key of [
    "corpus",
    "requestedModel",
    "provider",
    "acceptedWireModels",
    "budgets",
    "catalog",
  ])
    assert.deepEqual(
      current[key],
      original[key],
      `CONTINUATION_FREEZE_CHANGED:${key}`,
    );
}

export function validatedJournalPrefix(bytes: Buffer, boundary: number) {
  const text = bytes.toString();
  assert(text.endsWith("\n"), "CONTINUATION_INCOMPLETE_JOURNAL");
  const lines = text.trimEnd().split("\n");
  assert(
    Number.isSafeInteger(boundary) && boundary > 0 && boundary <= lines.length,
    "CONTINUATION_INVALID_BOUNDARY",
  );
  let previous = "0".repeat(64);
  const frames: any[] = [];
  // Validate the entire original, including the failed tail retained in place.
  for (const [index, line] of lines.entries()) {
    const envelope = JSON.parse(line);
    const body = Buffer.from(envelope.payload_b64, "base64");
    assert.equal(digest(body), envelope.sha256, "CONTINUATION_CORRUPT_FRAME");
    const frame = JSON.parse(body.toString());
    assert.equal(frame.sequence, index + 1, "CONTINUATION_FRAME_GAP");
    assert.equal(frame.previous_digest, previous, "CONTINUATION_BROKEN_CHAIN");
    previous = envelope.sha256;
    if (frame.sequence <= boundary) frames.push(frame);
  }
  return {
    frames,
    bytes: Buffer.from(lines.slice(0, boundary).join("\n") + "\n"),
  };
}

export function assertContinuationLedger(
  events: any[],
  originRun: string,
  wires: any[],
) {
  const reserved = events
    .filter((e) => e.type === "RESERVE")
    .map((e) => e.call);
  const results = events
    .filter((e) => e.type === "RESULT")
    .map((e) => e.outcome);
  assert.equal(
    new Set(results.map((e) => e.id)).size,
    results.length,
    "CONTINUATION_DUPLICATE_RESULT",
  );
  assert.equal(
    reserved.length,
    results.length,
    "CONTINUATION_UNCERTAIN_LEDGER",
  );
  assert(
    reserved.every(
      (r, i) => r.id === i + 1 && results.some((v) => v.id === r.id),
    ),
    "CONTINUATION_LEDGER_GAP",
  );
  const last = reserved.at(-1);
  assert.equal(last?.id, 129, "CONTINUATION_LATER_DISPATCH_EXISTS");
  assert.equal(last.run, originRun);
  assert.equal(last.scenario, "E");
  assert.equal(last.role, "extraction");
  const source = reserved.filter((r) => r.run === originRun);
  assert.equal(source.length, 43, "CONTINUATION_ORIGIN_CALL_COUNT_CHANGED");
  assert.equal(wires.length, source.length);
  for (const r of source) {
    const wire = wires.find((w) => w.reservation === r.id);
    assert(
      wire && wire.bodyHash === r.bodyHash,
      "CONTINUATION_WIRE_LEDGER_MISMATCH",
    );
    assert.equal(
      results.find((v) => v.id === r.id)?.state,
      "RESPONSE_COMPLETE",
      "CONTINUATION_ORIGIN_RESPONSE_INCOMPLETE",
    );
  }
  return reserved.map((r) => r.bodyHash);
}

export function copyReachableCAS(
  source: string,
  target: string,
  frames: unknown[],
) {
  const copied = new Set<string>();
  const visit = (value: any) => {
    if (!value || typeof value !== "object") return;
    if (typeof value.sha256 === "string" && typeof value.path === "string") {
      assert.match(value.sha256, /^[a-f0-9]{64}$/);
      assert.equal(
        value.path,
        `objects/${value.sha256}`,
        "CONTINUATION_BAD_CAS_PATH",
      );
      if (copied.has(value.sha256)) return;
      const file = path.join(source, value.path);
      assert(fs.lstatSync(file).isFile(), "CONTINUATION_CAS_NOT_REGULAR");
      const bytes = fs.readFileSync(file);
      assert.equal(
        digest(bytes),
        value.sha256,
        "CONTINUATION_CAS_HASH_MISMATCH",
      );
      assert.equal(
        bytes.length,
        value.bytes,
        "CONTINUATION_CAS_LENGTH_MISMATCH",
      );
      fs.writeFileSync(path.join(target, value.path), bytes, {
        flag: "wx",
        mode: 0o600,
      });
      copied.add(value.sha256);
      if (
        value.media_type === "application/json" ||
        value.media_type.endsWith("+json")
      ) {
        // Store.put(string) preserves raw bytes even with its default JSON media.
        let nested: unknown;
        try {
          nested = JSON.parse(bytes.toString());
        } catch {
          return;
        }
        visit(nested);
      }
      return;
    }
    for (const child of Object.values(value)) visit(child);
  };
  visit(frames);
  return [...copied].sort();
}

export async function stageEContinuation(
  repo: string,
  campaign: string,
  originRun: string,
  directory: string,
  current: any,
) {
  assert.equal(originRun, "r-live-4", "CONTINUATION_RUN_NOT_APPROVED");
  const origin = path.join(campaign, `live-${originRun}`);
  assert.equal(
    fs.realpathSync(origin),
    origin,
    "CONTINUATION_SOURCE_ALIAS_REJECTED",
  );
  const source = path.join(origin, "E");
  const read = (name: string) =>
    JSON.parse(fs.readFileSync(path.join(source, name), "utf8"));
  const original = JSON.parse(
    fs.readFileSync(path.join(origin, "description.json"), "utf8"),
  );
  const protectedTree = (head: string) =>
    execFileSync(
      "git",
      [
        "ls-tree",
        "-r",
        head,
        "--",
        "src",
        "package.json",
        "package-lock.json",
        "test_case/online/issue144/workload.ts",
      ],
      { cwd: repo },
    ).toString();
  assertContinuationFreeze(
    original,
    current,
    protectedTree(original.head),
    protectedTree(current.head),
  );
  const ledgerBytes = fs.readFileSync(path.join(campaign, "ledger.jsonl"));
  const events = ledgerBytes
    .toString()
    .trimEnd()
    .split("\n")
    .map((line) => JSON.parse(line));
  const originRuns = events.filter(
    (event) => event.type === "RUN" && event.run === originRun,
  );
  assert.equal(originRuns.length, 1, "CONTINUATION_ORIGIN_LEDGER_RUN_MISSING");
  assert.equal(
    originRuns[0].sourceHash,
    original.sourceHash,
    "CONTINUATION_ORIGIN_LEDGER_FREEZE_CHANGED",
  );
  assert.deepEqual(originRuns[0].scenarios, ["E"]);
  const wires: any[] = read("wire-initial.json");
  const forbiddenBodyHashes = assertContinuationLedger(
    events,
    originRun,
    wires,
  );
  const requests = fs
    .readdirSync(path.join(source, "requests"))
    .filter(
      (name) => name.endsWith(".json") && !name.endsWith("-response.json"),
    )
    .map((name) => ({ name, value: read(`requests/${name}`) }));
  assert.equal(
    requests.length,
    wires.length,
    "CONTINUATION_REQUEST_COUNT_CHANGED",
  );
  for (const wire of wires) {
    const request = requests.filter(
      (r) => r.value.reservation === wire.reservation,
    );
    assert.equal(
      request.length,
      1,
      "CONTINUATION_REQUEST_RESERVATION_MISMATCH",
    );
    const { name, value } = request[0];
    assert.equal(
      digest(value.body),
      wire.bodyHash,
      "CONTINUATION_REQUEST_BODY_CHANGED",
    );
    assert.deepEqual(
      JSON.parse(value.body),
      wire.final,
      "CONTINUATION_WIRE_PAYLOAD_CHANGED",
    );
    const response = read(
      `requests/${name.replace(/\.json$/, "-response.json")}`,
    );
    assert.equal(response.reservation, wire.reservation);
    assert.equal(
      digest(response.body),
      response.sha256,
      "CONTINUATION_RESPONSE_BODY_CHANGED",
    );
    assert.equal(
      response.body,
      wire.wireResponse,
      "CONTINUATION_WIRE_RESPONSE_CHANGED",
    );
  }
  const held = read("restart.json");
  assert.equal(
    held.state.journalSequence,
    579,
    "CONTINUATION_BOUNDARY_NOT_APPROVED",
  );
  const initial = read("result-initial.json");
  assert.equal(initial.status, "DURABLE_SUCCESS_BEFORE_MERGE");
  const failed = read("result-resume.json");
  assert.equal(failed.status, "FAILED");
  assert.equal(failed.calls, 0, "CONTINUATION_FAILED_PHASE_DISPATCHED");
  const isolation = read("e-index-isolation.json");
  const refs = read("sources.json");
  const originalJournal = fs.readFileSync(
    path.join(source, "core/journal.jsonl"),
  );
  const prefix = validatedJournalPrefix(
    originalJournal,
    held.state.journalSequence,
  );
  const core = path.join(directory, "core");
  fs.mkdirSync(core, { mode: 0o700 });
  fs.mkdirSync(path.join(core, "objects"), { mode: 0o700 });
  const cas = copyReachableCAS(path.join(source, "core"), core, prefix.frames);
  fs.writeFileSync(path.join(core, "journal.jsonl"), prefix.bytes, {
    flag: "wx",
    mode: 0o600,
  });
  const store = await Store.open(core);
  let binding: EOwnerBinding;
  let forbiddenCallIDs: string[];
  try {
    assert.equal(store.sequence, held.state.journalSequence);
    const job = store.get<MemoryExtractionJob>(
      "MemoryExtractionJob",
      held.jobID,
    );
    assert.equal(job.state, "SUCCEEDED");
    assert.equal(job.merged, false);
    assert.equal(job.call_id, held.callID);
    const call = store.get<ModelCall>("ModelCall", held.callID);
    assert.equal(call.response?.sha256, held.responseHash);
    assert(call.response);
    // Read and authenticate saved successful response before any App is opened.
    const response = store.read<any>(call.response);
    assert.equal(
      contentText(response.content),
      wires.find((w) => w.reservation === 129)?.responseText,
      "CONTINUATION_SAVED_EXTRACTION_WIRE_MISMATCH",
    );
    const payloads = store
      .events("model.payload")
      .map((event) => store.read<any>(event.payload));
    const extractionPayload = payloads.find((e) => e.call_id === held.callID);
    assert(extractionPayload, "CONTINUATION_EXTRACTION_PAYLOAD_MISSING");
    assert.deepEqual(
      store.read(extractionPayload.payload_ref),
      wires.find((w) => w.reservation === 129)?.final,
      "CONTINUATION_EXTRACTION_PAYLOAD_CHANGED",
    );
    const owner = store.get<CompactionJob>("CompactionJob", isolation.owner);
    binding = eOwnerBinding(store, owner, held.session, refs.currentDelta);
    assert.equal(isolation.currentDelta, refs.currentDelta);
    assert.deepEqual(isolation.frozenSupplement, binding.frozenSupplement);
    assert.equal(isolation.frozenPlanHash, binding.frozenPlanHash);
    const expected = held.state.jobs.find(
      (entry: any) => entry.job.id === binding.owner,
    );
    assert(expected, "CONTINUATION_RESTART_OWNER_MISSING");
    assertEOwnerBinding(
      eOwnerBinding(store, expected.job, held.session, refs.currentDelta),
      binding,
    );
    assert.deepEqual(
      store.all<CompactionJob>("CompactionJob").map((job) => ({
        id: job.id,
        plan: job.progress_ref ?? null,
        supplement: job.supplement_ref ?? null,
      })),
      held.plans,
    );
    const markers = [oldRules.E, taskBodies.E].flatMap(
      (text) => text.match(/(?:MASTER|TASK)-E-CANARY-[a-z0-9]+/g) ?? [],
    );
    const owned = payloads.filter(
      (e) =>
        e.role === "summary" &&
        store.get<any>("Context", e.context_id).loop_id === binding.owner,
    );
    assert.equal(
      owned.length,
      5,
      "CONTINUATION_ORIGINAL_OWNER_WIRE_COUNT_CHANGED",
    );
    const witnesses = owned.map((e) => {
      const payload = store.read<any>(e.payload_ref);
      const witness = maintenanceOriginalWitness(payload, markers);
      assert(
        wires.some(
          (w) =>
            w.role === "summary" &&
            digest(JSON.stringify(w.final)) === witness.payloadHash,
        ),
        "CONTINUATION_OWNER_WIRE_MISSING",
      );
      return witness;
    });
    for (const marker of markers)
      assert(
        witnesses.some((w) => w.supplementalMarkers.includes(marker)),
        "CONTINUATION_COLD_ORIGINAL_NOT_CONSUMED",
      );
    const frozenSupplement = store.read<any>(owner.supplement_ref!);
    assert.equal(frozenSupplement.state, "COMPLETE");
    for (const sourceID of [
      refs.old.event,
      refs.task.event.event_id,
      refs.currentFact,
    ])
      assert(
        frozenSupplement.entries.some(
          (e: any) =>
            e.ref.id === sourceID &&
            e.status === "ready" &&
            e.complete &&
            e.slices.length,
        ),
        "CONTINUATION_ORIGINAL_SOURCE_NOT_READ",
      );
    const sessions = store.all<any>("Session");
    assert(
      sessions.some((session) => session.id === held.session),
      "CONTINUATION_SESSION_MISSING",
    );
    forbiddenCallIDs = store.all<ModelCall>("ModelCall").map((call) => call.id);
  } finally {
    await store.close();
  }
  assert.equal(
    digest(fs.readFileSync(path.join(core, "journal.jsonl"))),
    digest(prefix.bytes),
    "CONTINUATION_STAGING_MUTATED_JOURNAL",
  );
  // Only new harness metadata gains a binding. Preserve old bytes separately.
  for (const file of [
    "sources.json",
    "wire-initial.json",
    "result-initial.json",
  ])
    fs.copyFileSync(
      path.join(source, file),
      path.join(directory, file),
      fs.constants.COPYFILE_EXCL,
    );
  writePrivateJSON(path.join(directory, "restart.json"), {
    ...held,
    ownerBinding: binding,
  });
  writePrivateJSON(path.join(directory, "e-index-isolation.json"), {
    ...isolation,
    binding,
  });
  writePrivateJSON(path.join(directory, "e-owner-binding.json"), binding);
  const receipt = {
    kind: "explicit-harness-only-saved-extraction-continuation",
    originRun,
    originSourceHash: original.sourceHash,
    sourceHash: current.sourceHash,
    originHead: original.head,
    head: current.head,
    boundary: held.state.journalSequence,
    session: held.session,
    ownerBinding: binding,
    savedCall: held.callID,
    savedResponseHash: held.responseHash,
    savedReservation: 129,
    oldJournalHash: digest(originalJournal),
    prefixHash: digest(prefix.bytes),
    ledgerHash: digest(ledgerBytes),
    reachableCASCount: cas.length,
    reachableCASHash: digest(JSON.stringify(cas)),
    originalEvidence: Object.fromEntries(
      [
        "restart.json",
        "e-index-isolation.json",
        "result-initial.json",
        "result-resume.json",
        "sources.json",
        "wire-initial.json",
      ].map((name) => [name, digest(fs.readFileSync(path.join(source, name)))]),
    ),
    forbiddenBodyHashes,
    forbiddenCallIDs,
  };
  writePrivateJSON(path.join(directory, "continuation.json"), receipt);
  assert.equal(
    digest(fs.readFileSync(path.join(source, "core/journal.jsonl"))),
    receipt.oldJournalHash,
    "CONTINUATION_ORIGIN_CHANGED",
  );
  return receipt;
}
