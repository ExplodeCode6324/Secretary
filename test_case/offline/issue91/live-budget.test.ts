import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { normalizeContext } from "@earendil-works/pi-ai";
import { getModel } from "@earendil-works/pi-ai/compat";
import { configureLiveOutputBudget } from "../../online/issue91-budget.ts";
import {
  roleModel,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { durableStream } from "../../../src/pi_secretary/src/transport.ts";
import { Store } from "../../../src/pi_secretary/src/store.ts";
import type { Context } from "../../../src/pi_secretary/src/contracts.ts";

for (const lower of [false, true]) {
  test(`live harness durable and adapter budgets agree for normal/summary/retry, lower=${lower}`, async () => {
    const keys = [
      "SECRETARY_MAIN_OUTPUT_TOKENS",
      "SECRETARY_TASK_OUTPUT_TOKENS",
      "SECRETARY_MAIN_REQUEST_OUTPUT_TOKENS",
      "SECRETARY_TASK_REQUEST_OUTPUT_TOKENS",
    ];
    const saved = keys.map((key) => process.env[key]);
    const bodies: Record<string, unknown>[] = [];
    const server = http.createServer(async (req, res) => {
      let text = "";
      for await (const chunk of req) text += chunk;
      bodies.push(JSON.parse(text));
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.end(
        `data: ${JSON.stringify({ id: "synthetic", object: "chat.completion.chunk", created: 1, model: "synthetic", choices: [{ index: 0, delta: { content: "synthetic" }, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`,
      );
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "issue91-budget-"));
    const store = await Store.open(dir);
    try {
      for (const key of keys) delete process.env[key];
      if (lower) {
        process.env[keys[0]] = "1024";
        process.env[keys[1]] = "2048";
      }
      configureLiveOutputBudget(8192);
      const model = {
        ...getModel("opencode-go", "deepseek-v4.1-flash")!,
        baseUrl: `http://127.0.0.1:${(server.address() as { port: number }).port}/v1`,
      };
      for (const role of ["main", "task"] as const) {
        const raw = roleModel(model, "synthetic-local-key", role);
        const bounded: StreamFn = (m, c, o) =>
          raw.stream(m, c, {
            ...o,
            maxTokens: Math.min(o?.maxTokens ?? 8192, 8192),
          });
        for (const [purpose, tier, requested] of [
          [role === "main" ? "MAIN" : "TASK", "initial", 8192],
          ["COMPACTION", "initial", 16384],
          ["COMPACTION", "retry", 32768],
        ] as const) {
          const stream = durableStream(
            store,
            bounded,
            { session_id: null, task_id: null, execution_id: null },
            randomUUID(),
            purpose,
            { tier },
          );
          const response = await (
            await stream(
              model,
              normalizeContext({
                messages: [
                  {
                    role: "user",
                    content: "Synthetic budget verification",
                    timestamp: 1,
                  },
                ],
              }),
            )
          ).result();
          assert.notEqual(response.stopReason, "error", response.errorMessage);
          const expected = lower ? (purpose === "TASK" ? 2048 : 1024) : 8192;
          assert.equal(bodies.at(-1)?.max_tokens, expected);
          const budget = store.all<Context>("Context").at(-1)?.request_budget;
          assert.equal(budget?.requested_output_tokens, requested);
          assert.equal(budget?.effective_output_tokens, expected);
          assert.equal(budget?.generation_policy?.tier, tier);
        }
      }
      assert.equal(bodies.length, 6);
    } finally {
      keys.forEach((key, i) => {
        if (saved[i] === undefined) delete process.env[key];
        else process.env[key] = saved[i];
      });
      await store.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
      await fs.rm(dir, { recursive: true, force: true });
    }
  });
}
