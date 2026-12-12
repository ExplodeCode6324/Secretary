import type { ChildProcess } from "node:child_process";
import { performance } from "node:perf_hooks";
import { modelIDs } from "./live-model.ts";

// Only completed work advances readiness. A repeated heartbeat cannot keep a
// stuck worker alive, and the finite ordered list bounds the number of renewals.
export const startupPhases = [
  "permit-validated",
  "core-opened",
  ...["RC", "DEP"].flatMap((profile) =>
    modelIDs.map((model) => `forecast-${profile}-${model}`),
  ),
  "forecast-written",
];

export function watchStartup(
  child: ChildProcess,
  identity: { id: string; nonce: string },
  noProgressMs = 30000,
) {
  const started = performance.now();
  let lastProgress = started;
  const progress: { phase: string; elapsed_ms: number }[] = [];
  const receive = (message: any) => {
    if (
      progress.length >= startupPhases.length ||
      message?.startup?.id !== identity.id ||
      message.startup.nonce !== identity.nonce ||
      message.startup.phase !== startupPhases[progress.length]
    )
      return;
    lastProgress = performance.now();
    progress.push({
      phase: message.startup.phase,
      elapsed_ms: Math.round(lastProgress - started),
    });
  };
  child.on("message", receive);
  return {
    receipt: () => ({
      no_progress_ms: noProgressMs,
      elapsed_ms: Math.round(performance.now() - started),
      last_completed: progress.at(-1)?.phase ?? null,
      progress: [...progress],
      exit_code: child.exitCode,
      signal_code: child.signalCode,
    }),
    async wait(ready: () => boolean) {
      while (!ready()) {
        if (child.exitCode !== null || child.signalCode !== null)
          throw Error("WORKER_START_FAILED");
        if (performance.now() - lastProgress >= noProgressMs)
          throw Error(
            `WORKER_START_NO_PROGRESS: ${progress.at(-1)?.phase ?? "forked"}`,
          );
        await new Promise((resolve) => setTimeout(resolve, 30));
      }
    },
    close: () => child.off("message", receive),
  };
}
