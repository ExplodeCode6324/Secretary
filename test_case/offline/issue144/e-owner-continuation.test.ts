import test from "node:test";
import { normalizeContext } from "@earendil-works/pi-ai/utils/transcript";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  assertEOwnerBinding,
  eOwnerWireKind,
  summaryRequestOwner,
  type EOwnerBinding,
} from "../../online/issue144/e-owner.ts";
import { maintenanceOriginalWitness } from "../../online/issue144/scenarios.ts";
import {
  validatedJournalPrefix,
  copyReachableCAS,
  assertContinuationLedger,
  assertContinuationFreeze,
} from "../../online/issue144/continuation.ts";
import {
  captureTransport,
  safePredispatchError,
} from "../../online/issue144/transport.ts";
import { digest, model, applyBudget } from "../../online/issue144/workload.ts";
import { openLedger } from "../../online/issue144/facility.ts";
import {
  requestBudget,
  streamBudgets,
} from "../../../src/pi_secretary/src/budget.ts";

const binding: EOwnerBinding = {
  version: 1,
  owner: "initial",
  session: "session",
  currentDelta: "delta",
  frozenSupplement: {
    path: "objects/test",
    sha256: "test",
    bytes: 1,
    media_type: "application/json",
  },
  frozenPlanHash: "plan",
};
test("a later overlapping owner retains lawful summary without replacing the restored cold owner", () => {
  const restored = JSON.parse(JSON.stringify(binding));
  const marker = "TASK-E-CANARY-abc";
  const payload = {
    model: "deepseek-flash",
    messages: [
      {
        role: "user",
        content: JSON.stringify({
          source_chunk: "later",
          previous_items: [{ summary: `Task: ${marker}` }],
          supplemental_context: [],
        }),
      },
    ],
  };
  const records: Record<string, any> = {
    call: { id: "call", context_id: "context" },
    context: { loop_id: "later" },
    later: { id: "later", supplement_ref: binding.frozenSupplement },
  };
  const store = {
    events: () => [{ event_id: "event", payload: "evidence" }],
    read: (ref: any) =>
      ref === "evidence"
        ? {
            role: "summary",
            call_id: "call",
            context_id: "context",
            payload_ref: "payload",
          }
        : payload,
    get: (_: string, id: string) => records[id],
  };
  const request = summaryRequestOwner(store as any, payload);
  assert.equal(request.owner.id, "later");
  assert.equal(
    eOwnerWireKind(restored, request.owner.id),
    "maintenance-later-owner-lineage",
  );
  assert.equal(restored.owner, "initial");
  assert.equal(
    eOwnerWireKind(restored, "initial"),
    "maintenance-original-wire",
  );
  assert.throws(
    () => maintenanceOriginalWitness(payload, [marker]),
    /MAINTENANCE_ORIGINAL_IN_PREVIOUS_ITEMS/,
  );
  assertEOwnerBinding(restored, binding);
  for (const patch of [
    { owner: "later" },
    { currentDelta: "other" },
    { session: "other" },
    { frozenPlanHash: "changed" },
  ])
    assert.throws(
      () => assertEOwnerBinding({ ...restored, ...patch }, binding),
      /E_TARGET_OWNER_BINDING_CHANGED/,
    );
  assert.throws(
    () => summaryRequestOwner(store as any, { ...payload, model: "changed" }),
    /E_SUMMARY_REQUEST_HASH_MISMATCH/,
  );
});

test("journal prefix excludes failed tail and rejects corruption, sequence gaps and chain mismatch", () => {
  const encode = (sequence: number, previous_digest: string) => {
    const bytes = Buffer.from(
      JSON.stringify({
        sequence,
        previous_digest,
        mutations: [],
        log_records: [],
      }),
    );
    return { payload_b64: bytes.toString("base64"), sha256: digest(bytes) };
  };
  const one = encode(1, "0".repeat(64)),
    two = encode(2, one.sha256);
  const bytes = (frames: unknown[]) =>
    Buffer.from(frames.map((v) => JSON.stringify(v)).join("\n") + "\n");
  const prefix = validatedJournalPrefix(bytes([one, two]), 1);
  assert.equal(prefix.bytes.toString(), bytes([one]).toString());
  assert.equal(prefix.frames.length, 1);
  assert.throws(
    () => validatedJournalPrefix(bytes([one, { ...two, sha256: "bad" }]), 1),
    /CORRUPT_FRAME/,
  );
  assert.throws(
    () => validatedJournalPrefix(bytes([one, encode(3, one.sha256)]), 1),
    /FRAME_GAP/,
  );
  assert.throws(
    () => validatedJournalPrefix(bytes([one, encode(2, "wrong")]), 1),
    /BROKEN_CHAIN/,
  );
  assert.throws(
    () => validatedJournalPrefix(bytes([one]), 2),
    /INVALID_BOUNDARY/,
  );
});

test("saved continuation requires unchanged product and corpus plus exact completed origin ledger", () => {
  const original: any = {
    head: "9c68b8635aa44902570b7cd357b51a7dec34b601",
    corpus: { question: "frozen" },
  };
  original.sourceHash = digest(
    JSON.stringify({
      head: original.head,
      changed: digest(Buffer.alloc(0)),
      untracked: [],
    }),
  );
  assertContinuationFreeze(original, original, "protected", "protected");
  assert.throws(
    () => assertContinuationFreeze(original, original, "protected", "changed"),
    /PRODUCT_OR_PROMPTS_CHANGED/,
  );
  assert.throws(
    () =>
      assertContinuationFreeze(
        original,
        { ...original, corpus: {} },
        "protected",
        "protected",
      ),
    /FREEZE_CHANGED:corpus/,
  );
  const events: any[] = [];
  const wires: any[] = [];
  for (let id = 1; id <= 129; id++) {
    const call = {
      id,
      run: id > 86 ? "r-live-4" : "earlier",
      scenario: "E",
      role: id === 129 ? "extraction" : "summary",
      bodyHash: String(id),
    };
    events.push(
      { type: "RESERVE", call },
      { type: "RESULT", outcome: { id, state: "RESPONSE_COMPLETE" } },
    );
    if (id > 86) wires.push({ reservation: id, bodyHash: String(id) });
  }
  assert.equal(assertContinuationLedger(events, "r-live-4", wires).length, 129);
  assert.throws(
    () => assertContinuationLedger(events.slice(0, -1), "r-live-4", wires),
    /UNCERTAIN_LEDGER/,
  );
  assert.throws(
    () =>
      assertContinuationLedger(events, "r-live-4", [
        { ...wires[0], bodyHash: "changed" },
        ...wires.slice(1),
      ]),
    /WIRE_LEDGER_MISMATCH/,
  );
  assert.throws(
    () =>
      assertContinuationLedger(
        [
          ...events,
          { type: "RESERVE", call: { ...events.at(-2).call, id: 130 } },
          { type: "RESULT", outcome: { id: 130, state: "RESPONSE_COMPLETE" } },
        ],
        "r-live-4",
        wires,
      ),
    /LATER_DISPATCH_EXISTS/,
  );
});

test("real transport pre-dispatch rejection keeps safe cause and has no ledger reservation or fetch", async () => {
  const directory = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "issue144-predispatch-")),
  );
  fs.chmodSync(directory, 0o700);
  const env = { ...process.env };
  const ledger = openLedger(path.join(directory, "ledger.jsonl"));
  let fetched = 0;
  try {
    applyBudget();
    ledger.begin("r-test", "frozen", ["E"]);
    const transport = captureTransport({
      scenario: "E",
      run: "r-test",
      key: "secret-not-to-print",
      directory,
      ledger,
      record: () => {},
      check: () => {
        throw Error("MAINTENANCE_ORIGINAL_IN_PREVIOUS_ITEMS:TASK-E-CANARY-abc");
      },
    });
    const context = normalizeContext({
      messages: [
        {
          role: "user" as const,
          content: "private payload must not leak",
          timestamp: 0,
        },
      ],
    });
    streamBudgets.set(
      context,
      requestBudget(model, context.messages, {
        role: "summary",
        maxTokens: 4096,
      }),
    );
    await assert.rejects(
      async () =>
        transport.stream(model, context, {
          fetch: async () => {
            fetched++;
            throw Error("NETWORK_FORBIDDEN");
          },
        }),
      /PROVIDER_REQUEST_NOT_DISPATCHED: MAINTENANCE_ORIGINAL_IN_PREVIOUS_ITEMS:TASK-E-CANARY-abc/,
    );
    assert.equal(fetched, 0);
    assert.equal(ledger.total(), 0);
    const files = fs.readdirSync(path.join(directory, "requests"));
    assert.equal(files.length, 1);
    const raw = fs.readFileSync(
      path.join(directory, "requests", files[0]),
      "utf8",
    );
    const evidence = JSON.parse(raw);
    assert.equal(evidence.dispatched, false);
    assert.equal(evidence.reservation, null);
    assert(
      !raw.includes("secret-not-to-print") && !raw.includes("private payload"),
    );
    assert.equal(
      safePredispatchError(Error("arbitrary sk-sensitive payload")).message,
      "REDACTED_PREDISPATCH_ERROR",
    );
  } finally {
    ledger.close();
    for (const key of Object.keys(process.env))
      if (!(key in env)) delete process.env[key];
    Object.assign(process.env, env);
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("continuation copies only authenticated reachable CAS, rejecting changed bytes", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "issue144-cas-"));
  const source = path.join(root, "source"),
    target = path.join(root, "target"),
    rejected = path.join(root, "rejected");
  for (const dir of [source, target, rejected])
    fs.mkdirSync(path.join(dir, "objects"), { recursive: true });
  const bytes = Buffer.from("saved response");
  const hash = digest(bytes);
  const ref = {
    path: `objects/${hash}`,
    sha256: hash,
    bytes: bytes.length,
    media_type: "application/json",
  };
  try {
    fs.writeFileSync(path.join(source, ref.path), bytes);
    fs.writeFileSync(
      path.join(source, "objects", "post-boundary-unreachable"),
      "failed later state",
    );
    assert.deepEqual(copyReachableCAS(source, target, [{ response: ref }]), [
      hash,
    ]);
    assert.deepEqual(fs.readdirSync(path.join(target, "objects")), [hash]);
    fs.writeFileSync(path.join(source, ref.path), "corrupted");
    assert.throws(
      () => copyReachableCAS(source, rejected, [{ response: ref }]),
      /CAS_HASH_MISMATCH/,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("ledger continuation lineage prevents a second run from the same saved reservation across reopen", () => {
  const directory = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), "issue144-lineage-")),
  );
  fs.chmodSync(directory, 0o700);
  const file = path.join(directory, "ledger.jsonl");
  let ledger = openLedger(file);
  const lineage = {
    originRun: "r-origin",
    savedReservation: 1,
    prefixHash: "prefix",
    receiptHash: "receipt",
  };
  try {
    ledger.begin("r-origin", "frozen", ["E"]);
    const call = ledger.reserve({
      run: "r-origin",
      scenario: "E",
      step: "extraction",
      role: "extraction",
      bodyHash: "old",
      provider: "deepseek",
      requestedModel: "deepseek-flash",
    });
    ledger.complete({
      id: call.id,
      state: "RESPONSE_COMPLETE",
      http: 200,
      returnedModels: ["deepseek-flash"],
      returnedProvider: "deepseek",
      adapterModel: "deepseek-flash",
      stopReason: "stop",
    });
    ledger.begin("r-continue", "new-harness", ["E"], lineage);
    ledger.close();
    ledger = openLedger(file);
    assert.throws(
      () => ledger.begin("r-duplicate", "new-harness", ["E"], lineage),
      /CONTINUATION_ALREADY_STARTED/,
    );
    assert.equal(ledger.total(), 1);
  } finally {
    ledger.close();
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
