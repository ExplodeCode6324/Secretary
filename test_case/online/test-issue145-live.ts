import fs from "node:fs";
import path from "node:path";
import { spawnSync, execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import {
  corpus,
  omission,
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
import { create, inspect, stop, dumpRestore } from "./issue145/pg.ts";
import { parseSSE, auditLedger } from "./issue145/wire.ts";
import { waitingControl, reconcileControl } from "./issue145/prefix.ts";
import { verify } from "./issue145/verify.ts";

process.umask(0o077);
process.env.LC_ALL = "C";
const [cmd, campaign, scenario, arm = "candidate"] = process.argv.slice(2);
assert(campaign && /^[a-z0-9-]+$/.test(campaign));
assert(
  !Object.keys(process.env).some(
    (k) => k.startsWith("SECRETARY_") || k.startsWith("PG"),
  ),
);
const root = process.cwd(),
  git = (...args: string[]) => run("git", args);
assert.equal(root, git("rev-parse", "--show-toplevel"));
assert.equal(
  git("symbolic-ref", "--short", "HEAD"),
  "codex/issue145-consciousness-alignment",
);
assert.equal(git("check-ignore", ".local/wp6/"), ".local/wp6/");
const local = owned(root + "/.local");
if (!fs.existsSync(local + "/wp6")) fs.mkdirSync(local + "/wp6");
const base = owned(local + "/wp6") + "/" + campaign;
const head = git("rev-parse", "HEAD");
const script = "test_case/online/test-issue145-live.ts";
const harness = [
  script,
  "test_case/online/issue145",
  "test_case/online/issue144",
  "docs/fix/evidence/issue145-consciousness-alignment/wp0-cases.json",
];
assert.equal(
  git("status", "--porcelain", "--", ...harness, "src", "package-lock.json"),
  "",
  "DIRTY_BUILD",
);
const clean = { PATH: process.env.PATH, LC_ALL: "C", TZ: "UTC", HOME: base };
const arms = ["baseline", "candidate"];
const retained = process.env.WP6_RETAIN;
if (retained)
  assert(
    cmd === "prepare" && /^[a-z0-9-]+$/.test(retained) && retained !== campaign,
  );
const builds = [
  corpus.baseline,
  retained
    ? read(owned(local + "/wp6/" + retained) + "/build.json").products.candidate
        .commit
    : head,
];
if (cmd === "prepare") {
  fs.mkdirSync(base);
  const products: any = {};
  for (const [i, a] of arms.entries()) {
    const build = base + "/" + a;
    fs.mkdirSync(build);
    const commit = builds[i];
    const pi = git("rev-parse", commit + ":src/pi_resource");
    function extract(cwd: string, dir: string, args: string[]) {
      const tar = execFileSync("git", ["archive", ...args], {
        cwd,
        maxBuffer: 1 << 27,
      });
      execFileSync("tar", ["-xf", "-", "-C", dir], { input: tar });
    }
    extract(root, build, [
      commit,
      "src",
      "docs/api/v1",
      "package.json",
      "package-lock.json",
      "tsconfig.json",
    ]);
    extract(root + "/src/pi_resource", build + "/src/pi_resource", [pi]);
    extract(root, build, [head, ...harness]);
    assert.equal(
      hash(fs.readFileSync(build + "/package-lock.json")),
      hash(fs.readFileSync("package-lock.json")),
    );
    products[a] = {
      commit,
      tree: git("rev-parse", commit + "^{tree}"),
      source: git("rev-parse", commit + ":src"),
      pi,
      files: manifest(build),
    };
  }
  // A new candidate can compare to the actual unchanged, previously
  // verified baseline without charging for the old control again.
  const source = process.env.WP6_CONTROL;
  if (source) {
    assert(/^[a-z0-9-]+$/.test(source) && source !== campaign);
    const prior = read(owned(local + "/wp6/" + source) + "/build.json");
    for (const key of ["source", "tree", "commit", "pi"])
      assert.equal(prior.products.baseline[key], products.baseline[key]);
    assert.deepEqual(prior.inputs, inputs());
    assert.deepEqual(prior.config, corpus);
    assert.equal(
      prior.lock,
      hash(fs.readFileSync("node_modules/.package-lock.json")),
    );
    assert.equal(prior.node, process.version);
  }
  seal(base + "/build.json", {
    source,
    retained,
    allowWaitingControl: !!source && process.env.WP6_WAITING_CONTROL === "1",
    at: stamp(),
    head,
    products,
    runner: git("rev-parse", head + ":test_case/online/issue145"),
    inputs: inputs(),
    node: process.version,
    pg: run("pg_ctl", ["--version"]),
    lock: hash(fs.readFileSync("node_modules/.package-lock.json")),
    command: process.argv.slice(1),
    config: corpus,
    profiles: {
      main: "low",
      task: "low",
      summary: "low",
      extraction: "low",
      alignment: "disabled",
    },
    reviewPolicy: "alignment-v1",
    budgets: { alignment: { initial: 4096, knownInvalidRetry: 8192 } },
  });
  console.log(digest(read(base + "/build.json")));
} else {
  owned(base);
  const build = read(base + "/build.json");
  const check = (a: string) => {
    assert.equal(build.head, head);
    assert.equal(
      build.lock,
      hash(fs.readFileSync("node_modules/.package-lock.json")),
    );
    assert.deepEqual(build.inputs, inputs());
    assert.deepEqual(build.products[a].files, manifest(base + "/" + a));
  };
  if (cmd === "freeze") {
    for (const a of arms) check(a);
    const prepared = Object.fromEntries(
      [
        "baseline-T1",
        "candidate-T1",
        "candidate-T3",
        "candidate-T2S",
        "candidate-T4",
        "candidate-T3U",
        "candidate-T5",
        ...(omission
          ? ["baseline-TO", "candidate-TO", "baseline-T3UE", "candidate-T3UE"]
          : []),
      ].map((id) => {
        const report = read(base + "/fixture-" + id + "/verified.json");
        assert(report.calls > 0 && report.build === digest(build));
        return [id, digest(report)];
      }),
    );
    const probe = randomUUID();
    seal(base + "/probe.json", {
      probe,
      prepared,
      at: stamp(),
      build: digest(build),
    });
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
      const req = { at: stamp(), probe, route, body, sha: hash(body ?? "") };
      seal(base + "/" + label + ".request", req);
      const response = await fetch(corpus.origin + route, {
        method: body ? "POST" : "GET",
        body,
        headers,
        redirect: "error",
        signal: AbortSignal.timeout(45000),
      });
      const wire = await response.text();
      seal(base + "/" + label + ".result", {
        http: response.status,
        wire,
        sha: hash(wire),
        request: digest(req),
      });
      assert.equal(response.status, 200);
      if (!body)
        assert(
          JSON.parse(wire).data.some((m: any) => m.id === corpus.requested),
        );
      else {
        const served = parseSSE(wire);
        assert.equal(served.finish, "stop");
        seal(base + "/frozen.json", {
          at: stamp(),
          probe,
          build: digest(build),
          prepared,
          served,
        });
        console.log(
          digest(read(base + "/frozen.json")),
          served.model,
          served.usage,
        );
      }
    }
  } else {
    const live = cmd !== "fixture" && !cmd.startsWith("fixture-");
    const op = cmd.replace(/^fixture-/, "");
    assert(arms.includes(arm) && corpus.cases.some((c) => c.id === scenario));
    const donor = process.argv[6];
    const continuing = op === "continue";
    if (continuing) assert(donor && live);
    if (donor)
      assert(
        live &&
          (continuing || (op === "resume" && arm === "candidate")) &&
          /^[a-z0-9-]+$/.test(donor) &&
          donor !== campaign,
      );
    const sourceBase = donor ? owned(local + "/wp6/" + donor) : base;
    const dir =
      (continuing ? base : sourceBase) +
      "/" +
      (live ? "live" : "fixture") +
      "-" +
      arm +
      "-" +
      scenario;
    if (op === "restore-check") {
      assert(live);
      const info = read(owned(dir) + "/freeze.json");
      assert(
        info.scenario === scenario &&
          info.arm === arm &&
          info.build === digest(build),
      );
      const { restorePrefix } = await import("./issue145/checkpoint.ts");
      const record = await restorePrefix(
        dir,
        local + "/wp6/rehearsal-" + randomUUID(),
        { build: digest(build), probe: null, control: null },
        true,
      );
      console.log("offline restoration verified", digest(record));
    } else if (op === "checkpoint") {
      const meta = read(owned(dir) + "/freeze.json");
      assert.equal(meta.live, live);
      assert.equal(meta.arm, arm);
      assert.equal(meta.scenario, scenario);
      assert.equal(meta.build, digest(build));
      const { checkpoint } = await import("./issue145/checkpoint.ts");
      await checkpoint(dir);
    } else if (op === "stop") await stop(owned(dir), "pg");
    else if (op === "verify") {
      const receipt = read(dir + "/verified.json");
      assert.equal(receipt.audit, await verify(owned(dir)));
      for (const [name, sha] of Object.entries(receipt.files))
        assert.equal(hash(fs.readFileSync(path.join(dir, name))), sha);
      const meta = read(dir + "/freeze.json");
      if (meta.waitingControl) {
        assert.equal(digest(meta.waitingControl), meta.prior);
        const origin = owned(
          (build.source ? local + "/wp6/" + build.source : base) +
            "/live-baseline-" +
            scenario,
        );
        reconcileControl(origin, meta.waitingControl);
        assert.equal(
          read(origin + "/verified.json").audit,
          await verify(origin),
        );
      }
      console.log("verified", scenario, arm, receipt.calls);
    } else {
      assert(["fixture", "run", "resume", "continue"].includes(op));
      check(arm);
      const freeze = live ? read(base + "/frozen.json") : null;
      if (live) assert.equal(freeze.build, digest(build));
      if (live && build.source) assert.equal(arm, "candidate");
      if (live && build.retained) assert(continuing);
      const control = build.source
        ? owned(local + "/wp6/" + build.source)
        : base;
      let prior = null;
      let waiting;
      if (live && arm === "candidate") {
        const origin = owned(control + "/live-baseline-" + scenario);
        const meta = read(origin + "/freeze.json");
        if (
          build.allowWaitingControl &&
          !fs.existsSync(origin + "/verified.json")
        ) {
          waiting = waitingControl(origin);
          prior = waiting;
        } else prior = read(origin + "/verified.json");
        assert(
          meta.live && meta.scenario === scenario && meta.arm === "baseline",
        );
        const preceding = fs.existsSync(origin + "/restoration.json")
          ? read(origin + "/restoration.json")
          : undefined;
        if (preceding) {
          assert(continuing && !preceding.offline);
          assert.equal(preceding.build, digest(read(control + "/build.json")));
          assert.equal(preceding.original, digest(meta));
          assert.equal(preceding.probe, digest(read(control + "/frozen.json")));
        } else assert.equal(prior.build, digest(read(control + "/build.json")));
        assert.equal(meta.build, prior.build);
        if (!preceding)
          assert.equal(meta.probe, digest(read(control + "/frozen.json")));
        assert.deepEqual(meta.inputs, build.inputs);
        assert.equal(
          read(control + "/build.json").products.baseline.commit,
          corpus.baseline,
        );
        if (!waiting) {
          for (const [file, sha] of Object.entries(prior.files))
            assert.equal(hash(fs.readFileSync(path.join(origin, file))), sha);
          assert.equal(prior.audit, await verify(origin));
        }
      }
      let archiveMode = false;
      if (continuing) {
        const origin = owned(sourceBase + "/live-" + arm + "-" + scenario);
        const old = read(origin + "/freeze.json");
        const original = read(sourceBase + "/build.json");
        assert.equal(old.build, digest(original));
        assert.equal(old.probe, digest(read(sourceBase + "/frozen.json")));
        assert(
          old.live && old.arm === arm && old.scenario === scenario && !waiting,
        );
        for (const k of ["node", "pg", "lock", "config", "inputs"])
          assert.deepEqual(original[k], build[k]);
        for (const k of ["pi", "commit", "source", "tree"])
          assert.equal(original.products[arm][k], build.products[arm][k]);
        if (arm === "candidate") {
          assert.equal(build.retained, donor);
          if (old.waitingControl)
            reconcileControl(
              control + "/live-baseline-" + scenario,
              old.waitingControl,
            );
          else assert.equal(old.prior, digest(prior));
        }
        const { restorePrefix } = await import("./issue145/checkpoint.ts");
        // One historical prefix can have only one active successor.
        // A failed attempt must be reconciled rather than cloned again.
        seal(local + "/wp6/continued-" + digest(old) + ".json", {
          at: stamp(),
          campaign,
          arm,
          scenario,
          original: digest(old),
          build: digest(build),
        });
        const record = await restorePrefix(
          origin,
          dir,
          {
            build: digest(build),
            probe: digest(freeze),
            control: digest(prior),
          },
          false,
        );
        archiveMode = record.denied.length > 0;
      } else if (op === "resume") {
        owned(dir);
        const old = read(dir + "/freeze.json");
        const original = read(sourceBase + "/build.json");
        assert.equal(old.build, digest(original));
        assert.equal(
          old.probe,
          digest(live ? read(sourceBase + "/frozen.json") : null),
        );
        if (donor) {
          assert.equal(old.prior, digest(prior));
          const step = read(dir + "/progress.json").next;
          assert(
            fs.existsSync(dir + "/input-" + step + ".json") &&
              !fs.existsSync(dir + "/answer-" + step + ".json"),
          );
          assert(
            !auditLedger(dir + "/calls").some(
              ({ q }) => q.step === step && q.role === "main",
            ),
          );

          assert(
            !fs.existsSync(dir + "/lock") &&
              !fs.existsSync(dir + "/verified.json"),
          );
          const preflight = read(base + "/fixture-candidate-T3/verified.json");
          assert.equal(preflight.build, digest(build));
          assert(preflight.files["claimed-recovery.json"]);
          for (const field of [
            "node",
            "pg",
            "lock",
            "config",
            "profiles",
            "budgets",
            "inputs",
            "reviewPolicy",
          ])
            assert.deepEqual(original[field], build[field]);
          for (const field of ["source", "pi"])
            assert.equal(
              original.products[arm][field],
              build.products[arm][field],
            );
          for (const [file, sha] of Object.entries(
            original.products[arm].files,
          ))
            if (
              !file.startsWith("test_case/online/issue145/") &&
              file !== script
            )
              assert.equal(build.products[arm].files[file], sha);
          const ledger = auditLedger(dir + "/calls");
          for (const { q } of ledger) assert.equal(q.freezeHash, digest(old));
          seal(dir + "/recovery-binding.json", {
            at: stamp(),
            original: digest(old),
            build: digest(build),
            probe: digest(freeze),
            preflight: digest(preflight),
            command: process.argv.slice(1),
            journal: hash(fs.readFileSync(dir + "/core/journal.jsonl")),
            calls: manifest(dir + "/calls"),
            step: read(dir + "/progress.json").next,
          });
        }
        assert.equal(old.arm, arm);
        assert.equal(old.scenario, scenario);
        assert.equal(old.live, live);
        auditLedger(dir + "/calls");
      } else {
        fs.mkdirSync(dir);
        fs.mkdirSync(dir + "/calls");
        const runID = randomUUID();
        const pg = await create(dir, "pg", runID);
        seal(dir + "/freeze.json", {
          runID,
          scenario,
          arm,
          live,
          at: stamp(),
          owner: process.getuid!(),
          inputs: inputs(),
          probe: digest(freeze),
          prior: digest(prior),
          waitingControl: waiting,
          build: digest(build),
          pg: await inspect(pg),
          command: process.argv.slice(1),
        });
      }
      const lock = dir + "/lock";
      seal(lock, { pid: process.pid, at: stamp() });
      let finished = false;
      try {
        for (;;) {
          check(arm);
          auditLedger(dir + "/calls", archiveMode ? "archive" : "strict");
          const child = spawnSync(
            process.execPath,
            ["--import", "tsx", "test_case/online/issue145/worker.ts", dir],
            {
              cwd: base + "/" + arm,
              stdio: "inherit",
              env: {
                ...clean,
                ...(omission ? { WP6_OMISSION: "1" } : {}),
                ...(live ? { WP6_KEYS: process.env.WP6_KEYS } : {}),
              },
            },
          );
          if (child.status === 10) continue;
          if (
            child.signal === "SIGKILL" &&
            fs.existsSync(dir + "/cut.json") &&
            !fs.existsSync(dir + "/killed.json")
          ) {
            assert.equal(child.pid, read(dir + "/cut.json").pid);
            seal(dir + "/killed.json", {
              pid: child.pid,
              cut: digest(read(dir + "/cut.json")),
              signal: child.signal,
            });
            continue;
          }
          if (
            child.signal === "SIGKILL" &&
            fs.existsSync(dir + "/post-cut.json") &&
            !fs.existsSync(dir + "/post-killed.json")
          ) {
            const post = read(dir + "/post-cut.json");
            assert.equal(post.pid, child.pid);
            seal(dir + "/post-killed.json", {
              pid: child.pid,
              cut: digest(post),
              signal: child.signal,
            });
            continue;
          }
          assert.equal(child.status, 0, "WORKER_FAILURE");
          break;
        }
        finished = true;
      } finally {
        fs.unlinkSync(lock);
        if (finished) {
          try {
            await dumpRestore(dir);
          } finally {
            await stop(dir, "pg");
          }
        } else if (!live) await stop(dir, "pg");
      }
      const audit = await verify(dir);
      const files = manifest(dir);
      for (const [name, sha] of Object.entries(files))
        assert.equal(hash(fs.readFileSync(dir + "/" + name)), sha);
      const calls = auditLedger(
        dir + "/calls",
        archiveMode ? "archive" : "strict",
      ).length;
      seal(dir + "/verified.json", {
        at: stamp(),
        build: read(dir + "/freeze.json").build,
        audit,
        calls,
        files,
      });
      console.log(
        waiting ? "capture-only pending control" : "verified",
        scenario,
        arm,
        calls,
      );
    }
  }
}
