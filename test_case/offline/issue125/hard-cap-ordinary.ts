import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { ApplicationService } from "../../../src/pi_secretary/src/application-service.ts";

import assert from "node:assert/strict";
import { type App } from "../../../src/pi_secretary/src/app.ts";
import { crop } from "../../../src/pi_secretary/src/context-assembly.ts";
import type { InputProjectionReceipt } from "../../../src/pi_secretary/src/input-projection.ts";
import type {
  AttachmentImport,
  Input,
  Context,
  SettingsApplication,
} from "../../../src/pi_secretary/src/contracts.ts";
import { historicalMasterAnchors } from "../../../src/pi_secretary/src/historical-inputs.ts";
import { getInstructions } from "../../../src/pi_secretary/src/instructions.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type AgentMessage,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import { settingsSource } from "../../../src/pi_secretary/src/settings-memory.ts";
import { emptySettings } from "../../../src/pi_secretary/src/settings-payload.ts";
import { hash, id, revise } from "../../../src/pi_secretary/src/store.ts";
import {
  type Fixture,
  memory,
  roleOf,
} from "../issue147/helpers/regression-harness.ts";
import { apply, turn } from "../issue28/helpers.ts";

export const model = {
  ...fixtureModel,
  contextWindow: 400000,
  input: ["text", "image"] as ("text" | "image")[],
};
export const stream: StreamFn = (m, c, o) =>
  roleOf(c.messages) === "main"
    ? replyStream(
        [{ type: "text", text: "finished answer " + "a".repeat(15000) }],
        m,
      )
    : fixtureStream(m, c, o);

// Restore an older Settings source with anchors. The current Settings writer
// adds retained_ref to every new source, which cannot produce a wrapper.
async function legacySettings(app: App) {
  const { host, store, settings } = app;
  const instructions = {
    content: "Retain historical evidence.",
    expected_revision: getInstructions(store).revision,
  };
  const source = settingsSource(host, { world: [], instructions });
  delete source.retained_ref;
  settings.save(
    { ...emptySettings(), instructions },
    settings.draft().revision,
  );
  const job = settings.request(
    settings.draft().revision,
    id(),
  ) as SettingsApplication;
  assert.equal(job.state, "QUEUED");
  store.commit([
    revise(job, { state: "SUMMARIZING", source_ref: store.put(source) }),
  ]);
  await settings.tick();
  const applied = store.get<SettingsApplication>("SettingsApplication", job.id);
  assert.equal(applied.state, "APPLIED", applied.error ?? "");
}

export function checkpoint(app: App) {
  const { host, store } = app;
  const context = store.get<Context>("Context", host.session.last_context_id!);
  return store.read<AgentMessage[]>(context.raw_context);
}

export function ordinary(app: App, contextWindow: number) {
  const { host, store } = app;
  const context = (
    host as unknown as { context: ThisParameterType<typeof crop> }
  ).context;
  const adapter = Object.create(context, {
    model: { value: { ...host.model, contextWindow } },
    world: {
      value: {
        memorySearch: { state: "ready", indexedSequence: store.sequence },
      },
    },
  });
  const raw = checkpoint(app);
  const actual = crop.call(adapter, raw, raw.length);
  assert.deepEqual(actual, host.previewContext());
  assert.deepEqual(raw, checkpoint(app));
  return actual;
}

// This generator runs unchanged with P12's crop() as well as P13's writer.
// Never construct a mapping, crop event, receipt or cycle by hand.
export async function publish(app: App, wrapper: boolean) {
  const { host, store } = app;
  await turn(app, "old original " + "p".repeat(wrapper ? 49000 : 21000));
  await turn(app, "recent original");
  if (wrapper) await legacySettings(app);
  else await host.compact();
  const before = host.previewContext();
  const cs = memory(app);
  assert(!cs.context_compaction);
  const anchors = (view: AgentMessage[]) =>
    [
      ...historicalMasterAnchors(store, host.sessionID, cs.id, view).values(),
    ].flat();
  if (wrapper) assert.equal(anchors(before).length, 2);
  else {
    assert.equal(before.filter((m) => "secretary_input" in m).length, 2);
    assert.equal(before.filter((m) => m.role === "assistant").length, 2);
  }
  const after = ordinary(app, 146000);
  const next = memory(app);
  assert(next.context_compaction);
  assert.equal(store.events("context.compacted").length, 1);
  assert.equal(store.events("context.hard_limit").length, 0);
  const receipt = store.read<InputProjectionReceipt>(
    next.input_projection_ref!,
  );
  assert.deepEqual(receipt.window_input_ids, [store.all("Input").at(-1)!.id]);
  if (wrapper) {
    assert.deepEqual(anchors(after), anchors(before).slice(-1));
    assert(after.some((m) => "secretary_historical_inputs" in m));
  } else {
    assert.deepEqual(
      after.filter((m) => "secretary_input" in m),
      before.filter((m) => "secretary_input" in m).slice(-1),
    );
    assert.equal(after.filter((m) => m.role === "assistant").length, 0);
  }
  return after;
}

async function restart(f: Fixture) {
  const bytes = JSON.stringify(f.app.host.previewContext());
  assert(!bytes.includes("old original"));
  assert(bytes.includes("recent original"));
  const { host } = await f.restart();
  assert.equal(host.session.state, "IDLE", host.session.recovery_error ?? "");
  assert.equal(JSON.stringify(host.previewContext()), bytes);
}

export async function withdraw(f: Fixture, onOverflow?: () => void) {
  return withPhoto(f, onOverflow ? 155000 : 1024, async (input, service) => {
    const { host, store } = f.app;
    if (!onOverflow) host.model.input = ["text"];
    await host.drain();
    assert.equal(
      host.session.state,
      onOverflow ? "CAPACITY_BLOCKED" : "RECOVERY_BLOCKED",
      host.session.recovery_error ?? "",
    );
    onOverflow?.();
    const claimed = store.get<Input>("Input", input.id);
    assert.equal(claimed.state, "CLAIMED");
    service.command(service.principal, `inputs/${input.id}/withdraw`, {
      request_id: id(),
      expected_revision: String(claimed.revision),
    });
    assert.equal(store.get<Input>("Input", input.id).state, "WITHDRAWN");
    assert.equal(host.session.state, "IDLE");
    assert.equal(host.session.active_loop_id, null);
    assert(
      !JSON.stringify(host.previewContext()).includes("abandoned caption"),
    );
  });
}

export async function withPhoto(
  f: Fixture,
  tokens: number,
  run: (input: Input, service: ApplicationService) => Promise<void>,
) {
  const { host, store } = f.app;
  const service = new ApplicationService(f.app);
  const inputTypes = host.model.input;
  const profile = process.env.SECRETARY_VISION_BUDGET_PROFILES;
  process.env.SECRETARY_VISION_BUDGET_PROFILES = JSON.stringify([
    {
      version: 1,
      provider: model.provider,
      api: model.api,
      model: model.id,
      baseUrl: model.baseUrl,
      tokens_per_image: tokens,
      max_side: 4096,
      max_pixels: 4194304,
      source: "Offline fixture budget",
    },
  ]);
  try {
    const image = await sharp({
      create: { width: 16, height: 16, channels: 3, background: "blue" },
    })
      .png()
      .toBuffer();
    const file = path.join(f.dir, "tiny.png");
    fs.writeFileSync(file, image);
    const request = id();
    service.command(service.principal, "attachments/import", {
      request_id: request,
      source_path: file,
      expected_sha256: hash(image),
      expected_bytes: String(image.length),
      name: "tiny.png",
    });
    await service.attachmentImports.settle();
    const attachment = store.get<AttachmentImport>("AttachmentImport", request);
    assert.equal(attachment.state, "READY");
    const input = host.accept("abandoned caption", id(), "MASTER", [
      attachment.attachment_id!,
    ]);
    await run(input, service);
  } finally {
    host.model.input = inputTypes;
    if (profile === undefined)
      delete process.env.SECRETARY_VISION_BUDGET_PROFILES;
    else process.env.SECRETARY_VISION_BUDGET_PROFILES = profile;
    await service.close();
  }
}

export async function afterPublication(f: Fixture) {
  await restart(f);
  await withdraw(f);
  await restart(f);
  const n = f.app.store.all("MaintenanceCycle").length;
  await turn(f.app, "later new turn");
  await f.app.host.compact();
  assert(f.app.store.all("MaintenanceCycle").length > n);
  await restart(f);
  const retained = f.app.host.previewContext().slice(1, -1);
  await apply(f.app);
  assert.equal(memory(f.app).context_compaction, null);
  assert.deepEqual(f.app.host.previewContext().slice(2, -1), retained);
  await restart(f);
}
