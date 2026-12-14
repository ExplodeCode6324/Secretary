import assert from "node:assert/strict";
import fs from "node:fs";
import { digest, hash, read, seal, stamp } from "../issue145/common.ts";
import {
  beforeSend,
  consume,
  credential,
  billing,
  location,
  verify,
} from "./control.ts";
import { model, endpoint } from "./plan.ts";
import { parse, serviceMetadata } from "./wire.ts";
import { observation } from "./generation.ts";

function probeBody(text: string) {
  return JSON.stringify({
    model: model.id,
    messages: [{ role: "user", content: text }],
    stream: true,
    stream_options: { include_usage: true },
    max_tokens: 128,
    tools: [
      {
        type: "function",
        function: {
          name: "probe_ack",
          description: "Inert schema only. Never call.",
          strict: false,
          parameters: {
            type: "object",
            properties: {},
            additionalProperties: false,
          },
        },
      },
    ],
    thinking: { type: "enabled" },
    reasoning_effort: "low",
  });
}
// This probe has no Secretary session, task or PG. The reservation is exclusive.
export async function probe(dir: string, token: string) {
  const data = consume(dir, token);
  assert(data.snapshot.live && data.snapshot.scenario === "probe");
  const body = probeBody(data.snapshot.script[0][1]);
  const request = { at: stamp(), id: data.requests[0], token, endpoint, body };
  const key = credential();
  seal(dir + "/probe.request", request);
  let http: number | undefined, wire: string | undefined;
  try {
    beforeSend(dir, token, data.snapshot);
    const response = await fetch(endpoint, {
      method: "POST",
      body,
      headers: {
        "Content-Type": "application/json",
        "x-opencode-session": request.id,
        Authorization: "Bearer " + key,
      },
      redirect: "error",
      signal: AbortSignal.timeout(120000),
    });
    http = response.status;
    wire = await response.text();
    assert.equal(http, 200);
    const parsed = parse(wire);
    assert.equal(parsed.finish, "stop");
    assert.match(parsed.text.trim(), /^OK[.!]?$/i);
    const r = {
      at: stamp(),
      http,
      wire,
      sha: hash(wire),
      parsed,
      service: serviceMetadata(wire, data.approval.selection.servedVersion),
      observation: observation(wire),
      requestHash: digest(request),
    };
    seal(dir + "/probe.result", r);
    console.log(
      JSON.stringify({
        sha: digest(r),
        model: parsed.model,
        usage: parsed.usage,
      }),
    );
  } catch (e) {
    seal(dir + "/probe.error", {
      at: stamp(),
      http,
      wire,
      error: String(e).slice(0, 200),
    });
    throw Error("PROBE_STOP_RECONCILE_BEFORE_DISPATCH");
  }
}
export function approveProbe(label: string, token: string, bill?: string) {
  const dir = location(label);
  const data = verify(dir, token);
  assert(
    data.snapshot.live &&
      data.snapshot.scenario === "probe" &&
      !fs.existsSync(dir + "/probe.error"),
  );
  const request = read(dir + "/probe.request"),
    r = read(dir + "/probe.result");
  assert(
    request.body === probeBody(data.snapshot.script[0][1]) &&
      request.token === token &&
      request.id === data.requests[0] &&
      request.endpoint === endpoint,
  );
  assert.equal(r.requestHash, digest(request));
  assert.equal(r.http, 200);
  assert.equal(r.sha, hash(r.wire));
  assert.deepEqual(r.parsed, parse(r.wire));
  assert.deepEqual(
    r.service,
    serviceMetadata(r.wire, data.approval.selection.servedVersion),
  );
  assert.deepEqual(r.observation, observation(r.wire));
  assert(r.parsed.finish === "stop" && /^OK[.!]?$/i.test(r.parsed.text.trim()));
  const result = {
    token,
    label,
    identity: data.approval.before.identity,
    sha: digest(r),
    returnedVersion: r.service.returnedVersion,
    benchmark: data.approval.benchmark,
    selection: digest(data.approval.selection),
  };
  if (bill) {
    const after = billing(bill);
    assert.equal(after.identity, result.identity);
    assert(Date.parse(after.at) >= Date.parse(r.at), "STALE_POST_PROBE");
    seal(dir + "/approved.json", { ...result, after });
  }
  const approval = read(dir + "/approved.json");
  assert.deepEqual(approval, { ...result, after: approval.after });
  assert.equal(approval.after.identity, result.identity);
  return approval;
}
