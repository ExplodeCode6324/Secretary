import { sameBytes } from "./crop-publication.ts";
import { beginPressure, pendingHardLimit } from "./hard-limit.ts";
import { finishPressure } from "./context-assembly.ts";
import {
  historyPressure,
  finishHistoryPressure,
} from "./memory-maintenance.ts";
import { revalidateToolRead } from "./main-tools.ts";
import { checkTurn } from "./check-turn.ts";
import { readMemory, isVerifiedMemoryHeader } from "./context-memory.ts";
import {
  advanceMemory,
  workingMemoryMessage,
  projectContext,
} from "./context-projection.ts";
import {
  recoveredMemoryDelta,
  projectTaskMemory,
  type Delta,
} from "./memory-state.ts";
import {
  turnContextMessage,
  isVerifiedTurnContextMessage,
} from "./turn-context.ts";
import { assembleMainRequest, boundMainRecall } from "./main-system.ts";
import { next } from "./state-transitions.ts";
import { authorizationActionable } from "./task-feedback.ts";
import { guidanceFor } from "./guidance.ts";
import { deliveryEvent } from "./artifact-delivery.ts";
import { failuresFor } from "./failure-handling.ts";
import { attachmentBindings } from "./attachments.ts";
import {
  attachmentContent,
  attachmentDigest,
  projectAttachmentResidency,
} from "./attachment-form.ts";
import { assertRequestBudget } from "./budget.ts";
import { contentText, normalizeContext } from "@earendil-works/pi-ai";
import { budgetConfig, requestBudget } from "./budget.ts";
import { buildContext } from "./context.ts";
import type {
  FailureAction,
  Consciousness,
  Context,
  Feedback,
  Input,
  MainPromptSnapshot,
  ModelCall,
} from "./contracts.ts";
import { stableID } from "./execution-utils.ts";
import type { HostContext } from "./host-context.ts";
import { inputMessage } from "./input-projection.ts";
import { BASE_SYSTEM, getInstructions } from "./instructions.ts";
import { result } from "./main-tool-result.ts";
import { Agent, type AgentMessage } from "./model.ts";
import { base, hash, id, now, revise, type Stored } from "./store.ts";
import { durableStream, existingMainRequest } from "./transport.ts";
import type { RequestBaseline } from "./request-fingerprint.ts";
import { wakeupArguments } from "./wakeups.ts";
import { recoveredWorldProposal } from "./world-memory.ts";

type MainLoopContext = Pick<
  HostContext,
  | "accept"
  | "active"
  | "agent"
  | "closing"
  | "capacityAttemptKey"
  | "pressureKey"
  | "compact"
  | "crop"
  | "deliverFeedback"
  | "drain"
  | "extractPending"
  | "finish"
  | "history"
  | "maintain"
  | "maintenance"
  | "memory"
  | "memoryDue"
  | "missedOffset"
  | "model"
  | "notifyFailure"
  | "previews"
  | "project"
  | "proposeTask"
  | "recordInputMessages"
  | "recoverTools"
  | "run"
  | "scheduler"
  | "session"
  | "sessionID"
  | "settingsBlocked"
  | "store"
  | "stream"
  | "toolKey"
  | "tools"
  | "wakeups"
  | "world"
>;

export function accept(
  this: MainLoopContext,
  text: string,
  requestID = id(),
  producer: Input["producer"] = "MASTER",
  attachmentIDs: string[] = [],
  failureAction?: FailureAction,
) {
  if (
    (!failureAction &&
      !text.trim() &&
      (text !== "" || !attachmentIDs.length)) ||
    Buffer.byteLength(text) > 1024 * 1024 ||
    (attachmentIDs.length > 0 && producer !== "MASTER") ||
    (failureAction &&
      (text !== "" || attachmentIDs.length > 0 || producer !== "MASTER"))
  )
    throw Error("INVALID_INPUT");
  const digest = hash(
    JSON.stringify(
      failureAction
        ? { version: 3, text, producer, failure_action: failureAction }
        : attachmentIDs.length
          ? { version: 2, text, producer, attachment_ids: attachmentIDs }
          : { text, producer },
    ),
  );
  const old = this.store.receipt<string>(requestID, digest);
  if (old) return this.store.get<Input>("Input", old);
  if (this.store.find("ApiCommand", requestID)) throw Error("REQUEST_CONFLICT");
  const attachments = attachmentIDs.length
    ? attachmentBindings(this.store, attachmentIDs)
    : undefined;
  const input: Input = {
    schema_version: 1,
    record_type: "Input",
    ...base(),
    session_id: this.sessionID,
    dedupe_key: requestID,
    producer,
    state: "ACCEPTED",
    payload: this.store.put(
      failureAction
        ? JSON.stringify({
            failure_action: failureAction,
            failure_intent_id: requestID,
          })
        : text,
      "text/plain",
    ),
    ...(failureAction ? { failure_action: failureAction } : {}),
    loop_id: null,
    received_at: now(),
    feedback_id: null,
    ...(attachments ? { attachments } : {}),
  };
  if (attachments) {
    input.content_digest = attachmentDigest(input);
    assertRequestBudget(this.model, [
      {
        role: "user",
        content: attachmentContent(this.store, input, "full"),
        timestamp: Date.parse(input.received_at),
      },
    ]);
  }
  this.store.commit(
    [
      input,
      ...(failureAction
        ? [
            failuresFor(this.store).prepare(
              failureAction,
              this.sessionID,
              requestID,
              input.id,
            ),
          ]
        : []),
      ...(producer === "MASTER" &&
      this.session.state === "RECOVERY_BLOCKED" &&
      this.session.model_blocked_call
        ? [
            revise(this.session, {
              state: "IDLE",
              recovery_error: null,
              model_blocked_call: null,
              model_retry_generation:
                (this.session.model_retry_generation ?? 0) + 1,
            }),
          ]
        : []),
    ],
    [
      this.store.event(
        "input.accepted",
        input,
        { session_id: this.sessionID, task_id: null, execution_id: null },
        producer === "MASTER"
          ? "MASTER_UI"
          : producer === "ENVIRONMENT"
            ? "HOST"
            : "SCHEDULER",
      ),
    ],
    { request: requestID, hash: digest, value: input.id },
  );
  return input;
}

export function deliverFeedback(this: MainLoopContext) {
  const missed = this.store.events("trigger.missed");
  while (this.missedOffset < missed.length) {
    const log = missed[this.missedOffset];
    this.accept(
      "Missed scheduled trigger: " + this.store.bytes(log.payload).toString(),
      log.event_id,
      "SCHEDULER",
    );
    this.missedOffset++;
  }
  for (const f of this.store.indexed<Feedback>("Feedback", "state", [
    "QUEUED",
  ])) {
    if (
      f.kind === "AUTHORIZATION_REQUIRED" &&
      (!f.authorization_id ||
        !authorizationActionable(this.store, f.authorization_id))
    ) {
      this.store.commit([
        revise(f, {
          state: next("Feedback", f.state, "suppress") as Feedback["state"],
          suppressed_at: now(),
          suppressed_reason: "AUTHORIZATION_NOT_ACTIONABLE",
        }),
      ]);
      continue;
    }
    this.store.bytes(f.detail_ref);
    const guidance =
      f.kind === "RESULT"
        ? guidanceFor(this.store).summary(f.execution_id)
        : [];
    const i: Input = {
      schema_version: 1,
      record_type: "Input",
      ...base(),
      session_id: this.sessionID,
      dedupe_key: f.id,
      producer: "SCHEDULER",
      state: "ACCEPTED",
      payload: this.store.put(
        JSON.stringify({
          summary: f.summary,
          feedback_kind: f.kind,
          ...(f.kind === "RESULT"
            ? {
                reported_at: f.created_at,
                verification:
                  "Historical summary. Use task_query with this execution_id for criterion_results before reporting.",
              }
            : {}),
          ...(f.authorization_id
            ? { authorization_id: f.authorization_id }
            : {}),
          ...(guidance.length ? { guidance } : {}),
          execution_id: f.execution_id,
          detail_ref: f.detail_ref,
          decision_request_id: f.decision_request_id,
        }),
        "text/plain",
      ),
      loop_id: null,
      received_at: now(),
      feedback_id: f.id,
    };
    this.store.commit(
      [i, revise(f, { state: "DELIVERED", input_id: i.id })],
      [
        this.store.event(
          "input.accepted",
          i,
          {
            session_id: this.sessionID,
            task_id: f.task_id,
            execution_id: f.execution_id,
          },
          "SCHEDULER",
        ),
        this.store.event(
          "feedback.delivered",
          f,
          {
            session_id: this.sessionID,
            task_id: f.task_id,
            execution_id: null,
          },
          "SCHEDULER",
        ),
      ],
    );
  }
}

export function resume(this: MainLoopContext, expectedRevision?: number) {
  // Includes trailing extraction: never change generation under an active drain.
  if (this.active)
    return Promise.resolve({ applied: false, code: "MAIN_ACTIVE" });
  if (
    pendingHardLimit(this.store, this.sessionID) &&
    this.session.state !== "RECOVERY_BLOCKED"
  )
    return Promise.resolve({ applied: false, code: "SESSION_CHANGED" });
  if (
    expectedRevision !== undefined &&
    (this.session.state !== "RECOVERY_BLOCKED" ||
      this.session.revision !== expectedRevision)
  )
    return Promise.resolve({ applied: false, code: "SESSION_CHANGED" });
  this.store.commit([
    revise(this.session, {
      state: "IDLE",
      recovery_error: null,
      model_blocked_call: null,
      model_retry_generation: (this.session.model_retry_generation ?? 0) + 1,
    }),
  ]);
  return this.drain().then(() => ({ applied: true, code: "RESUMED" }));
}

export function drain(this: MainLoopContext): Promise<void> {
  if (this.settingsBlocked()) return this.active ?? Promise.resolve();
  if (this.active) return this.active;
  if (this.session.state === "RECOVERY_BLOCKED") return Promise.resolve();
  if (this.session.state === "CAPACITY_BLOCKED") {
    if (
      this.maintenance ||
      !pendingHardLimit(this.store, this.sessionID) ||
      this.capacityAttemptKey === this.pressureKey()
    )
      return this.maintenance ?? Promise.resolve();
    return this.compact(false, true).then(() => {
      if (this.session.state === "IDLE") return this.drain();
    });
  }
  this.active = (async () => {
    await this.maintenance;
    if (["RECOVERY_BLOCKED", "CAPACITY_BLOCKED"].includes(this.session.state))
      return;
    await this.run();
    if (!this.closing && !this.settingsBlocked()) await this.extractPending();
  })().finally(() => {
    this.active = undefined;
  });
  return this.active;
}

export function toolKey(
  this: MainLoopContext,
  loopID: string,
  messageIndex: number,
  call: string,
  name: string,
  args: unknown,
) {
  if (name === "schedule_wakeup" || name === "cancel_wakeup")
    args = wakeupArguments(name, args);
  return `${loopID}:${messageIndex}:${call}:${name}:${hash(JSON.stringify(args))}`;
}

export function recoverTools(
  this: MainLoopContext,
  messages: AgentMessage[],
  loopID: string,
) {
  for (let index = 0; index < messages.length; index++) {
    const message = messages[index];
    if (message.role !== "assistant") continue;
    let end = index + 1;
    while (end < messages.length && messages[end].role !== "assistant") end++;
    const results = new Set(
      messages
        .slice(index + 1, end)
        .filter((m) => m.role === "toolResult")
        .map((m) => m.toolCallId),
    );
    for (const call of message.content.filter((c) => c.type === "toolCall")) {
      if (results.has(call.id)) continue;
      const key = this.toolKey(
        loopID,
        index,
        call.id,
        call.name,
        call.arguments,
      );
      let log = this.store.eventByPayloadKey("main.tool.result", key);
      if (
        !log &&
        (call.name === "task_propose" || call.name === "task_control")
      ) {
        const outcome = failuresFor(this.store).recovered(
          stableID(key),
          call.arguments,
          this.sessionID,
          loopID,
        );
        if (outcome) {
          this.store.commit(
            [],
            [
              this.store.event(
                "main.tool.result",
                { key, result: result(outcome) },
                {
                  session_id: this.sessionID,
                  task_id: null,
                  execution_id: null,
                },
                "MAIN",
              ),
            ],
          );
          log = this.store.logs.at(-1)!;
        }
      }
      if (!log && call.name === "memory_update") {
        const recovered = recoveredMemoryDelta(
          this.store,
          this.sessionID,
          `${loopID}:${index}:${call.id}`,
          call.arguments as Delta,
        );
        if (recovered) {
          this.store.commit(
            [],
            [
              this.store.event(
                "main.tool.result",
                { key, result: result(recovered) },
                {
                  session_id: this.sessionID,
                  task_id: null,
                  execution_id: null,
                },
                "MAIN",
              ),
            ],
          );
          log = this.store.eventByPayloadKey("main.tool.result", key);
        }
      }
      // Scheduler acceptance and Host tool-result are distinct journal commits.
      // Reconcile only a proven durable proposal receipt, never replay arbitrary effects.
      if (
        !log &&
        call.name === "task_propose" &&
        this.store.hasReceipt(stableID(key))
      ) {
        const value = this.proposeTask(
          call.arguments as Parameters<HostContext["proposeTask"]>[0],
          stableID(key),
          loopID,
        );
        this.store.commit(
          [],
          [
            this.store.event(
              "main.tool.result",
              { key, result: value },
              {
                session_id: this.sessionID,
                task_id: null,
                execution_id: null,
              },
              "MAIN",
            ),
          ],
        );
        log = this.store.logs.at(-1)!;
      }
      if (!log)
        if (call.name === "memory_propose_change" && this.world) {
          const recovered = recoveredWorldProposal(this.world, stableID(key));
          if (recovered) {
            this.store.commit(
              [],
              [
                this.store.event(
                  "main.tool.result",
                  { key, result: result(recovered) },
                  {
                    session_id: this.sessionID,
                    task_id: null,
                    execution_id: null,
                  },
                  "MAIN",
                ),
              ],
            );
            log = this.store.logs.at(-1)!;
          }
        }
      if (!log && call.name === "memory_undo_change" && this.world) {
        const undoArgs = call.arguments as {
          batch_id: string;
          reason?: string | null;
          target_revisions?: Record<string, number>;
          expected_revisions?: Record<string, number>;
          source_event_ids?: string[];
        };
        const recovered = this.world.recoveredUndo(stableID(key), {
          batch_id: undoArgs.batch_id,
          reason: undoArgs.reason,
          expected_revisions:
            undoArgs.target_revisions ?? undoArgs.expected_revisions,
        });
        if (recovered) {
          this.store.commit(
            [],
            [
              this.store.event(
                "main.tool.result",
                { key, result: result(recovered) },
                {
                  session_id: this.sessionID,
                  task_id: null,
                  execution_id: null,
                },
                "MAIN",
              ),
            ],
          );
          log = this.store.logs.at(-1)!;
        }
      }
      if (
        !log &&
        (call.name === "schedule_wakeup" || call.name === "cancel_wakeup")
      ) {
        const recovered = this.wakeups.recovered(
          call.name,
          stableID(key),
          call.arguments,
        );
        if (recovered) {
          this.store.commit(
            [],
            [
              this.store.event(
                "main.tool.result",
                { key, result: result(recovered) },
                {
                  session_id: this.sessionID,
                  task_id: null,
                  execution_id: null,
                },
                "MAIN",
              ),
            ],
          );
          log = this.store.logs.at(-1)!;
        }
      }
      if (!log)
        throw Error(
          "RECOVERY_BLOCKED: pending tool result requires reconciliation",
        );
      revalidateToolRead(this.store, this.sessionID, call.name, call.arguments);
      const value = this.store.read<{ result: ReturnType<typeof result> }>(
        log.payload,
      ).result;
      messages.splice(end++, 0, {
        role: "toolResult",
        toolCallId: call.id,
        toolName: call.name,
        content: value.content,
        isError: false,
        timestamp: Date.now(),
      });
    }
  }
  return messages;
}

export async function run(this: MainLoopContext) {
  while (!this.closing && !this.settingsBlocked()) {
    // A queued manual maintenance waits on this run. Yield between completed
    // batches instead of awaiting it here (which would wait on ourselves).
    if (this.maintenance) return;
    this.deliverFeedback();
    projectTaskMemory(this.store, this.sessionID);
    if (!this.session.active_loop_id) {
      // Recover an idle decision against the retained checkpoint, before
      // claiming a later input. Cadence alone does not start a hard decision.
      const due = this.memoryDue();
      if (due || pendingHardLimit(this.store, this.sessionID)) {
        try {
          historyPressure(this);
          if (due) await this.maintain();
          const outcome = await finishHistoryPressure(this);
          if (outcome?.refuse) {
            this.capacityAttemptKey = this.pressureKey();
            return;
          }
        } catch (error) {
          const text = String(error);
          this.store.commit(
            [
              revise(this.session, {
                state: "RECOVERY_BLOCKED",
                recovery_error: text,
              }),
            ],
            [this.store.event("host.blocked", { error: text })],
          );
          return;
        }
      }
    }
    const s = this.session;
    const pending = this.store
      .indexed<Input>("Input", "state", ["HANDLED", "WITHDRAWN"], true)
      .filter((i) => i.session_id === this.sessionID);
    if (!pending.length) return;
    let batch = pending.filter((i) => i.state === "CLAIMED");
    const recovering = batch.length > 0;
    const loopID = recovering ? batch[0].loop_id! : id();
    if (!batch.length) {
      const accepted = pending.filter((i) => i.state === "ACCEPTED");
      const boundary = accepted.findIndex(
        (i) =>
          i.producer === "ENVIRONMENT" ||
          i.attachments?.length ||
          i.failure_action ||
          failuresFor(this.store).isolatedFeedback(i),
      );
      batch =
        boundary === 0
          ? accepted.slice(0, 1)
          : boundary > 0
            ? accepted.slice(0, boundary)
            : accepted;
    }
    try {
      const savedContext = s.last_context_id
        ? this.store.get<Context>("Context", s.last_context_id)
        : null;
      let snapshot = this.store.find<MainPromptSnapshot>(
        "MainPromptSnapshot",
        loopID,
      );
      const newSnapshots: MainPromptSnapshot[] = [];
      if (
        recovering &&
        (!loopID ||
          s.active_loop_id !== loopID ||
          batch.some((i) => i.loop_id !== loopID) ||
          JSON.stringify(s.claimed_input_ids) !==
            JSON.stringify(batch.map((i) => i.id)))
      )
        throw Error("INPUT_CLAIM_MISMATCH");
      if (recovering && snapshot?.memory_layout_version !== 2)
        throw Error("MAIN_MEMORY_LAYOUT_UNSUPPORTED");
      if (recovering) {
        const frame =
          this.store.projectionFrames[
            this.store.firstSequence("MainPromptSnapshot", loopID) - 1
          ];
        const inputs = frame?.mutations
          .filter((m) => m.object_type === "Input")
          .map((m) => m.object_id);
        if (
          !frame ||
          JSON.stringify(inputs) !== JSON.stringify(s.claimed_input_ids) ||
          frame.mutations.find(
            (m) =>
              m.object_type === "MainPromptSnapshot" && m.object_id === loopID,
          )?.snapshot.sha256 !== hash(JSON.stringify(snapshot))
        )
          throw Error("INPUT_CLAIM_MISMATCH");
      }
      if (!snapshot) {
        const settings = getInstructions(this.store);
        const history = projectAttachmentResidency(
          this.store,
          this.history(),
          savedContext?.loop_id,
        );
        let assembled = await assembleMainRequest(
          this.store,
          settings.content,
          this.scheduler.scopes.promptContext(),
          batch.map((i) => this.store.bytes(i.payload).toString()).join("\n"),
          batch.some((i) => !!i.failure_action),
          this.world?.memorySearch,
          JSON.stringify(history),
          batch.flatMap((i) => this.store.inputAcceptedEventIDs(i.id)),
        );
        const systemMessage = new Agent({
          streamFn: this.stream,
          initialState: {
            model: this.model,
            systemPrompt: assembled.system,
            tools: this.tools(loopID, batch),
          },
        }).state.messages[0];
        if (systemMessage.role !== "system")
          throw Error("SYSTEM_MESSAGE_MISSING");
        const consciousness = this.memory();
        const header = workingMemoryMessage(consciousness, this.store);
        const makeTurn = (text: string) =>
          turnContextMessage(
            this.sessionID,
            loopID,
            text +
              "\nCurrent Master source event IDs: " +
              JSON.stringify(
                batch
                  .filter(
                    (i) =>
                      i.producer === "MASTER" &&
                      !i.attachments?.length &&
                      !i.failure_action &&
                      i.state !== "WITHDRAWN",
                  )
                  .flatMap((i) => this.store.inputAcceptedEventIDs(i.id)),
              ) +
              "\nCurrent Task feedback source event IDs: " +
              JSON.stringify(
                batch
                  .filter((i) => i.feedback_id)
                  .map((i) => ({
                    event_ids: this.store.inputAcceptedEventIDs(i.id),
                    feedback_id: i.feedback_id,
                  })),
              ),
          );
        assembled = boundMainRecall(assembled, (turn) => {
          const budget = requestBudget(this.model, [
            systemMessage,
            ...history.filter(
              (m) =>
                m.role !== "system" && !isVerifiedMemoryHeader(this.store, m),
            ),
            header,
            makeTurn(turn),
            ...batch.map((i) => inputMessage(this.store, i)),
          ]);
          return budget.estimated_tokens + 512 <= budget.usable_input_tokens;
        });
        const turnMessage = makeTurn(assembled.turnContext);
        snapshot = {
          schema_version: 1,
          record_type: "MainPromptSnapshot",
          ...base(loopID),
          session_id: this.sessionID,
          settings_application_id:
            consciousness.settings_application_id ?? null,
          base_prompt_version: hash(BASE_SYSTEM),
          instructions_revision: settings.revision,
          system_prompt_hash: hash(contentText(systemMessage.content)),
          system_message: this.store.put(systemMessage),
          memory_layout_version: 2,
          memory_snapshot_ref: this.store.put(consciousness),
          memory_message_ref: this.store.put(header),
          turn_context_message: this.store.put(turnMessage),
          turn_context_hash: hash(contentText(turnMessage.content)),
          recall_ref: this.store.put(assembled.recall),
        };
        newSnapshots.push(snapshot);
      }
      if (
        snapshot.session_id !== this.sessionID ||
        snapshot.id !== loopID ||
        snapshot.memory_layout_version !== 2 ||
        !snapshot.turn_context_message
      )
        throw Error("PROMPT_SNAPSHOT_CORRUPT");
      const claimed = readMemory(this.store, s, snapshot);
      this.store.commit([
        ...newSnapshots,
        ...batch.map((i) => revise(i, { state: "CLAIMED", loop_id: loopID })),
        revise(s, {
          state: "RUNNING",
          active_loop_id: loopID,
          claimed_input_ids: batch.map((i) => i.id),
        }),
      ]);
      const replaying = recovering && savedContext?.loop_id === loopID;
      let messages = replaying
        ? this.store.read<AgentMessage[]>(savedContext.raw_context)
        : projectAttachmentResidency(
            this.store,
            this.history().filter(
              (m) => !isVerifiedMemoryHeader(this.store, m),
            ),
            savedContext?.loop_id,
          );
      const systemMessage = this.store.read<AgentMessage>(
        snapshot.system_message,
      );
      if (
        systemMessage.role !== "system" ||
        hash(JSON.stringify(systemMessage)) !==
          snapshot.system_message.sha256 ||
        hash(contentText(systemMessage.content)) !== snapshot.system_prompt_hash
      )
        throw Error("PROMPT_SNAPSHOT_CORRUPT");
      const turnMessage = this.store.read<AgentMessage>(
        snapshot.turn_context_message,
      );
      if (
        !isVerifiedTurnContextMessage(this.store, turnMessage) ||
        turnMessage.secretary_turn_context.loop_id !== loopID
      )
        throw Error("PROMPT_SNAPSHOT_CORRUPT");
      if (!replaying)
        messages = [
          systemMessage,
          ...messages.filter((m) => m.role !== "system"),
        ];
      // The raw boundary never includes projected host memory.
      const protectedFromIndex = replaying
        ? (savedContext.protected_from_index ?? 0)
        : messages.length;
      let frozen = claimed;
      if (replaying) {
        if (
          savedContext.session_id !== this.sessionID ||
          savedContext.purpose !== "MAIN" ||
          savedContext.capture_kind !== "CHECKPOINT" ||
          savedContext.provider_profile !== this.model.id ||
          savedContext.adapter_version !== "pi-0.87.0" ||
          JSON.stringify(savedContext.input_ids) !==
            JSON.stringify(s.claimed_input_ids) ||
          savedContext.messages.length !== messages.length ||
          messages.some(
            (m, i) =>
              hash(JSON.stringify(m)) !==
              savedContext.messages[i].content.sha256,
          )
        )
          throw Error("PROMPT_CHECKPOINT_MISMATCH");
        frozen = readMemory(this.store, s, savedContext);
        if (
          frozen.consciousness.last_job_id ===
            claimed.consciousness.last_job_id &&
          frozen.consciousness.settings_application_id ===
            claimed.consciousness.settings_application_id &&
          savedContext.memory_message_ref?.sha256 !==
            snapshot.memory_message_ref?.sha256
        )
          throw Error("MEMORY_SNAPSHOT_MISMATCH");
        const last = messages.at(-1);
        if (
          last?.role === "assistant" &&
          ["error", "aborted"].includes(last.stopReason)
        )
          messages = messages.slice(0, -1);
        checkTurn(
          this.store,
          snapshot,
          batch,
          messages,
          protectedFromIndex,
          true,
        );
        messages = this.recoverTools(messages, loopID);
      } else
        messages.push(
          turnMessage,
          ...batch.map((i) => inputMessage(this.store, i)),
        );
      checkTurn(
        this.store,
        snapshot,
        batch,
        messages,
        protectedFromIndex,
        false,
      );
      // Recover a summary/crop committed just before its checkpoint.
      frozen = advanceMemory(this.store, frozen, this.memory());
      const projectForRequest = (input: AgentMessage[]) =>
        projectContext({
          store: this.store,
          sessionID: this.sessionID,
          consciousness: frozen.consciousness,
          messages: input,
          layout: { header: frozen.header, protectedFromIndex },
        });
      let displayCallID: string | undefined;
      // Only this Agent's latest durably saved response can calibrate its tools.
      // Replay and unverified usage both clear the previous observation.
      let toolBaseline: RequestBaseline | undefined;
      const agent = new Agent({
        initialState: {
          model: this.model,
          messages,
          tools: this.tools(loopID, batch, (raw) => ({
            messages: projectForRequest(raw),
            baseline: toolBaseline,
          })),
        },
        streamFn: durableStream(
          this.store,
          this.stream,
          { session_id: this.sessionID, task_id: null, execution_id: null },
          loopID,
          "MAIN",
          {
            generation: this.session.model_retry_generation ?? 0,
            onSaved: (_call, _response, baseline) => {
              toolBaseline = baseline;
            },
            activityPhase: batch.some((i) =>
              ["SCHEDULER", "ENVIRONMENT"].includes(i.producer),
            )
              ? "正在整理回复"
              : undefined,
            requestMetadata: () => ({
              sourceContextID: this.session.last_context_id,
              compactionJobID: this.memory().context_compaction?.job_id,
              currentAuthorityRevision: this.memory().revision,
            }),
            observe: (update) => {
              if (update.type === "start") displayCallID = update.id;
              this.previews.update(update);
            },
          },
        ),
        toolExecution: "sequential",
      });
      const checkpoint = (
        events: Parameters<typeof this.store.commit>[1] = [],
      ) => {
        const { context, event } = buildContext(
          this.store,
          agent.state.messages,
          { session_id: this.sessionID, task_id: null, execution_id: null },
          "MAIN",
          this.model.id,
          loopID,
          this.model.contextWindow,
          {
            protectedFromIndex,
            memorySnapshotRef: this.store.put(frozen.consciousness),
            memoryMessageRef: this.store.put(frozen.header),
            consciousnessRevision: frozen.consciousness.revision,
          },
        );
        this.store.commit(
          [context, revise(this.session, { last_context_id: context.id })],
          [event, ...events],
        );
        return context;
      };
      if (!replaying) checkpoint();
      // The checkpoint may have committed just before a process interruption.
      // Repair missing input events on replay before completing or sending a request.
      this.recordInputMessages(batch, loopID);
      this.agent = agent;
      // Pi converts preparation failures into synthetic assistant messages.
      // Only this local decision may suppress that diagnostic and its generic
      // formatter. Provider strings can never select this branch.
      let locallyRefused = false;
      agent.subscribe((event) => {
        if (event.type === "message_end" && !locallyRefused) {
          const messageEvent = this.store.event(
            "main.message",
            event.message.role === "assistant"
              ? { ...event.message, display_call_id: displayCallID }
              : event.message,
            { session_id: this.sessionID, task_id: null, execution_id: null },
            "MAIN",
          );
          checkpoint([
            messageEvent,
            ...deliveryEvent(
              this.store,
              messageEvent,
              event.message,
              batch,
              loopID,
              displayCallID,
            ),
          ]);
          if (event.message.role === "assistant") displayCallID = undefined;
        }
      });
      const prepare = async () => {
        checkTurn(
          this.store,
          snapshot!,
          batch,
          agent.state.messages,
          protectedFromIndex,
          false,
        );
        const source = checkpoint();
        let projected = projectForRequest(agent.state.messages);
        const options = { baseline: toolBaseline, tools: agent.state.tools };
        const replay =
          replaying &&
          existingMainRequest(
            this.store,
            this.model,
            this.session,
            source,
            normalizeContext({ messages: await agent.convertToLlm(projected) }),
          );
        const pending = pendingHardLimit(this.store, this.sessionID);
        if (replay && pending) throw Error("CONTEXT_HARD_LIMIT_SLOT_CONFLICT");
        const beforeBudget = requestBudget(this.model, projected, options);
        if (
          !replay &&
          (pending ||
            (beforeBudget.occupancy >= budgetConfig().normal &&
              // A recovered tool result retains the original normal-band guard.
              (!replaying || beforeBudget.occupancy >= budgetConfig().forced) &&
              protectedFromIndex > 0))
        ) {
          beginPressure(this.store, this.session, beforeBudget, true);
          if (!pending) await this.maintain(true);
          // Adopt a real memory publication once. A subsequent context-only
          // job must carry only its mapping through that frozen header.
          frozen = advanceMemory(this.store, frozen, this.memory());
          if (
            source.memory_message_ref?.sha256 !==
            hash(JSON.stringify(frozen.header))
          )
            checkpoint();
          const outcome = await finishPressure(
            this,
            agent.state.messages,
            options,
            true,
          );
          if (outcome.refuse) {
            locallyRefused = true;
            this.capacityAttemptKey = this.pressureKey();
            throw Error("LOCAL_CONTEXT_REFUSAL");
          }
          frozen = advanceMemory(this.store, frozen, this.memory());
          const latest = this.store.get<Context>(
            "Context",
            this.session.last_context_id!,
          );
          if (
            latest.memory_snapshot_ref?.sha256 !==
              hash(JSON.stringify(frozen.consciousness)) ||
            latest.memory_message_ref?.sha256 !==
              hash(JSON.stringify(frozen.header))
          )
            checkpoint();
          projected = projectForRequest(agent.state.messages);
          if (
            !sameBytes(projected, outcome.projected) ||
            !sameBytes(
              requestBudget(this.model, projected, options),
              outcome.after,
            )
          )
            throw Error("CONTEXT_CROP_PROJECTION_MISMATCH");
        }
        if (!replay && batch.some((i) => i.attachments?.length))
          assertRequestBudget(this.model, projected, options);
        return {
          context: { messages: [...projected], tools: agent.state.tools },
        };
      };
      agent.prepareRequest = prepare;
      if (
        batch.some((i) => i.attachments?.length) &&
        !messages.slice(protectedFromIndex).some((m) => m.role === "assistant")
      ) {
        try {
          await prepare();
        } catch (error) {
          if (locallyRefused) return;
          throw error;
        }
      }
      const last = messages.at(-1);
      if (
        replaying &&
        last?.role === "assistant" &&
        last.stopReason === "stop"
      ) {
        this.finish(batch);
        continue;
      }
      await agent.continue();
      if (locallyRefused) return;
      if (agent.state.errorMessage) throw Error(agent.state.errorMessage);
      this.finish(batch);
    } catch (error) {
      const text =
        String(error) +
        (String(error).includes("CAPACITY_BLOCKED") &&
        this.world?.memorySearch?.state !== "ready"
          ? "; INPUT_EXIT_DISABLED: searchable PostgreSQL projection is not ready"
          : "");
      const failedID = text.match(
        /MODEL_TRANSPORT_(?:TRANSIENT|PERMANENT):([a-f0-9-]{36}):/,
      )?.[1];
      const failed = failedID
        ? this.store.find<ModelCall>("ModelCall", failedID)
        : undefined;
      this.store.commit(
        [
          revise(this.session, {
            state: text.includes("CAPACITY_BLOCKED")
              ? "CAPACITY_BLOCKED"
              : "RECOVERY_BLOCKED",
            recovery_error: text,
            model_blocked_call:
              failed?.scope.session_id === this.sessionID ? failed.id : null,
          }),
        ],
        [this.store.event("host.blocked", { error: text })],
      );
      if (
        this.session.state === "CAPACITY_BLOCKED" &&
        pendingHardLimit(this.store, this.sessionID)
      )
        this.capacityAttemptKey = this.pressureKey();
      if (failed) this.notifyFailure("model:" + failed.logical_key, text);
      return;
    } finally {
      this.agent = undefined;
    }
  }
}

export function recordInputMessages(
  this: MainLoopContext,
  batch: Input[],
  loopID: string,
) {
  const scope = {
    session_id: this.sessionID,
    task_id: null,
    execution_id: null,
  };
  const context = this.store.get<Context>(
    "Context",
    this.session.last_context_id!,
  );
  const claim = this.store.firstSequence("MainPromptSnapshot", loopID);
  if (
    !claim ||
    context.loop_id !== loopID ||
    context.protected_from_index === undefined ||
    JSON.stringify(context.input_ids) !== JSON.stringify(batch.map((i) => i.id))
  )
    throw Error("INPUT_CLAIM_MISMATCH");
  // Only a prefix of this claim's input events can have been persisted.
  // A foreign ID in an occupied slot is a conflict, never a missing event.
  const recorded = this.store.projectionFrames
    .slice(claim - 1)
    .flatMap((frame) => frame.log_records)
    .filter(
      (e) =>
        e.event_type === "main.message" &&
        e.scope.session_id === this.sessionID,
    );
  const ids = batch.map((input) => stableID("main.input.message:" + input.id));
  const first = context.protected_from_index + 1;
  for (const [index, eventID] of ids.entries()) {
    const previous = this.store.eventById(eventID);
    if (
      previous?.event_id !== recorded[index]?.event_id ||
      (previous &&
        (previous.actor !== "MAIN" ||
          previous.scope.task_id !== null ||
          previous.scope.execution_id !== null ||
          previous.payload.sha256 !==
            context.messages[first + index].content.sha256))
    )
      throw Error("INPUT_EVENT_MISMATCH");
    if (previous) this.store.bytes(previous.payload);
  }
  // Validate every occupied slot before repairing the missing suffix.
  for (let index = recorded.length; index < ids.length; index++) {
    // Reuse the exact checked occurrence. Regenerating an attachment here
    // would bind it to a later journal boundary than its checkpoint.
    const message = this.store.read<AgentMessage>(
      context.messages[first + index].content,
    );
    const event = this.store.event("main.message", message, scope, "MAIN");
    event.event_id = ids[index];
    this.store.commit([], [event]);
  }
}

export function finish(this: MainLoopContext, batch: Input[]) {
  if (pendingHardLimit(this.store, this.sessionID))
    throw Error("CONTEXT_HARD_LIMIT_NOT_REVALIDATED");
  const changes: Stored[] = batch.map((i) =>
    revise(this.store.get<Input>("Input", i.id), { state: "HANDLED" }),
  );
  for (const i of batch)
    if (i.feedback_id) {
      const f = this.store.get<Feedback>("Feedback", i.feedback_id);
      changes.push(revise(f, { state: "HANDLED" }));
    }
  const s = this.session;
  changes.push(
    revise(s, {
      state: "IDLE",
      active_loop_id: null,
      claimed_input_ids: [],
      recovery_error: null,
    }),
  );
  const cs = this.store.get<Consciousness>("Consciousness", s.consciousness_id);
  if (s.last_context_id) {
    const c = this.store.get<Context>("Context", s.last_context_id);
    changes.push(revise(cs, { pending_raw_refs: [c.raw_context] }));
  }
  this.store.commit(changes, [
    this.store.event(
      "input.handled",
      { inputs: batch.map((i) => i.id) },
      { session_id: this.sessionID, task_id: null, execution_id: null },
    ),
  ]);
}
