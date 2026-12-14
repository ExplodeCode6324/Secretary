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
  location,
  freeze,
  consume,
  verify,
  billing,
  credential,
} from "./control.ts";
import { approveProbe, probe } from "./probe.ts";
import { admit, type Scenario } from "./plan.ts";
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
        { stdio: "inherit" },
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
// Task is a supplement to a sealed live run only. Require the same K,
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
if (command === "resume") {
  const [closed, bill] = rest;
  const resume = prepareResume(value, closed, label, bill);
  await execute(label, resume.dir, resume.token, resume);
} else if (command === "pause") {
  const dir = location(label);
  const freeze = read(dir + "/freeze.json");
  assert.equal(digest(freeze), value);
  assert(
    resumable(freeze.snapshot.scenario) && !fs.existsSync(dir + "/closed.json"),
  );
  seal(dir + "/pause-request.json", { token: value, at: stamp() });
} else if (command === "simulate") {
  admit(value, false);
  assert(!rest.length);
  const dir = location(label, true);
  await execute(label, dir, freeze(dir, value as Scenario, false));
} else if (command === "freeze") {
  admit(value, true);
  assert.equal(rest.length, value === "probe" ? 2 : value === "cold" ? 4 : 6);
  const dir = location(label, true);
  const [bill, benchmark, probeLabel, probeHash, coldLabel, closed] = rest;
  assert(/^[0-9a-f]{40}$/.test(benchmark), "NEED_BENCHMARK_HEAD");
  const before = billing(bill);
  const passed = value === "probe" ? null : approveProbe(probeLabel, probeHash);
  if (passed) {
    assert.equal(before.identity, passed.identity);
    assert.equal(benchmark, passed.benchmark);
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
    freeze(dir, value as Scenario, true, {
      source,
      benchmark,
      key: hash(credential()),
      before,
      probe: passed,
    }),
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
