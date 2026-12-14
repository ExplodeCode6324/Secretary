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
  billing,
  credential,
} from "./control.ts";
import { approveProbe, probe } from "./probe.ts";
import {
  admitIntegration,
  windows,
  matrix,
  asWindow,
  type Scenario,
} from "./plan.ts";
import { checkCapacity } from "./selection.ts";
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
// benchmark reader, account, probe and a fresh post-run billing observation.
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
  assert.equal(after.billing.identity, probeReceipt.identity);
  assert(Date.parse(after.billing.at) >= Date.parse(receipt.at));
  return { label, closed, after };
}
const [command, label, value, ...rest] = process.argv.slice(2);
preflight();
if (command === "matrix") {
  assert.equal(process.argv.length, 3);
  console.log(
    JSON.stringify(
      windows.map((window) => {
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
        } = build("cold", false, false, window);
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
  assert(rest.length === 1 || rest.length === 2);
  const [closed, bill] = rest;
  const resume = prepareResume(value, closed, label, bill);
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
  assert(
    rest.length <= 1 &&
      (!rest.length || windows.some((w) => String(w) === rest[0])),
  );
  const window = asWindow(Number(rest[0] ?? 100000));
  const dir = location(label, true);
  await execute(
    label,
    dir,
    freeze(dir, value as Scenario, false, undefined, false, window),
  );
} else if (command === "freeze") {
  admitIntegration(value, true, false);
  assert.equal(rest.length, value === "probe" ? 3 : value === "task" ? 7 : 5);
  const [bill, receipt, sha, probeLabel, probeHash, coldLabel, closed] = rest;
  const selection = selected(receipt, sha);
  const { benchmark, window, coreCapacity } = selection;
  checkCapacity(
    selection,
    report(location(coreCapacity.label), coreCapacity.closed),
  );
  const dir = location(label, true);
  const before = billing(bill);
  const passed = value === "probe" ? null : approveProbe(probeLabel, probeHash);
  if (passed) {
    assert.equal(before.identity, passed.identity);
    assert.equal(benchmark, passed.benchmark);
    assert.equal(passed.selection, sha);
    assert(
      Date.parse(before.at) >= Date.parse(passed.after.at),
      "STALE_WORKLOAD_BILLING",
    );
  }
  const source =
    value === "task" ? supplement(coldLabel, closed, passed) : null;
  if (source)
    assert(Date.parse(before.at) >= Date.parse(source.after.billing.at));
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
    ),
  );
} else if (command === "probe") {
  assert(!rest.length);
  await probe(location(label), value);
} else if (command === "record-probe") {
  assert.equal(rest.length, 1);
  console.log(digest(approveProbe(label, value, rest[0])));
} else if (command === "record-run") {
  assert.equal(rest.length, 1);
  const dir = location(label);
  const closed = read(dir + "/closed.json");
  assert.equal(digest(closed), value);
  const data = verify(dir, closed.token);
  assert(data.snapshot.live && data.snapshot.scenario !== "probe");
  report(dir, value);
  const after = billing(rest[0]);
  assert.equal(after.identity, data.approval.before.identity);
  assert(Date.parse(after.at) >= Date.parse(closed.at));
  const receipt = { closed: value, billing: after };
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
