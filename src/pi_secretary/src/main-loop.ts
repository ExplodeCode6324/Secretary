import { projectContext } from "./context-projection.ts";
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
  attachmentForm,
  projectAttachmentResidency,
} from "./attachment-form.ts";
import { assertRequestBudget } from "./budget.ts";
import { contentText } from "@earendil-works/pi-ai";
import { budgetConfig, requestBudget } from "./budget.ts";
import { saveContext } from "./context.ts";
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
import {
  BASE_SYSTEM,
  FAILURE_SYSTEM,
  composeInstructions,
  getInstructions,
} from "./instructions.ts";
import { result } from "./main-tool-result.ts";
import { Agent, type AgentMessage } from "./model.ts";
import { base, hash, id, now, revise, type Stored } from "./store.ts";
import { durableStream } from "./transport.ts";
import type { RequestBaseline } from "./request-fingerprint.ts";
import { wakeupArguments } from "./wakeups.ts";
import { recoveredWorldProposal } from "./world-memory.ts";

type MainLoopContext = Pick<
  HostContext,
  | "accept"
  | "active"
  | "agent"
  | "closing"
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

export function drain(this: MainLoopContext) {
  if (this.settingsBlocked()) return this.active ?? Promise.resolve();
  if (["RECOVERY_BLOCKED", "CAPACITY_BLOCKED"].includes(this.session.state))
    return Promise.resolve();
  if (this.active) return this.active;
  this.active = (async () => {
    await this.maintenance;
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
    if (this.memoryDue()) await this.maintain();
    let s = this.session;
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
      if (!snapshot) {
        const legacyMessages =
          recovering && savedContext?.loop_id === loopID
            ? this.store.read<AgentMessage[]>(savedContext.raw_context)
            : [];
        const legacySystem = legacyMessages.find((m) => m.role === "system");
        const settings = getInstructions(this.store);
        let assembled = await assembleMainRequest(
          this.store,
          settings.content,
          this.scheduler.scopes.promptContext(),
          legacySystem
            ? ""
            : batch
                .map((i) => this.store.bytes(i.payload).toString())
                .join("\n"),
          batch.some((i) => !!i.failure_action),
          legacySystem ? undefined : this.world?.memorySearch,
          JSON.stringify(this.history()),
          batch.flatMap((i) => this.store.inputAcceptedEventIDs(i.id)),
        );
        const systemMessage =
          legacySystem ??
          new Agent({
            streamFn: this.stream,
            initialState: {
              model: this.model,
              systemPrompt: assembled.system,
              tools: this.tools(loopID, batch),
            },
          }).state.messages[0];
        if (systemMessage.role !== "system")
          throw Error("SYSTEM_MESSAGE_MISSING");
        if (!legacySystem)
          assembled = boundMainRecall(assembled, (turn) => {
            const budget = requestBudget(this.model, [
              systemMessage,
              ...this.history().filter((m) => m.role !== "system"),
              ...batch.map((i) => inputMessage(this.store, i)),
              turnContextMessage(this.sessionID, loopID, turn),
            ]);
            return budget.estimated_tokens + 512 <= budget.usable_input_tokens;
          });
        const turnMessage = legacySystem
          ? undefined
          : turnContextMessage(
              this.sessionID,
              loopID,
              assembled.turnContext +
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
        snapshot = {
          schema_version: 1,
          record_type: "MainPromptSnapshot",
          ...base(loopID),
          session_id: this.sessionID,
          settings_application_id:
            this.store.get<Consciousness>("Consciousness", s.consciousness_id)
              .settings_application_id ?? null,
          base_prompt_version: legacySystem ? "legacy" : hash(BASE_SYSTEM),
          instructions_revision: legacySystem ? 0 : settings.revision,
          system_prompt_hash: hash(contentText(systemMessage.content)),
          system_message: this.store.put(systemMessage),
          ...(turnMessage
            ? {
                turn_context_message: this.store.put(turnMessage),
                turn_context_hash: hash(contentText(turnMessage.content)),
              }
            : {}),
          ...(!legacySystem
            ? { recall_ref: this.store.put(assembled.recall) }
            : {}),
        };
        newSnapshots.push(snapshot);
      }
      this.store.commit([
        ...newSnapshots,
        ...batch.map((i) => revise(i, { state: "CLAIMED", loop_id: loopID })),
        revise(s, {
          state: "RUNNING",
          active_loop_id: loopID,
          claimed_input_ids: batch.map((i) => i.id),
        }),
      ]);
      const savedForLoop = this.session.last_context_id
        ? this.store.get<Context>("Context", this.session.last_context_id)
            .loop_id === loopID
        : false;
      const replaying = recovering && savedForLoop;
      let messages = replaying
        ? this.store.read<AgentMessage[]>(
            this.store.get<Context>("Context", this.session.last_context_id!)
              .raw_context,
          )
        : projectAttachmentResidency(
            this.store,
            this.history(),
            savedContext?.loop_id,
          );
      const systemMessage = this.store.read<AgentMessage>(
        snapshot.system_message,
      );
      if (
        systemMessage.role !== "system" ||
        hash(contentText(systemMessage.content)) !== snapshot.system_prompt_hash
      )
        throw Error("PROMPT_SNAPSHOT_CORRUPT");
      const turnMessage = snapshot.turn_context_message
        ? this.store.read<AgentMessage>(snapshot.turn_context_message)
        : undefined;
      if (turnMessage && !isVerifiedTurnContextMessage(this.store, turnMessage))
        throw Error("PROMPT_SNAPSHOT_CORRUPT");
      if (
        replaying &&
        turnMessage &&
        messages.filter(
          (m) =>
            isVerifiedTurnContextMessage(this.store, m) &&
            m.secretary_turn_context.loop_id === loopID,
        ).length !== 1
      )
        throw Error("PROMPT_CHECKPOINT_MISMATCH");
      if (!replaying)
        messages = [
          systemMessage,
          ...messages.filter((m) => m.role !== "system"),
        ];
      else if (
        messages[0]?.role !== "system" ||
        hash(contentText(messages[0].content)) !== snapshot.system_prompt_hash
      )
        throw Error("PROMPT_CHECKPOINT_MISMATCH");
      if (replaying) {
        const last = messages.at(-1);
        if (
          last?.role === "assistant" &&
          ["error", "aborted"].includes(last.stopReason)
        )
          messages = messages.slice(0, -1);
        messages = this.recoverTools(messages, loopID);
      }
      // Lock the boundary before adding either current inputs or host context.
      const protectedFromIndex = replaying
        ? (savedContext?.protected_from_index ?? 0)
        : messages.length;
      if (!replaying) {
        if (turnMessage) messages.push(turnMessage);
        messages.push(...batch.map((i) => inputMessage(this.store, i)));
      }
      let requestMemory =
        replaying && savedContext?.memory_snapshot_ref
          ? this.store.read<Consciousness>(savedContext.memory_snapshot_ref)
          : this.memory();
      const projectForRequest = (input: AgentMessage[]) =>
        projectContext({
          store: this.store,
          sessionID: this.sessionID,
          consciousness: requestMemory,
          messages: input,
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
      if (!replaying) {
        const c = saveContext(
          this.store,
          agent.state.messages,
          { session_id: this.sessionID, task_id: null, execution_id: null },
          "MAIN",
          this.model.id,
          loopID,
          this.model.contextWindow,
          {
            protectedFromIndex,
            memorySnapshotRef: this.store.put(requestMemory),
          },
        );
        this.store.commit([revise(this.session, { last_context_id: c.id })]);
      }
      // The checkpoint may have committed just before a process interruption.
      // Repair missing input events on replay before completing or sending a request.
      this.recordInputMessages(batch, loopID);
      this.agent = agent;
      agent.subscribe((event) => {
        if (event.type === "message_end") {
          const c = saveContext(
            this.store,
            agent.state.messages,
            { session_id: this.sessionID, task_id: null, execution_id: null },
            "MAIN",
            this.model.id,
            loopID,
            this.model.contextWindow,
            {
              protectedFromIndex,
              memorySnapshotRef: this.store.put(requestMemory),
            },
          );
          const messageEvent = this.store.event(
            "main.message",
            event.message.role === "assistant"
              ? { ...event.message, display_call_id: displayCallID }
              : event.message,
            { session_id: this.sessionID, task_id: null, execution_id: null },
            "MAIN",
          );
          this.store.commit(
            [revise(this.session, { last_context_id: c.id })],
            [
              messageEvent,
              ...deliveryEvent(
                this.store,
                messageEvent,
                event.message,
                batch,
                loopID,
                displayCallID,
              ),
            ],
          );
          if (event.message.role === "assistant") displayCallID = undefined;
        }
      });
      const prepare = async () => {
        const checkpoint = saveContext(
          this.store,
          agent.state.messages,
          { session_id: this.sessionID, task_id: null, execution_id: null },
          "MAIN",
          this.model.id,
          loopID,
          this.model.contextWindow,
          {
            protectedFromIndex,
            memorySnapshotRef: this.store.put(requestMemory),
          },
        );
        this.store.commit([
          revise(this.session, { last_context_id: checkpoint.id }),
        ]);
        let projected = projectForRequest(agent.state.messages);
        const beforeBudget = requestBudget(this.model, projected);
        if (
          beforeBudget.occupancy >= budgetConfig().normal &&
          // A recovered tool result must not opportunistically rewrite the
          // frozen request at the normal band. Forced pressure still gates fit.
          (!replaying || beforeBudget.occupancy >= budgetConfig().forced) &&
          protectedFromIndex > 0
        ) {
          this.store.commit(
            [],
            [
              this.store.event("context.maintenance_decision", {
                source_context_id: checkpoint.id,
                band:
                  beforeBudget.occupancy >= budgetConfig().forced
                    ? "FORCED"
                    : "NORMAL",
                budget: beforeBudget,
              }),
            ],
          );
          await this.maintain(true);
          await this.world?.memorySearch?.catchUp();
          this.crop(agent.state.messages, protectedFromIndex);
          const afterMaintenance = this.memory();
          // Current tool receipts already deliver semantic deltas. A pressure
          // check/crop alone must not replace this loop's frozen memory header.
          // Adopt a genuinely new summary, otherwise carry only exit mappings.
          requestMemory =
            afterMaintenance.last_job_id !== requestMemory.last_job_id ||
            afterMaintenance.settings_application_id !==
              requestMemory.settings_application_id
              ? afterMaintenance
              : {
                  ...requestMemory,
                  context_compaction: afterMaintenance.context_compaction,
                  input_projection_ref: afterMaintenance.input_projection_ref,
                };
          projected = projectForRequest(agent.state.messages);
        }
        if (batch.some((i) => i.attachments?.length))
          assertRequestBudget(this.model, projected, {
            tools: agent.state.tools,
          });
        return {
          context: { messages: [...projected], tools: agent.state.tools },
        };
      };
      agent.prepareRequest = prepare;
      if (
        batch.some((i) => i.attachments?.length) &&
        !messages.slice(protectedFromIndex).some((m) => m.role === "assistant")
      )
        await prepare();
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
  const firstCheckpoint = this.store.eventByPayloadKey("model.context", loopID);
  const legacy = this.store
    .eventsSince("main.message", firstCheckpoint?.sequence ?? Infinity)
    .filter((event) => event.scope.session_id === this.sessionID);
  const used = new Set<string>();
  for (const input of batch) {
    const eventID = stableID("main.input.message:" + input.id);
    const message = inputMessage(this.store, input);
    const previous = legacy.find((event) => {
      if (used.has(event.event_id)) return false;
      if (event.event_id === eventID) return true;
      // Pre-fix events used random IDs. Match each original occurrence once;
      // identical text in two Inputs must never collapse into a single source.
      const saved = this.store.read<AgentMessage>(event.payload);
      if (input.attachments?.length)
        return attachmentForm(this.store, saved)?.input.id === input.id;
      return (
        saved.role === "user" &&
        saved.timestamp === message.timestamp &&
        contentText(saved.content) === message.content
      );
    });
    if (previous) {
      used.add(previous.event_id);
      continue;
    }
    const event = this.store.event("main.message", message, scope, "MAIN");
    event.event_id = eventID;
    this.store.commit([], [event]);
  }
}

export function finish(this: MainLoopContext, batch: Input[]) {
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
