import assert from "node:assert/strict";
import fs from "node:fs";
import type { TestContext } from "node:test";
import type { App } from "../../../../src/pi_secretary/src/app.ts";
import {
  fixtureModel,
  type StreamFn,
} from "../../../../src/pi_secretary/src/model.ts";
import { retryNow } from "../../../../src/pi_secretary/src/model-retry.ts";
import {
  fixtureDir,
  openApp,
} from "../../issue147/helpers/regression-harness.ts";
import { schedule } from "./wp4.ts";

// An independent after hook keeps close failures visible without replacing
// a failed stage. The test releases its pauses before this hook runs.
export async function stagedApp(
  t: TestContext,
  seconds: string,
  stream: StreamFn,
  model = fixtureModel,
) {
  const dir = await fixtureDir("issue145-stages-");
  const period = "SECRETARY_ALIGNMENT_PERIOD_SECONDS";
  const previous = process.env[period];
  let app: App | undefined;
  t.after(async () => {
    try {
      await app?.close();
    } catch (error) {
      console.error("issue145 close failed", error);
      throw error;
    } finally {
      if (previous === undefined) delete process.env[period];
      else process.env[period] = previous;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
  process.env[period] = seconds;
  app = await openApp(dir, stream, model);
  return app;
}

export function assertDue(app: App) {
  const row = schedule(app);
  assert.equal(row.state, "active");
  assert(row.period_seconds && row.next_due_ms);
  const now = BigInt(retryNow(app.store));
  assert(now >= BigInt(row.next_due_ms), `now=${now} due=${row.next_due_ms}`);
}

// pump() only schedules work. A compact, when supplied, must stay in flight
// until the callback enters its pause.
export async function waitForStage(
  app: App,
  stage: string,
  entered: Promise<void>,
  compact?: Promise<void>,
) {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), 15_000);
  });
  try {
    const waits: Promise<void | false>[] = [entered, timeout];
    if (compact)
      waits.push(
        compact.then(() => assert.fail(`compact finished before ${stage}`)),
      );
    if ((await Promise.race(waits)) === false) {
      const row = schedule(app);
      assert.fail(
        `${stage} timed out after 15s (session=${app.host.session.state}, owner=${!!row.owner_job_id}, pending=${!!row.pending})`,
      );
    }
  } finally {
    clearTimeout(timer);
  }
}
