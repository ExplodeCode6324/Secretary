import assert from "node:assert/strict";
import http from "node:http";
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import { ApplicationService } from "../../../../src/pi_secretary/src/application-service.ts";
import { hash, id } from "../../../../src/pi_secretary/src/store.ts";
import { attachmentForm } from "../../../../src/pi_secretary/src/attachment-form.ts";
import { imageLeaves } from "../../../../src/pi_secretary/src/vision.ts";
import {
  contentText,
  normalizeContext,
  type Message,
} from "@earendil-works/pi-ai";
import { getModel } from "@earendil-works/pi-ai/compat";
import { scenario } from "../../issue21/helpers.ts";
import { testPostgres } from "../../helpers/postgres.ts";
import {
  roleModel,
  fixtureModel,
  fixtureStream,
  type AgentMessage,
} from "../../../../src/pi_secretary/src/model.ts";
import type {
  Context,
  Consciousness,
  MainPromptSnapshot,
  AttachmentImport,
  ObjectRef,
} from "../../../../src/pi_secretary/src/contracts.ts";
import {
  canonicalHeader,
  workingMemoryMessage,
} from "../../../../src/pi_secretary/src/context-projection.ts";
import { isVerifiedMemoryHeader } from "../../../../src/pi_secretary/src/context-memory.ts";
import {
  typedMessageText,
  summaryMessage,
} from "../../../../src/pi_secretary/src/attachment-form.ts";
import { settingsSource } from "../../../../src/pi_secretary/src/settings-memory.ts";
import {
  requestEvidence,
  type RequestEvidence,
} from "../../../../src/pi_secretary/src/request-evidence.ts";
import {
  requestBudget,
  assertFinalPayload,
  transcriptFingerprint,
} from "../../../../src/pi_secretary/src/budget.ts";
import { requestFingerprint } from "../../../../src/pi_secretary/src/request-fingerprint.ts";

type Body = {
  messages: { role: string; content: string; tool_call_id?: string }[];
  tools: unknown[];
  model: string;
  max_tokens: number;
};
type Receipt = {
  evidence: RequestEvidence;
  context_id: string;
  call_id: string;
  payload_ref: ObjectRef;
  resident_input_ids: string[];
  budget_override: { baseline_call_id?: string; count_source: string };
};

testPostgres(
  "Pi HTTP body, CAS, duplicate Inputs, two tool calls, six prefix comparisons and usage invalidation",
  async (dsn) => {
    const bodies: Body[] = [];
    let declined: Body | undefined;
    const server = http.createServer(async (req, res) => {
      let body = "";
      for await (const b of req) body += b;
      if (!declined) {
        declined = JSON.parse(body);
        res.writeHead(429, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: { message: "synthetic rate limit" } }));
        return;
      }
      bodies.push(JSON.parse(body));
      const calls = bodies.length === 1;
      const delta = calls
        ? {
            tool_calls: ["authority", "proposals"].map((view, index) => ({
              index,
              id: "read_" + index,
              type: "function",
              function: {
                name: "memory_state",
                arguments: JSON.stringify({ view }),
              },
            })),
          }
        : { content: "Recorded." };
      const chunk = {
        id: "offline",
        object: "chat.completion.chunk",
        created: 1,
        model: "offline",
        choices: [
          { index: 0, delta, finish_reason: calls ? "tool_calls" : "stop" },
        ],
        usage: {
          prompt_tokens: 12500,
          completion_tokens: 40,
          total_tokens: 12540,
          prompt_tokens_details: { cached_tokens: 100 },
          completion_tokens_details: { reasoning_tokens: 3 },
        },
      };
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.end("data: " + JSON.stringify(chunk) + "\n\ndata: [DONE]\n\n");
    });
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const model = {
      ...getModel("opencode-go", "deepseek-v4.1-flash")!,
      baseUrl:
        "http://127.0.0.1:" +
        (server.address() as { port: number }).port +
        "/v1",
    };
    const { stream } = roleModel(model, "offline-only");
    try {
      await scenario(
        dsn,
        async (app, reopen) => {
          const memory = () =>
            app.store.get<Consciousness>(
              "Consciousness",
              app.host.session.consciousness_id,
            );
          const receipts = () =>
            app.store
              .events("model.payload")
              .slice(1)
              .map((e) => app.store.read<Receipt>(e.payload));
          const source = (r: Receipt) =>
            app.store.get<Context>("Context", r.context_id);
          const raw = (r: Receipt) =>
            app.store.read<AgentMessage[]>(source(r).raw_context);
          const text = canonicalHeader(memory(), app.store);
          const first = app.host.accept(text),
            second = app.host.accept(text);
          await app.host.drain();
          assert.equal(
            app.host.session.state,
            "IDLE",
            app.host.session.recovery_error ?? "",
          );
          assert.equal(bodies.length, 2);
          const [a, b] = receipts();
          assert.deepEqual(
            bodies[0].messages.map((m) => m.role),
            ["system", "user", "user", "user", "user"],
          );
          assert.equal(bodies[0].messages[1].content, text);
          assert.match(bodies[0].messages[2].content, /^<host-turn-context>/);
          assert.deepEqual(
            bodies[0].messages.slice(3).map((m) => m.content),
            [text, text],
          );
          assert.deepEqual(a.resident_input_ids, [first.id, second.id]);
          assert.equal(
            a.evidence.blocks.filter((x) => x.kind === "working_memory").length,
            1,
          );
          const wm = a.evidence.blocks.findIndex(
            (x) => x.kind === "working_memory",
          );
          assert.deepEqual(
            a.evidence.blocks.slice(wm, wm + 4).map((x) => x.kind),
            [
              "working_memory",
              "dynamic_turn_context",
              "conversation_history",
              "conversation_history",
            ],
          );
          const refused = app.store.read<Receipt>(
            app.store.events("model.payload")[0].payload,
          );
          assert.equal(refused.evidence.previous_call_id, null);
          assert.deepEqual(declined, bodies[0]);
          assert.deepEqual(
            source(refused).memory_message_ref,
            source(a).memory_message_ref,
          );
          assert.equal(a.evidence.previous_call_id, refused.call_id);
          assert.equal(a.evidence.earliest_changed_block, null);
          assert.deepEqual(bodies[1].messages.slice(0, 5), bodies[0].messages);
          assert.deepEqual(
            bodies[1].messages.slice(5).map((m) => m.role),
            ["assistant", "tool", "tool"],
          );
          assert.deepEqual(
            bodies[1].messages.slice(6).map((m) => m.tool_call_id),
            ["read_0", "read_1"],
          );
          assert.equal(b.evidence.previous_call_id, a.call_id);
          assert.equal(b.evidence.earliest_changed_block, wm + 4);
          assert.equal(b.budget_override.baseline_call_id, a.call_id);
          assert.equal(source(b).request_budget?.baseline_call_id, a.call_id);
          assert.equal(
            b.budget_override.count_source,
            "usage_derived_estimate",
          );
          const carrier = bodies[0].messages[2].content;
          app.host.accept(carrier);
          await app.host.drain();
          assert.equal(
            app.host.session.state,
            "IDLE",
            app.host.session.recovery_error ?? "",
          );
          const c = receipts()[2];
          assert.equal(c.evidence.earliest_changed_block, wm + 1); // The first genuine Input has the exact previous header bytes.
          assert.equal(c.budget_override.count_source, "conservative_fallback");
          assert.equal(
            c.evidence.blocks.filter((x) => x.kind === "dynamic_turn_context")
              .length,
            1,
          );
          assert.equal(
            c.evidence.blocks.filter((x) => x.kind === "working_memory").length,
            1,
          );
          assert.equal(bodies[2].messages.at(-1)?.content, carrier);
          assert.equal(bodies[2].messages.at(-3)?.content, text);
          assert.deepEqual(
            bodies[2].messages.slice(1, 3).map((m) => m.content),
            [text, text],
          );
          for (const [i, r] of [a, b, c].entries()) {
            assert.deepEqual(app.store.read(r.payload_ref), bodies[i]);
            const ctx = source(r),
              snapshot = app.store.get<MainPromptSnapshot>(
                "MainPromptSnapshot",
                ctx.loop_id,
              ),
              checkpoint = app.store.get<Context>(
                "Context",
                ctx.source_context_id!,
              );
            assert.equal(snapshot.memory_layout_version, 2);
            assert.deepEqual(
              ctx.memory_message_ref,
              snapshot.memory_message_ref,
            );
            assert.deepEqual(
              checkpoint.memory_snapshot_ref,
              ctx.memory_snapshot_ref,
            );
            assert.deepEqual(
              checkpoint.memory_message_ref,
              ctx.memory_message_ref,
            );
            const header = app.store.read<AgentMessage>(
              ctx.memory_message_ref!,
            );
            assert(isVerifiedMemoryHeader(app.store, header));
            assert.equal(typedMessageText(app.store, header), null);
            assert.equal(summaryMessage(app.store, header), null);
            const history = app.store.read<AgentMessage[]>(
              checkpoint.raw_context,
            );
            assert(!history.some((m) => "secretary_memory_header" in m));
            assert(
              "secretary_turn_context" in
                history[checkpoint.protected_from_index!],
            );
            const wireMessages = raw(r);
            assert.deepEqual(
              wireMessages[checkpoint.protected_from_index!],
              header,
            );
            assert.deepEqual(
              wireMessages.filter((m) => !("secretary_memory_header" in m)),
              history,
            );
            assert.equal(
              ctx.consciousness_revision,
              header.secretary_memory_header.revision,
            );
            assert(
              !JSON.stringify(bodies[i]).includes("secretary_memory_header"),
            );
          }
          const settings = settingsSource(app.host, {
            world: [],
            instructions: null,
          });
          assert.equal(
            settings.extraction_messages.filter((m) => m.text === text).length,
            2,
          );
          const old = raw(c);
          const reference = bodies[2];
          const evidence = (body: Body, transcript = old) =>
            requestEvidence(app.store, model, body, "main", transcript, c);
          assert.equal(evidence(reference).earliest_changed_block, null);
          const ambiguous = structuredClone(reference);
          ambiguous.messages.splice(2, 1);
          assert(evidence(ambiguous).blocks.some((b) => b.kind === "unknown"));
          const early = structuredClone(reference);
          early.messages.splice(1, 1);
          assert.equal(evidence(early).earliest_changed_block, wm + 1); // first two real Inputs were byte-identical
          const original = requestBudget(model, old);
          const baseline = {
            callID: c.call_id,
            promptTokens: 12500,
            fingerprint: requestFingerprint(
              model,
              reference,
              original.policy_id,
            ),
            transcript: transcriptFingerprint(model, old, original),
          };
          const guard = requestBudget(model, old, { baseline });
          assert.equal(guard.count_source, "usage_derived_estimate");
          assert.equal(
            requestBudget(model, old, { baseline, maxTokens: 128 })
              .count_source,
            "conservative_fallback",
          );
          await app.host.compact();
          const next = workingMemoryMessage(memory(), app.store);
          assert.notEqual(next.content, text);
          const updated = old.map((m) =>
            isVerifiedMemoryHeader(app.store, m) ? next : m,
          );
          const changed = structuredClone(reference);
          changed.messages[changed.messages.length - 3].content = next.content;
          const expected = c.evidence.blocks.findIndex(
            (b) => b.kind === "working_memory",
          );
          const diff = evidence(changed, updated);
          assert.equal(diff.earliest_changed_block, expected);
          assert.deepEqual(
            diff.blocks.slice(0, expected),
            c.evidence.blocks.slice(0, expected),
          );
          assert.equal(diff.prefix_match_bytes % 4096, 0);
          const recalculated = requestBudget(model, updated, { baseline });
          assert.equal(recalculated.count_source, "conservative_fallback");
          assert.equal(
            recalculated.estimated_tokens,
            requestBudget(model, updated).estimated_tokens,
          );
          assertFinalPayload(model, changed, recalculated, undefined, baseline);
          assert.equal(recalculated.count_source, "conservative_fallback");
          assert.equal(recalculated.baseline_call_id, undefined);
          app = await reopen();
          assert.equal(
            evidence(reference, raw(c)).earliest_changed_block,
            null,
          );
          assert.equal(
            requestBudget(model, raw(c)).count_source,
            "conservative_fallback",
          );
          app.host.accept("fresh request");
          await app.host.drain();
          assert.equal(
            app.host.session.state,
            "IDLE",
            app.host.session.recovery_error ?? "",
          );
          assert.equal(bodies[3].messages.at(-3)?.content, next.content);
          assert.equal(
            receipts()[3].budget_override.baseline_call_id,
            undefined,
          );
          assert.equal(app.store.events("main.tool.result").length, 2);
          // Hold history and turn fixed, change just the committed memory and
          // compare the actual final Pi body with the independently built one.
          assert(
            updated.every(
              (m): m is Message =>
                m.role === "user" ||
                m.role === "assistant" ||
                m.role === "system" ||
                m.role === "toolResult",
            ),
          );
          const response = await (
            await stream(model, normalizeContext({ messages: updated }), {
              sessionId: app.host.sessionID,
            })
          ).result();
          assert.equal(response.stopReason, "stop", response.errorMessage);
          assert.deepEqual(bodies.at(-1), changed);
          assert.deepEqual(
            evidence(bodies.at(-1)!, updated).blocks,
            diff.blocks,
          );
        },
        (m, c, o) =>
          contentText(c.messages[0].content).includes("CONSCIOUSNESS:") ||
          contentText(c.messages[0].content).includes("COMMITMENT_EXTRACTION:")
            ? fixtureStream(m, c, o)
            : stream(m, c, o),
        model,
      );
      const vision = {
        ...fixtureModel,
        id: "offline-vision",
        provider: "openai",
        baseUrl: model.baseUrl,
        input: ["text", "image"] as ("text" | "image")[],
        contextWindow: 150000,
      };
      const previous = process.env.SECRETARY_VISION_BUDGET_PROFILES;
      process.env.SECRETARY_VISION_BUDGET_PROFILES = JSON.stringify([
        {
          version: 1,
          provider: vision.provider,
          api: vision.api,
          model: vision.id,
          baseUrl: vision.baseUrl,
          tokens_per_image: 8192,
          max_side: 4096,
          max_pixels: 4194304,
          source: "synthetic-only",
        },
      ]);
      try {
        await scenario(
          undefined,
          async (app) => {
            const service = new ApplicationService(app);
            const file = path.join(app.store.dir, "synthetic.png"),
              request = id();
            const bytes = await sharp({
              create: {
                width: 24,
                height: 24,
                channels: 3,
                background: "blue",
              },
            })
              .png()
              .toBuffer();
            fs.writeFileSync(file, bytes);
            service.command(service.principal, "attachments/import", {
              request_id: request,
              source_path: file,
              expected_sha256: hash(bytes),
              expected_bytes: String(bytes.length),
              name: "synthetic.png",
            });
            await service.attachmentImports.settle();
            const attachment = app.store.get<AttachmentImport>(
              "AttachmentImport",
              request,
            );
            assert.equal(attachment.state, "READY");
            const same = canonicalHeader(
              app.store.get<Consciousness>(
                "Consciousness",
                app.host.session.consciousness_id,
              ),
              app.store,
            );
            const input = app.host.accept(same, id(), "MASTER", [
              attachment.attachment_id,
            ]);
            app.host.accept("Next real input.");
            await app.host.drain();
            assert.equal(
              app.host.session.state,
              "IDLE",
              app.host.session.recovery_error ?? "",
            );
            const [full, stub] = app.store
              .events("model.payload")
              .map((e) => app.store.read<Receipt>(e.payload));
            assert.equal(imageLeaves(bodies[5]).length, 1);
            assert.equal(imageLeaves(bodies[6]).length, 0);
            assert.equal(
              full.evidence.blocks.filter((b) => b.kind === "working_memory")
                .length,
              1,
            );
            assert.deepEqual(full.resident_input_ids, [input.id]);
            assert.equal(bodies[5].messages[1].content, same);
            assert.equal(bodies[6].messages.at(-3)?.content, same);
            for (const r of [full, stub]) {
              const ctx = app.store.get<Context>("Context", r.context_id);
              const raw = app.store.read<AgentMessage[]>(ctx.raw_context);
              const form = raw
                .map((m) => attachmentForm(app.store, m))
                .find(Boolean);
              assert.equal(form?.input.id, input.id);
              assert.equal(form?.typedText, same);
              assert.equal(form?.mode, r === full ? "full" : "stub");
              assert.equal(
                r.budget_override.count_source,
                "conservative_fallback",
              );
            }
          },
          roleModel(vision, "offline-only").stream,
          vision,
        );
      } finally {
        if (previous === undefined)
          delete process.env.SECRETARY_VISION_BUDGET_PROFILES;
        else process.env.SECRETARY_VISION_BUDGET_PROFILES = previous;
      }
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  },
);
