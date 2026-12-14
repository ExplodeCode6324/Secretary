import { CoreClient } from "../../../src/pi_secretary/src/core-client.ts";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { contentText } from "@earendil-works/pi-ai";
import { App } from "../../../src/pi_secretary/src/app.ts";
import { serve } from "../../../src/pi_secretary/src/backend.ts";
import { hash, id } from "../../../src/pi_secretary/src/store.ts";
import {
  getInstructions,
  BASE_SYSTEM,
  DEFAULT_INSTRUCTIONS,
} from "../../../src/pi_secretary/src/instructions.ts";
import {
  fixtureModel,
  fixtureStream,
  replyStream,
  type StreamFn,
} from "../../../src/pi_secretary/src/model.ts";
import type {
  Context,
  MainPromptSnapshot,
  Input,
} from "../../../src/pi_secretary/src/contracts.ts";
const cfg = (stream: StreamFn = fixtureStream) => ({
  model: fixtureModel,
  stream,
});
const temp = () =>
  fs.mkdtempSync(path.join(os.tmpdir(), "secretary-instructions-"));
const systemText = (messages: any[]) =>
  contentText(messages.find((m) => m.role === "system").content);
const latest = (app: App) =>
  app.store.get<Context>("Context", app.host.session.last_context_id!);

function stageInstructions(
  app: App,
  content: string,
  expected_revision: number,
) {
  const draft = app.settings.draft();
  app.settings.save(
    {
      instructions: { content, expected_revision },
      edits: [],
      command_ids: [],
    },
    draft.revision,
  );
}
async function applyInstructions(
  app: App,
  content?: string,
  expectedRevision?: number,
) {
  if (content !== undefined) stageInstructions(app, content, expectedRevision!);
  const a = app.settings.request(app.settings.draft().revision, id());
  await app.settings.tick();
  if ("id" in a)
    assert.equal(
      app.store.get<
        import("../../../src/pi_secretary/src/contracts.ts").SettingsApplication
      >("SettingsApplication", a.id).state,
      "APPLIED",
    );
}

test("new turns replace historical system; empty instructions disable injection; contexts retain evidence", async () => {
  const dir = temp();
  const app = await App.open(dir, cfg());
  try {
    assert.equal(getInstructions(app.store).content, DEFAULT_INSTRUCTIONS);
    app.host.accept("hello");
    await app.host.drain();
    const first = latest(app);
    const oldBytes = app.store.bytes(first.raw_context);
    const oldRaw = app.store.read<any[]>(first.raw_context);
    assert.equal(oldRaw.filter((m) => m.role === "system").length, 1);
    assert(systemText(oldRaw).includes("简体中文"));
    assert(oldRaw[0].toolsAdded.length > 0);
    await applyInstructions(app, "NEW_CONFIG_ENGLISH", 1);
    app.host.accept("second");
    await app.host.drain();
    const second = latest(app);
    const raw = app.store.read<any[]>(second.raw_context);
    assert.equal(second.instructions_revision, 2);
    assert(systemText(raw).includes("NEW_CONFIG_ENGLISH"));
    assert(!systemText(raw).includes(DEFAULT_INSTRUCTIONS));
    assert.equal(raw.filter((m) => m.role === "system").length, 1);
    assert.deepEqual(raw[0].toolsAdded, oldRaw[0].toolsAdded);
    assert.equal(second.system_prompt_hash, hash(systemText(raw)));
    assert.equal(second.base_prompt_version, hash(BASE_SYSTEM));
    assert(app.store.bytes(first.raw_context).equals(oldBytes));
    assert(
      raw.some(
        (m) => m.role === "user" && contentText(m.content).includes("hello"),
      ),
    );
    await applyInstructions(app, "", 2);
    app.host.accept("third");
    await app.host.drain();
    const emptySystem = systemText(
      app.store.read<any[]>(latest(app).raw_context),
    );
    assert(emptySystem.startsWith(BASE_SYSTEM));
    assert(
      !emptySystem.includes(
        "Current Master defaults override historical style",
      ),
    );
    assert(!emptySystem.includes("NEW_CONFIG_ENGLISH"));
    assert(!emptySystem.includes(DEFAULT_INSTRUCTIONS));
    assert.match(emptySystem, /MASTER derived profile: Master/);
    assert.match(emptySystem, /SECRETARY derived profile: Secretary/);
    assert.equal(
      app.store.all<MainPromptSnapshot>("MainPromptSnapshot").length,
      5,
    );
    for (const c of app.store
      .all<Context>("Context")
      .filter((c) => c.purpose === "MAIN")) {
      assert(c.instructions_revision);
      assert(c.system_prompt_hash);
    }
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("settings saved during tool loop never change current turn and never deadlock", async () => {
  const dir = temp();
  let entered!: () => void, release!: () => void;
  const started = new Promise<void>((r) => (entered = r)),
    gate = new Promise<void>((r) => (release = r));
  const captured: string[] = [];
  const stream: StreamFn = async (m, c, o) => {
    captured.push(systemText(c.messages));
    if (captured.length === 1) {
      entered();
      await gate;
      return replyStream(
        [
          {
            type: "toolCall",
            id: "query",
            name: "memory_read",
            arguments: { source: "log" },
          },
        ],
        m,
      );
    }
    return fixtureStream(m, c, o);
  };
  const app = await App.open(dir, cfg(stream));
  try {
    app.host.accept("first");
    const running = app.host.drain();
    await started;
    stageInstructions(app, "NEXT_ONLY", 1);
    app.settings.request(app.settings.draft().revision, id());
    release();
    await running;
    assert(captured.length >= 2);
    assert(captured.every((s) => !s.includes("NEXT_ONLY")));
    await app.settings.tick();
    app.host.accept("next");
    await app.host.drain();
    assert(captured.at(-1)!.includes("NEXT_ONLY"));
  } finally {
    release();
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("interrupted turn resumes its persisted prompt after settings update and reopen", async () => {
  const dir = temp();
  let app = await App.open(
    dir,
    cfg(() => {
      throw Error("test interruption");
    }),
  );
  try {
    app.host.accept("recover me");
    await app.host.drain();
    const original = latest(app);
    const loop = original.loop_id;
    assert(app.store.all<Input>("Input").some((i) => i.state === "CLAIMED"));
    stageInstructions(app, "NEW_AFTER_RESTART", 1);
    await app.close();
    const sends: string[] = [];
    app = await App.open(
      dir,
      cfg((m, c, o) => {
        sends.push(systemText(c.messages));
        return fixtureStream(m, c, o);
      }),
    );
    await app.host.resume();
    assert.equal(
      app.host.session.state,
      "IDLE",
      app.host.session.recovery_error ?? "",
    );
    assert.deepEqual(sends, [
      systemText(app.store.read<any[]>(original.raw_context)),
    ]);
    assert.equal(latest(app).loop_id, loop);
    assert.equal(latest(app).instructions_revision, 1);
    assert(
      !systemText(app.store.read<any[]>(latest(app).raw_context)).includes(
        "NEW_AFTER_RESTART",
      ),
    );
    await applyInstructions(app);
    app.host.accept("fresh turn");
    await app.host.drain();
    assert.equal(latest(app).instructions_revision, 2);
    assert.match(sends.at(-1)!, /NEW_AFTER_RESTART/);
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("compaction cannot own or override the custom instructions; tasks remain isolated", async () => {
  const dir = temp();
  const app = await App.open(dir, cfg());
  try {
    await applyInstructions(app, "UNIQUE_MASTER_STYLE", 1);
    app.host.accept("hello");
    await app.host.drain();
    await app.host.compact();
    app.host.accept("task: run fixture");
    await app.settle();
    const main = app.store
      .all<Context>("Context")
      .filter((c) => c.purpose === "MAIN");
    assert(
      main.every((c) =>
        systemText(app.store.read<any[]>(c.raw_context)).includes(
          "UNIQUE_MASTER_STYLE",
        ),
      ),
    );
    const others = app.store
      .all<Context>("Context")
      .filter((c) => c.purpose !== "MAIN");
    assert(others.some((c) => c.purpose === "COMPACTION"));
    assert(others.some((c) => c.purpose === "TASK"));
    for (const c of others) {
      assert(
        !systemText(app.store.read<any[]>(c.raw_context)).includes(
          "UNIQUE_MASTER_STYLE",
        ),
      );
      assert.equal(c.instructions_revision, undefined);
    }
    assert.equal(getInstructions(app.store).revision, 2);
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("authenticated settings API stages CAS edits, rejects invalid text and explicitly applies escaped text", async () => {
  const dir = temp(),
    app = await App.open(dir, { model: fixtureModel, stream: fixtureStream }),
    server = await serve(app);
  try {
    const client = new CoreClient(server.endpoint);
    assert.equal(
      (await fetch(server.endpoint.url + "/api/v1/settings")).status,
      401,
    );
    const initial: any = await client.query("settings");
    const save = (content: unknown, revision: string) =>
      client.command("settings/draft", {
        request_id: id(),
        expected_revision: revision,
        payload: {
          instructions: { content, expected_revision: "1" },
          edits: [],
          command_ids: [],
        },
      });
    const saves = await Promise.allSettled(
      ["first", "second"].map((content) =>
        save(content, initial.draft.revision),
      ),
    );
    assert.equal(saves.filter((r) => r.status === "fulfilled").length, 1);
    assert(
      saves.some(
        (r) => r.status === "rejected" && String(r.reason).includes("CONFLICT"),
      ),
    );
    assert.equal(getInstructions(app.store).revision, 1);
    const next: any = await client.query("settings");
    for (const content of ["x".repeat(2001), null, {}, "bad\u0000text"])
      await assert.rejects(save(content, next.draft.revision), /INVALID/);
    const text = '<script>alert("not code")</script>\n😀';
    await save(text, next.draft.revision);
    const saved: any = await client.query("settings");
    assert.equal(saved.draft.payload.instructions.content, text);
    await client.command("settings/apply", {
      request_id: id(),
      expected_revision: saved.draft.revision,
    });
    await app.settings.tick();
    assert.equal(
      (await client.query<any>("settings")).effective_instructions.content,
      text,
    );
    assert.equal(getInstructions(app.store).revision, 2);
    assert(!app.store.all("Input").length);
  } finally {
    await server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("corrupt configuration prevents startup rather than becoming empty defaults", async () => {
  const dir = temp();
  const app = await App.open(dir, cfg());
  const event = app.store.logs.find(
    (e) => e.event_type === "instructions.initialized",
  )!;
  const file = path.join(dir, event.payload.path);
  await app.close();
  fs.writeFileSync(file, "corrupt");
  try {
    await assert.rejects(
      App.open(dir, cfg()),
      /CORRUPT|HASH|OBJECT|Unexpected/,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("SIGKILL after draft save preserves active snapshot and requires explicit application", async () => {
  const { spawn } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  const dir = temp();
  let app: App | undefined;
  try {
    const child = spawn(
      process.execPath,
      [
        "--import",
        "tsx",
        fileURLToPath(
          new URL("./helpers/instructions-crash.ts", import.meta.url),
        ),
        dir,
      ],
      { stdio: "ignore" },
    );
    const signal = await new Promise<string | null>((resolve, reject) => {
      child.once("error", reject);
      child.once("close", (_code, signal) => resolve(signal));
    });
    assert.equal(signal, "SIGKILL");
    app = await App.open(dir, cfg());
    assert.equal(getInstructions(app.store).content, DEFAULT_INSTRUCTIONS);
    assert.equal(
      app.settings.status().draft.payload.instructions?.content,
      "POST_CRASH_NEW_CONFIG",
    );
    await app.host.drain();
    assert.equal(latest(app).instructions_revision, 1);
    await applyInstructions(app);
    app.host.accept("New turn after recovery");
    await app.host.drain();
    assert.equal(latest(app).instructions_revision, 2);
  } finally {
    await app?.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("unmarked claimed context preserves its original prompt and blocks dispatch even with queued input", async () => {
  const { saveContext } =
    await import("../../../src/pi_secretary/src/context.ts");
  const { revise } = await import("../../../src/pi_secretary/src/store.ts");
  const dir = temp();
  let sends = 0;
  const app = await App.open(
    dir,
    cfg((m, c, o) => {
      sends++;
      return fixtureStream(m, c, o);
    }),
  );
  try {
    const input = app.host.accept("legacy interrupted input");
    const loop = id();
    const c = saveContext(
      app.store,
      [
        { role: "system", content: "LEGACY_SYSTEM", timestamp: Date.now() },
        {
          role: "user",
          content: "legacy interrupted input",
          timestamp: Date.now(),
        },
      ],
      { session_id: app.host.sessionID, task_id: null, execution_id: null },
      "MAIN",
      fixtureModel.id,
      loop,
    );
    app.store.commit([
      revise(input, { state: "CLAIMED", loop_id: loop }),
      revise(app.host.session, {
        state: "RUNNING",
        active_loop_id: loop,
        claimed_input_ids: [input.id],
        last_context_id: c.id,
      }),
    ]);
    const assertBlocked = () => {
      assert.equal(app.host.session.state, "RECOVERY_BLOCKED");
      assert.match(
        app.host.session.recovery_error ?? "",
        /MAIN_MEMORY_LAYOUT_UNSUPPORTED/,
      );
      assert.equal(app.host.session.active_loop_id, loop);
      assert.deepEqual(app.host.session.claimed_input_ids, [input.id]);
      assert.equal(app.store.get<Input>("Input", input.id).state, "CLAIMED");
      assert.deepEqual(latest(app), c);
      assert.equal(
        systemText(app.store.read<any[]>(c.raw_context)),
        "LEGACY_SYSTEM",
      );
      assert.equal(app.store.all("MainPromptSnapshot").length, 0);
      assert.equal(app.store.all("ModelCall").length, 0);
      assert.equal(sends, 0);
    };
    await app.host.drain();
    assertBlocked();
    const next = app.host.accept("next turn");
    await app.host.resume();
    assertBlocked();
    assert.equal(app.store.get<Input>("Input", next.id).state, "ACCEPTED");
  } finally {
    await app.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
