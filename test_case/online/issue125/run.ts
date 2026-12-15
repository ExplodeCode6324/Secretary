import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { create, dumpRestore, stop } from "../issue145/pg.ts";
import {
  read,
  seal,
  digest,
  stamp,
  manifest,
  hash,
} from "../issue145/common.ts";
import { failOnce } from "../issue127/control.ts";
import {
  preflight,
  selected,
  build,
  location,
  freeze,
  consume,
  verify,
  account,
  options,
  credential,
} from "./control.ts";
import { approveProbe, probe } from "./probe.ts";
import {
  admitIntegration,
  firstWindow,
  matrix,
  asWindow,
  type Scenario,
} from "./plan.ts";
import { checkCapacity, candidates } from "./selection.ts";
import { report } from "./report.ts";
import { audit } from "./wire.ts";
import { prepareResume, resumable } from "./recovery.ts";
async function execute(
  label: string,
  dir: string,
  token: string,
  resume?: ReturnType<typeof prepareResume>,
) {
  const data = resume?.data ?? consume(dir, token);
  let pg = false;
  try {
    const cluster = await create(dir, "pg", label);
    pg = true;
    await resume?.restore(cluster);
    let phase = resume?.phase ?? 0;
    for (; ; phase++) {
      assert(
        phase <=
          (resume?.phase ?? 0) +
            data.snapshot.script.filter(([op]: string[]) => op === "restart")
              .length,
      );
      const admission = { controller: process.pid, label, token, phase };
      seal(dir + "/controller-" + phase + ".json", admission);
      const child = spawnSync(
        process.execPath,
        [
          "--import",
          "tsx",
          "test_case/online/issue125/worker.ts",
          label,
          token,
          String(phase),
        ],
        {
          stdio: ["pipe", "inherit", "inherit"],
          input: JSON.stringify(admission),
        },
      );
      const code = child.status;
      const simulatedCrash =
        !data.snapshot.live &&
        data.snapshot.scenario === "cut" &&
        phase === 0 &&
        child.signal === "SIGKILL";
      const cut =
        code === 10 || simulatedCrash
          ? read(dir + "/cut-" + phase + ".json")
          : null;
      seal(dir + "/exit-" + phase + ".json", {
        at: stamp(),
        pid: child.pid,
        code,
        signal: child.signal,
        cut: cut ? digest(cut) : null,
      });
      if (code === 0) break;
      if (code === 20) {
        process.exitCode = 20;
        break;
      }
      if (!simulatedCrash) assert.equal(code, 10, "WORKER_STOPPED");
      assert.equal(cut.pid, child.pid);
      audit(dir + "/calls", token);
      if (data.snapshot.scenario === "world") {
        const timer = read(dir + "/timer.json");
        await new Promise((r) =>
          setTimeout(
            r,
            Math.max(0, Date.parse(timer.timer.at) - Date.now() + 50),
          ),
        );
      }
    }
    audit(dir + "/calls", token);
  } catch (e) {
    failOnce(dir, "execute", e);
    process.exitCode = 1;
  } finally {
    if (pg) {
      try {
        if (fs.existsSync(dir + "/core/journal.jsonl")) await dumpRestore(dir);
      } catch (e) {
        failOnce(dir, "dump", e);
        process.exitCode = 1;
      } finally {
        await stop(dir, "pg");
      }
    }
    const receipt = {
      token,
      at: stamp(),
      exit: process.exitCode ?? 0,
      files: manifest(dir),
    };
    seal(dir + "/closed.json", receipt);
    console.log(label, token, receipt.exit, digest(receipt));
  }
}
// Task is a supplement to a sealed live run only. Require the same S,
// benchmark reader, account, probe and a sealed post-run identity check.
function supplement(label: string, closed: string, probeReceipt: any) {
  const dir = location(label);
  const receipt = read(dir + "/closed.json");
  const cold = verify(dir, receipt.token);
  assert(cold.snapshot.live && cold.snapshot.scenario === "cold");
  assert.deepEqual(cold.approval.probe, probeReceipt);
  const result = report(dir, closed);
  assert(
    "roleTotals" in result && result.roleTotals.task.calls === 0,
    "TASK_NOT_NEEDED",
  );
  const after = read(dir + ".post.json");
  assert.equal(after.closed, closed);
  assert.deepEqual(after.account, cold.approval.before);
  return { label, closed, after };
}
const [command, label, value, ...rest] = process.argv.slice(2);
preflight();
if (command === "matrix") {
  assert([3, 5].includes(process.argv.length));
  const params = options(label, value);
  console.log(
    JSON.stringify(
      candidates(params.expansion).map((window) => {
        const {
          head,
          pi,
          source,
          tests,
          core,
          drivers,
          files,
          policies,
          configuration,
        } = build("cold", false, false, window, {
          ...params,
          expansion: window === firstWindow ? null : params.expansion,
        });
        return {
          head,
          pi,
          source,
          tests,
          core,
          drivers,
          files,
          policies,
          configuration,
          ...matrix(window),
        };
      }),
    ),
  );
} else if (command === "resume") {
  assert(rest.length === 1);
  const resume = prepareResume(value, rest[0], label);
  await execute(label, resume.dir, resume.token, resume);
} else if (command === "pause") {
  const dir = location(label);
  assert(!rest.length);
  const freeze = verify(dir, value);
  assert(
    resumable(freeze.snapshot.scenario) && !fs.existsSync(dir + "/closed.json"),
  );
  seal(dir + "/pause-request.json", { token: value, at: stamp() });
} else if (command === "simulate") {
  admitIntegration(value, false, false);
  assert([0, 1, 3].includes(rest.length));
  const window = asWindow(Number(rest[0] ?? firstWindow));
  assert(!rest.length || String(window) === rest[0], "WINDOW_FORMAT");
  const params = options(rest[1], rest[2]);
  assert.equal(
    candidates(params.expansion).at(-1),
    window,
    "W_CANDIDATE_ORDER",
  );
  const dir = location(label, true);
  await execute(
    label,
    dir,
    freeze(dir, value as Scenario, false, undefined, false, window, params),
  );
} else if (command === "freeze") {
  admitIntegration(value, true, false);
  assert.equal(rest.length, value === "probe" ? 3 : value === "task" ? 7 : 5);
  const [identity, receipt, sha, probeLabel, probeHash, coldLabel, closed] =
    rest;
  const selection = selected(receipt, sha);
  const { benchmark, window, coreCapacity } = selection;
  checkCapacity(
    selection,
    report(location(coreCapacity.label), coreCapacity.closed),
  );
  const dir = location(label, true);
  const before = account(identity);
  assert.equal(before.identity, selection.identity, "W_IDENTITY");
  const passed = value === "probe" ? null : approveProbe(probeLabel, probeHash);
  if (passed) {
    assert.equal(before.identity, passed.identity);
    assert.equal(benchmark, passed.benchmark);
    assert.equal(passed.selection, sha);
    assert.deepEqual(before, passed.after);
  }
  const source =
    value === "task" ? supplement(coldLabel, closed, passed) : null;

  console.log(
    freeze(
      dir,
      value as Scenario,
      true,
      {
        source,
        benchmark,
        selection,
        selectionHash: sha,
        key: hash(credential()),
        before,
        probe: passed,
      },
      false,
      window,
      selection,
    ),
  );
} else if (command === "probe") {
  assert(!rest.length);
  await probe(location(label), value);
} else if (command === "record-probe") {
  assert.equal(rest.length, 0);
  console.log(digest(approveProbe(label, value, true)));
} else if (command === "record-run") {
  assert.equal(rest.length, 0);
  const dir = location(label);
  const closed = read(dir + "/closed.json");
  assert.equal(digest(closed), value);
  const data = verify(dir, closed.token);
  assert(data.snapshot.live && data.snapshot.scenario !== "probe");
  report(dir, value);
  const receipt = { closed: value, account: data.approval.before };
  seal(dir + ".post.json", receipt);
  console.log(digest(receipt));
} else if (command === "live") {
  assert(!rest.length);
  const dir = location(label);
  const data = verify(dir, value),
    p = data.approval.probe;
  assert(data.snapshot.live && data.snapshot.scenario !== "probe" && p);
  assert.deepEqual(approveProbe(p.label, p.token), p);
  if (data.snapshot.scenario === "task") {
    const source = data.approval.source;
    assert.deepEqual(supplement(source.label, source.closed, p), source);
    seal(dir + "/../.task-" + source.closed, {
      label,
      token: value,
      at: stamp(),
    });
  }
  await execute(label, dir, value);
} else throw Error("UNKNOWN_COMMAND");
