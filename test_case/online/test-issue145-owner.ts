// Post-question operator recovery only. Never rewind T5, mark step 10
// complete, replay a Main turn, or resubmit an existing ModelCall.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { streamBudgets } from "../../src/pi_secretary/src/budget.ts";
import { App } from "../../src/pi_secretary/src/app.ts";
import { ApplicationService } from "../../src/pi_secretary/src/application-service.ts";
import { sourceIdentity } from "../../src/pi_secretary/src/memory-sources.ts";
import {
  corpus,
  inputs,
  run,
  hash,
  digest,
  manifest,
  owned,
  read,
  seal,
  stamp,
  key,
} from "./issue145/common.ts";
import { create, inspect, tables, stop, dumpRestore } from "./issue145/pg.ts";
import { parseSSE, auditLedger, capture } from "./issue145/wire.ts";
import { verify } from "./issue145/verify.ts";

process.umask(0o077);
const [op, campaign, arg] = process.argv.slice(2);
assert(/^[a-z0-9-]+$/.test(campaign) && campaign);
assert(!Object.keys(process.env).some((k) => /^(SECRETARY_|PG)/.test(k)));
const worker = op === "worker";
const root = worker ? path.resolve("../../../../") : process.cwd();
const work = owned(owned(root + "/.local") + "/wp6");
const base = work + "/" + campaign,
  product = base + "/product";
const script = "test_case/online/test-issue145-owner.ts";
const prefix =
  "e29a80dfe718d18d29dc902eb99e31f5b2a19cb176309c63994f057b5b666244";
const source = owned(work + "/p13/live-candidate-T5");
const prior = read(source + "/verified.json");
const git = (...args: string[]) => run("git", args, root);
const sha = (f: string) => hash(fs.readFileSync(f));
const live = worker ? arg === "live" : op === "live";
const proof = base + "/owner-fixture",
  dir = live ? base + "/owner-live" : proof;
assert.equal(git("rev-parse", "--show-toplevel"), root);
assert.equal(
  git("symbolic-ref", "--short", "HEAD"),
  "codex/issue145-consciousness-alignment",
);
assert.equal(git("check-ignore", ".local/wp6/"), ".local/wp6/");
assert.equal(digest(prior), prefix);
const frozen = () => read(base + "/frozen.json");
const checks = () => {
  const build = read(base + "/build.json");
  assert.equal(build.prefix, prefix);
  assert.deepEqual(build.files, manifest(product));
  assert.equal(build.script, sha(root + "/" + script));
  assert.equal(build.script, sha(product + "/" + script));
  assert.equal(build.lock, sha(root + "/node_modules/.package-lock.json"));
  assert.equal(build.node, process.version);
  assert.equal(build.pg, run("pg_ctl", ["--version"]));
  assert.equal(build.zone, Intl.DateTimeFormat().resolvedOptions().timeZone);
  assert.deepEqual(build.config, corpus);
  assert.deepEqual(build.inputs, inputs());
  assert.deepEqual(manifest(source), {
    ...prior.files,
    "verified.json": prefix,
  });
  run(process.execPath, [
    product + "/test_case/online/issue145/inspect.mjs",
    source,
  ]);
  return digest(build);
};
const fixtureProof = () => {
  const receipt = read(proof + "/verified.json");
  assert.equal(receipt.status, "OWNER_FIXTURE_ONLY");
  assert(receipt.calls > prior.calls);
  assert.equal(read(proof + "/end.json").complete, true);
  assert.equal(receipt.build, digest(read(base + "/build.json")));
  run(process.execPath, [
    product + "/test_case/online/issue145/inspect.mjs",
    proof,
  ]);
  return digest(receipt);
};
async function probe(build: string) {
  const id = randomUUID(),
    prepared = fixtureProof();
  seal(base + "/probe.json", { at: stamp(), id, build, prepared });
  const headers = {
    Authorization: "Bearer " + key(),
    "Content-Type": "application/json",
  };
  for (const [label, route, body] of [
    ["catalog", "/models", undefined],
    [
      "identity",
      "/chat/completions",
      JSON.stringify({
        model: corpus.requested,
        messages: [{ role: "user", content: "Reply OK." }],
        stream: true,
        stream_options: { include_usage: true },
        thinking: { type: "disabled" },
        max_tokens: 16,
      }),
    ],
  ] as const) {
    const req = { at: stamp(), id, route, body, sha: hash(body ?? "") };
    seal(base + "/" + label + ".request", req);
    const res = await fetch(corpus.origin + route, {
      method: body ? "POST" : "GET",
      body,
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(45000),
    });
    const wire = await res.text();
    seal(base + "/" + label + ".result", {
      http: res.status,
      wire,
      sha: hash(wire),
      request: digest(req),
    });
    assert.equal(res.status, 200);
    if (!body)
      assert(JSON.parse(wire).data.some((m: any) => m.id === corpus.requested));
    else {
      const served = parseSSE(wire);
      assert.equal(served.finish, "stop");
      seal(base + "/frozen.json", {
        at: stamp(),
        probe: id,
        build,
        prepared,
        served,
        prefix,
      });
      console.log(digest(frozen()), served.model, served.usage);
    }
  }
}
async function exercise(build: string) {
  const old = read(source + "/freeze.json"),
    end = read(source + "/end.json");
  assert(old.scenario === "T5" && old.live && old.arm === "candidate");
  assert.deepEqual(old.inputs, inputs());
  assert.equal(
    read(source + "/gap-10.json").why,
    "PROVIDER_REJECTED_NO_REDISPATCH",
  );
  assert.equal(read(source + "/answer-11.json").status.state, "HANDLED");
  const ledger = auditLedger(source + "/calls", "archive");
  assert.equal(ledger.length, prior.calls);
  const denied = ledger.filter(({ r }) => r.rejected);
  assert.equal(denied.length, 1);
  const { q, r } = denied[0];
  assert(
    q.step === 10 && r.http === 402 && r.code === "insufficient_balance_error",
  );
  const attempt = {
    at: stamp(),
    id: randomUUID(),
    build,
    prefix,
    live,
    probe: live ? digest(frozen()) : null,
  };
  if (live) {
    const balance = read(
      owned(work + "/continuation") + "/check-balance.result",
    );
    assert(balance.http === 200 && balance.available && balance.replenished);
    assert.equal(frozen().build, build);
    assert.equal(frozen().prepared, fixtureProof());
    assert.deepEqual(
      parseSSE(read(base + "/identity.result").wire),
      frozen().served,
    );
    assert(!fs.existsSync(dir));
    seal(owned(work + "/continuation") + "/owner-" + prefix + ".json", attempt);
  }
  fs.mkdirSync(dir);
  for (const [k, v] of Object.entries(prior.files)) {
    if (
      !/^(?:core\/(?:journal\.jsonl$|objects\/)|calls\/|freeze\.json$|progress\.json$|(?:step-|answer-|input-|open-|owner-|goal-|gap-|arm\.json$))/.test(
        k,
      )
    )
      continue;
    const dest = dir + "/" + k;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(source + "/" + k, dest, fs.constants.COPYFILE_EXCL);
    assert.equal(sha(dest), v);
  }
  const pg = await create(dir, "pg", old.runID);
  try {
    const sql = read(source + "/restore-check.json");
    assert.equal(sql.sha256, sha(source + "/db.pgcustom"));
    assert.deepEqual(sql.original, sql.copy);
    run("pg_restore", ["-e", "-d", pg.dsn, source + "/db.pgcustom"]);
    assert.deepEqual(await tables(pg), sql.original);
    const restored = {
      ...attempt,
      original: digest(old),
      pg: await inspect(pg),
      journal: prior.files["core/journal.jsonl"],
      calls: manifest(dir + "/calls"),
      denied: [q.call.logical_key],
      step: 10,
      offline: false,
      command: process.argv.slice(1),
    };
    seal(dir + "/restoration.json", restored);
    // The source controller ran initdb in the host zone. PG jsonb text
    // includes local offsets. Only the application worker used UTC.
    const previousZone = process.env.TZ;
    Object.assign(process.env, corpus.env, corpus.armEnv, { TZ: "UTC" });
    let app: App;
    const driver = capture({
      dir,
      live,
      app: () => app,
      step: () => 12,
      during: () => {},
      afterRejectedStep: 10,
      binding: {
        runID: old.runID,
        scenario: old.scenario,
        arm: old.arm,
        live,
        freezeHash: digest(old),
        restoreHash: digest(restored),
        ownerRequest: attempt.id,
      },
    });
    const stream = driver.stream;
    driver.stream = (m, ctx, opts) => {
      assert.equal(streamBudgets.get(ctx)?.role, "alignment", "ONLY_ALIGNMENT");
      return stream(m, ctx, opts);
    };
    app = await App.open(dir + "/core", { main: driver, task: driver }, pg.dsn);
    let api: ApplicationService | undefined;
    try {
      await app.world!.migrate();
      const { store, host } = app,
        session = host.sessionID;
      assert.equal(session, end.session);
      assert.equal(host.session.state, "IDLE");
      assert.equal(store.journalDigestAt(end.sequence), end.digest);
      assert.equal(sourceIdentity(store).domain, end.domain);
      assert.equal(sourceIdentity(store).genesis, end.genesis);
      assert(store.epoch > end.epoch);
      const rows = (t: string): any[] => store.all<any>(t);
      const jobs = () => rows("AlignmentJob");
      const schedule = () => rows("AlignmentSchedule")[0];
      const snap = (name: string, extra: object = {}) =>
        seal(dir + "/" + name + ".json", {
          at: stamp(),
          session,
          pid: process.pid,
          epoch: store.epoch,
          ...sourceIdentity(store),
          sequence: store.sequence,
          event: store.eventSequence,
          digest: store.digest,
          ...Object.fromEntries(
            [
              "AlignmentSchedule",
              "AlignmentSweep",
              "AlignmentJob",
              "AlignmentFinding",
              "Consciousness",
              "MemoryDeltaReceipt",
              "MemoryExtractionJob",
              "MaintenanceCycle",
              "WorldAssertion",
              "TaskPlan",
              "Input",
              "ApiCommand",
              "Operation",
            ].map((k) => [k, rows(k)]),
          ),
          ...extra,
        });
      const job = store.get<any>("AlignmentJob", q.job.id),
        call = store.get<any>("ModelCall", q.call.id);
      assert.equal(job.call_id, call.id);
      assert.equal(schedule().owner_job_id, job.id);
      assert.equal(job.state, "FAILED");
      assert(
        !job.next_attempt_at &&
          !job.replaced_by &&
          !job.result_ref &&
          !job.publication_ref,
      );
      assert.equal(call.state, "INTERRUPTED");
      assert.equal(call.failure_kind, "PERMANENT");
      assert.equal(call.response, null);
      assert.equal(call.request.sha256, q.call.request.sha256);
      const payload = store.read<any>(store.eventById(q.event)!.payload);
      assert.equal(payload.call_id, call.id);
      assert.equal(payload.payload_ref.sha256, q.bodyHash);
      assert.deepEqual(store.read(payload.payload_ref), JSON.parse(q.body));
      const through = read(source + "/audit.json").originals.at(-1).sequence;
      assert(through > read(source + "/goal-10.json").through);
      const request = {
        request_id: attempt.id,
        action: "retry_alignment",
        alignment_job_id: job.id,
        expected_job_revision: job.revision,
        call_id: call.id,
        expected_call_revision: call.revision,
        request_sha256: call.request.sha256,
        payload_event_id: q.event,
        payload_sha256: q.bodyHash,
        http_status: r.http,
        rejection_body: r.wire,
        rejection_sha256: r.sha,
        note: "Verified provider rejection and restored balance",
      };
      api = new ApplicationService(app);
      snap("operator-before", { call, request, through });
      const invoke = () =>
        api!.command(api!.principal, "memory/maintenance/control", request);
      const receipt = invoke();
      assert.equal(receipt.acceptance, "ACCEPTED");
      const replacement = jobs().find((j) => j.replaces_id === job.id);
      assert(
        replacement &&
          replacement.state === "PENDING" &&
          replacement.id !== job.id,
      );
      assert.equal(schedule().owner_job_id, replacement.id);
      assert.equal(
        store.get<any>("AlignmentJob", job.id).replaced_by,
        replacement.id,
      );
      assert(receipt.resource_ids.some((x) => x.id === replacement.id));
      const seq = store.sequence;
      assert.deepEqual(invoke(), receipt);
      assert.equal(store.sequence, seq);
      assert.equal(rows("ModelCall").length, ledger.length);
      const accepted = store.projectionFrames[seq - 1];
      for (const resource of [
        ...receipt.resource_ids,
        { type: "ApiCommand", id: request.request_id },
      ])
        assert(
          accepted.mutations.some(
            (m) =>
              m.object_type === resource.type && m.object_id === resource.id,
          ),
        );
      snap("operator-accepted", { receipt, replacement });
      // The new goal includes the genuine follow-up. No synthetic Main input,
      // clock adjustment, or credit toward the earlier missing silent review.
      const done = () =>
        rows("AlignmentSweep").find(
          (s) => s.upper_event_sequence >= through && s.state === "COMPLETE",
        ) &&
        !rows("AlignmentFinding").some(
          (f) =>
            f.state === "PENDING_FORWARD_CHECK" && f.source_sequence <= through,
        );
      const blocked = () =>
        jobs().find(
          (j) => j.state === "FAILED" && !j.next_attempt_at && !j.replaced_by,
        );
      while (!done() && !blocked() && host.session.state === "IDLE") {
        const pulse = setInterval(() => {
          if (!host.withdrawalIdle) void app.pump();
        }, 300);
        try {
          await app.pump();
          await host.drain();
          await host.settingsIdle();
          driver.healthy();
        } finally {
          clearInterval(pulse);
        }
        if (!done()) await sleep(300);
      }
      await app.world!.memorySearch.catchUp();
      driver.healthy();
      assert.deepEqual(store.get<any>("ModelCall", call.id), call);
      snap("end", {
        call,
        through,
        complete: !!done(),
        blocked: blocked()?.id,
        sessionState: host.session.state,
      });
    } finally {
      await api?.close();
      await app.close();
    }
    if (previousZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousZone;
    await dumpRestore(dir);
  } finally {
    await stop(dir, "pg");
  }
  const all = auditLedger(dir + "/calls", "archive");
  assert.equal(
    new Set(all.map(({ q }) => q.call.logical_key)).size,
    all.length,
  );
  const extra = all.slice(ledger.length);
  assert(
    extra.length &&
      extra.every(
        (t) =>
          t.q.role === "alignment" &&
          t.q.ownerRequest === attempt.id &&
          t.q.live === live &&
          t.q.job.id !== q.job.id &&
          !t.r.rejected,
      ),
  );
  const audit = await verify(dir);
  const status = live ? "OWNER_RECOVERY_CAPTURE" : "OWNER_FIXTURE_ONLY";
  seal(dir + "/verified.json", {
    at: stamp(),
    status,
    build,
    audit,
    calls: all.length,
    files: manifest(dir),
  });
  run(process.execPath, [
    product + "/test_case/online/issue145/inspect.mjs",
    dir,
  ]);
  console.log(
    status,
    "complete",
    read(dir + "/end.json").complete,
    "new",
    extra.length,
    "sameBody",
    extra.filter((t) => t.q.bodyHash === q.bodyHash).length,
    "receipt",
    sha(dir + "/verified.json"),
  );
}
if (op === "prepare") {
  assert(/^[0-9a-f]{40}$/.test(arg));
  git(
    "merge-base",
    "--is-ancestor",
    "62d1c41e463be8cd6b64065992bec2c55b47c270",
    arg,
  );
  fs.mkdirSync(base);
  fs.mkdirSync(product);
  const pi = git("rev-parse", arg + ":src/pi_resource");
  function extract(cwd: string, dir: string, args: string[]) {
    const archive = execFileSync("git", ["archive", ...args], {
      cwd,
      maxBuffer: 1 << 27,
    });
    execFileSync("tar", ["-xf", "-", "-C", dir], { input: archive });
  }
  extract(root, product, [
    arg,
    "src",
    "package.json",
    "package-lock.json",
    "docs/api/v1",
    "tsconfig.json",
    "test_case/online/issue145",
    "test_case/online/issue144",
    "docs/fix/evidence/issue145-consciousness-alignment/wp0-cases.json",
  ]);
  extract(root + "/src/pi_resource", product + "/src/pi_resource", [pi]);
  fs.copyFileSync(
    root + "/" + script,
    product + "/" + script,
    fs.constants.COPYFILE_EXCL,
  );
  assert.equal(
    sha(product + "/package-lock.json"),
    sha(root + "/package-lock.json"),
  );
  seal(base + "/build.json", {
    at: stamp(),
    product: arg,
    source: git("rev-parse", arg + ":src"),
    tree: git("rev-parse", arg + "^{tree}"),
    pi,
    script: sha(root + "/" + script),
    runner: git("rev-parse", arg + ":test_case/online/issue145"),
    files: manifest(product),
    lock: sha(root + "/node_modules/.package-lock.json"),
    inputs: inputs(),
    config: corpus,
    prefix,
    node: process.version,
    pg: run("pg_ctl", ["--version"]),
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    command: process.argv.slice(1),
  });
  console.log(checks());
} else {
  owned(base);
  owned(product);
  const build = checks();
  if (worker) {
    assert.equal(process.cwd(), product);
    assert(arg === "live" || arg === "fixture");
    await exercise(build);
  } else if (op === "freeze") await probe(build);
  else if (op === "verify") {
    for (const d of [proof, base + "/owner-live"]) {
      run(process.execPath, [
        product + "/test_case/online/issue145/inspect.mjs",
        d,
      ]);
      console.log(
        "verified",
        read(d + "/verified.json").status,
        sha(d + "/verified.json"),
      );
    }
  } else {
    assert(op === "fixture" || live);
    execFileSync(
      process.execPath,
      ["--import", "tsx", script, "worker", campaign, op],
      {
        cwd: product,
        stdio: "inherit",
        env: {
          PATH: process.env.PATH,
          LC_ALL: "C",
          HOME: base,
          ...(live ? { WP6_KEYS: process.env.WP6_KEYS } : {}),
        },
      },
    );
  }
}
