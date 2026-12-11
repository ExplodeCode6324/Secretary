// Temporary uncensored observation entry; never imported by the required guard.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { selfCheck } from "./self-check.ts";
import { repository } from "./io.ts";

test(
  "DIAGNOSTIC only: complete macOS self-check timing (not the required 120s guard)",
  { timeout: 300000 },
  async (t) => {
    const traceDirectory = path.join(repository, ".local/issue147-ci-traces");
    fs.mkdirSync(traceDirectory, { recursive: true, mode: 0o700 });
    const fd = fs.openSync(
      path.join(traceDirectory, "trace.jsonl"),
      "wx",
      0o600,
    );
    try {
      const { report } = await selfCheck(
        path.join(repository, ".local/benchmark/tests", randomUUID()),
        {
          signal: t.signal,
          budget_ms: 300000,
          trace: (event) => {
            const line = JSON.stringify(event) + "\n";
            fs.writeSync(fd, line);
            fs.writeSync(2, "SELF_CHECK_TRACE " + line);
          },
        },
      );
      assert.equal(report.first_failure, null);
      assert.equal(report.cases.filter((c) => c.status === "PASS").length, 6);
      assert(
        !report.cases.some((c) => ["FAIL", "INCOMPLETE"].includes(c.status)),
      );
      assert.equal(report.metrics.cleanup_completed, true);
      fs.writeSync(2, "DIAGNOSTIC_ALL_SIX_PASS_CLEANUP_COMPLETE\n");
    } finally {
      fs.closeSync(fd);
    }
  },
);
