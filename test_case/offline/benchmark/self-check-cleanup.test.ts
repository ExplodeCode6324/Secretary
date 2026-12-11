import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Domains } from "../../online/benchmark/domain.ts";
import { selfCheck } from "../../online/benchmark/self-check.ts";
import { repository, processStatus } from "../../online/benchmark/io.ts";
import { pgRunning } from "../../online/benchmark/postgres.ts";

for (const mode of ["start-failure", "abort-after-create"] as const) {
  test(
    `self-check registers second PG before ${mode} and completes owned cleanup`,
    { timeout: 120000 },
    async (t) => {
      const root = path.join(
        repository,
        ".local/benchmark/tests",
        randomUUID(),
      );
      const controller = new AbortController();
      const original = Domains.prototype.start;
      let starts = 0;
      t.mock.method(
        Domains.prototype,
        "start",
        async function (this: Domains, id: string) {
          starts++;
          if (starts === 2 && mode === "start-failure")
            throw Error("INJECTED_SECOND_START_FAILURE");
          return original.call(this, id);
        },
      );
      const events: string[] = [];
      const result = await selfCheck(root, {
        signal: controller.signal,
        trace: (event) => {
          events.push(event.phase + ":" + event.status);
          if (
            mode === "abort-after-create" &&
            event.phase === "b.create" &&
            event.status === "leave"
          )
            controller.abort();
        },
      });
      assert(result.report.first_failure);
      assert.equal(result.report.metrics.cleanup_completed, true);
      assert.equal(starts, mode === "start-failure" ? 2 : 1);
      assert(!events.includes("a.checkpoint:enter"));
      const domains = new Domains(root);
      const ids = fs
        .readdirSync(path.join(root, "runs"))
        .filter((n) => n.endsWith(".json"));
      assert.equal(ids.length, 2);
      for (const file of ids) {
        const run = domains.load(file.slice(0, -5));
        assert(!pgRunning(run.database));
        assert(!run.process || processStatus(run.process) === "STOPPED");
      }
      if (mode === "abort-after-create") {
        assert(
          result.report.cases.some(
            (c) => c.id === "deadline" && c.status === "INCOMPLETE",
          ),
        );
        const partial = fs
          .readdirSync(root)
          .find((n) => n.startsWith("partial-"));
        assert(partial);
        const snapshot = JSON.parse(
          fs.readFileSync(path.join(root, partial), "utf8"),
        );
        assert.equal(snapshot.status, "ABORTED");
        assert.equal(snapshot.trace.last_completed, "b.create");
        assert.equal(snapshot.trace.after_timeout, true);
      }
    },
  );
}
