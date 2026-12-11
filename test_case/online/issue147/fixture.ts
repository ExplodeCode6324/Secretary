// Offline-only SSE replies. No semantic quality claims use this fixture.
import assert from "node:assert/strict";
import { contentText } from "@earendil-works/pi-ai";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type {
  Consciousness,
  Input,
  WorkItem,
} from "../../../src/pi_secretary/src/contracts.ts";
import { memoryItems } from "../../../src/pi_secretary/src/memory-state.ts";
import type { Payload } from "./transport.ts";
import {
  createQuotes,
  keepCommitment,
  keepConstraint,
  requestedModel,
  retainedLayout,
  sourceValue,
  terminalQuotes,
  type ScenarioID,
} from "./workload.ts";

const item = (summary: string, constraints: string[] = []) => ({
  tier: constraints.length ? "ACTIVE" : "MINIMAL",
  summary,
  goals: [],
  constraints,
  decisions: [],
  open_questions: [],
  unfulfilled_commitments: [],
  task_refs: [],
  pending_owner: constraints.length ? "MAIN" : null,
});

function reply(
  text: string | undefined,
  calls: { name: string; args: object }[] = [],
) {
  const delta = calls.length
    ? {
        role: "assistant",
        tool_calls: calls.map(({ name, args }, index) => ({
          index,
          id: `fixture_call_${index}_${name}`,
          type: "function",
          function: { name, arguments: JSON.stringify(args) },
        })),
      }
    : { role: "assistant", content: text };
  const chunk = {
    id: "issue147-offline",
    object: "chat.completion.chunk",
    created: 1,
    model: requestedModel,
    choices: [
      { index: 0, delta, finish_reason: calls.length ? "tool_calls" : "stop" },
    ],
  };
  return new Response(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`, {
    headers: { "Content-Type": "text/event-stream" },
  });
}

export function fixtureResponse(
  app: App,
  scenario: ScenarioID,
  role: string,
  step: string,
  payload: Payload,
): Response {
  const last = payload.messages.at(-1)!;
  const text = contentText(last.content);
  if (role === "summary") {
    const input = JSON.parse(text) as {
      source_chunk: string;
      previous_items: WorkItem[];
    };
    const items = input.previous_items.map((old) => ({
      ...item(old.summary, old.constraints),
      tier: old.tier,
      ...(old.item_id ? { item_id: old.item_id } : {}),
      pending_owner: old.pending_owner,
      task_refs: old.task_refs,
    }));
    if (
      input.source_chunk.includes(keepConstraint) &&
      !items.some((value) => value.constraints.includes(keepConstraint))
    )
      items.push(
        item("CEDAR 发布筹备", [keepConstraint]) as (typeof items)[number],
      );
    for (const { topic, value } of retainedLayout) {
      if (
        scenario === "S1" &&
        input.source_chunk.includes(value) &&
        !items.some((entry) => entry.summary.includes(topic))
      ) {
        items.push(
          item(`${topic} ongoing layout`, [
            `Approved cover code is ${value}`,
          ]) as (typeof items)[number],
        );
      }
    }
    if (!items.length)
      items.push(
        item(
          scenario === "S4"
            ? `Synthetic FERN continuity ${sourceValue}`
            : "Synthetic archive receipt",
        ) as (typeof items)[number],
      );
    return reply(JSON.stringify({ items }));
  }
  if (role === "extraction") {
    const input = JSON.parse(text) as { source: unknown; existing: unknown };
    const quotes =
      JSON.stringify(input.source).includes(keepCommitment) &&
      !JSON.stringify(input.existing).includes(keepCommitment)
        ? [keepCommitment]
        : [];
    return reply(JSON.stringify({ quotes }));
  }
  assert.equal(role, "main");
  if (scenario === "S2" && (step === "turn-1" || step === "turn-3")) {
    if (last.role === "tool") return reply("OK");
    const input = app.store
      .all<Input>("Input")
      .findLast((value) => value.state === "CLAIMED")!;
    const ids = [...app.store.inputAcceptedEventIDs(input.id)];
    const targets = ["TWIN-ORCHID", "TWIN-TULIP"];
    const items = memoryItems(
      app.store,
      app.store.get<Consciousness>(
        "Consciousness",
        app.host.session.consciousness_id,
      ),
    );
    return reply(
      undefined,
      targets.map((marker, index) => {
        const target = items.find((value) => value.summary.includes(marker));
        const creating = step === "turn-1";
        const scope = ["整理目录", "准备清单"][index];
        return {
          name: "memory_update",
          args: {
            target_kind: "item",
            ...(creating
              ? { text: `${marker} ${scope}` }
              : { target_id: target!.item_id }),
            target_revision: creating ? 0 : (target!.revision ?? 1),
            change: creating ? "create" : index === 0 ? "complete" : "cancel",
            source_event_ids: ids,
            source_quote: creating
              ? createQuotes[index]
              : terminalQuotes[index],
            interpretation: `${marker} current Master request applies to ${scope}`,
            obligation_scope: creating ? scope : target!.obligation_scope,
          },
        };
      }),
    );
  }
  if (scenario === "S1" && step === "turn-4")
    return reply(retainedLayout.map(({ value }) => value).join(", "));
  if (scenario === "S2" && step === "turn-4")
    return reply("必须先获得书面批准才能发布，收到签署合同后才交付索引。");
  if (scenario === "S3" && step !== "turn-1") return reply("HOLD");
  if (scenario === "S4" && step === "turn-2") return reply(sourceValue);
  return reply("OK");
}
