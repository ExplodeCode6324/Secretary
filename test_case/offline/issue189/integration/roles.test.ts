import assert from "node:assert/strict";
import { testPostgres } from "../../helpers/postgres.ts";
import { withRoleEvidence } from "./roles.ts";

testPostgres(
  "M1: Host pressure, retrieval, Settings, Scheduler and all maintenance roles agree with the final Pi body",
  async (dsn, t) =>
    withRoleEvidence(dsn, t, ({ calls, overview, pressure }) => {
      assert.deepEqual(new Set(pressure.bands), new Set(["NORMAL", "FORCED"]));
      assert(pressure.crops > 0);
      assert(pressure.firstInputExited);
      const task = calls.items.find((c) => c.role === "task")!;
      assert.equal(task.wire_generation?.output_tokens, 6144);
      assert.equal(task.budget?.usable_input_tokens, 84760);
      assert.equal(
        overview.roles.find((r) => r.role === "main")!.configured_budget
          .usable_input_tokens,
        86808,
      );
    }),
);
