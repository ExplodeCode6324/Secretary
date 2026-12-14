import {
  abandonmentID,
  prepareAbandonment,
  type ModelCallAbandon,
} from "./model-recovery.ts";
import { validate } from "./api/protocol.ts";
import {
  prepareAlignmentRetry,
  type AlignmentRetry,
} from "./alignment-recovery.ts";
import type { Api, Model } from "@earendil-works/pi-ai";
import type {
  MaintenanceCycle,
  Consciousness,
  Input,
  Operation,
  MemoryExtractionJob,
  Session,
} from "./contracts.ts";
import {
  base,
  hash,
  revise,
  shapeDefinition,
  type Store,
  type Stored,
} from "./store.ts";
import { stableID } from "./execution-utils.ts";
import {
  verifyCycleSources,
  proposalsForCycle,
  withCyclePublication,
  type Disposition,
} from "./maintenance-cycle.ts";
import { adoptMaintenanceAuthority, memoryItems } from "./memory-state.ts";
import { migrateCommitments } from "./memory.ts";
import { typedMessageText } from "./attachment-form.ts";
import type { AgentMessage } from "./model.ts";
import {
  replanExtraction,
  repairHistoricalExtraction,
} from "./maintenance-repair.ts";
import { EXTRACTION_SYSTEM } from "./memory-extraction.ts";
import { retryNow } from "./model-retry.ts";

export type MaintenanceCommand = {
  cycle_id: string;
  expected_cycle_revision: number;
  expected_memory_revision: number;
  action:
    | "link_current"
    | "reject"
    | "defer"
    | "adopt_into_authority"
    | "replan"
    | "retry_merge"
    | "repair_source";
  proposal_id?: string;
  target_id?: string;
  target_revision?: number;
  authority_action?:
    | "create_item"
    | "create_commitment"
    | "adopt_constraint"
    | "retract_constraint"
    | "replace_constraint";
  value?: string;
  old_constraint?: string;
  source_quote: string;
  note: string;
  extraction_job_id?: string;
  expected_job_revision?: number;
  authorization_event_ids?: string[];
  authorization_quote?: string;
};
export type OwnerMaintenanceCommand =
  MaintenanceCommand | AlignmentRetry | ModelCallAbandon;
export type MaintenancePrincipal =
  { kind: "local-owner"; owner_id: string } | { kind: "main"; loop_id: string };
function authorize(
  store: Store,
  sessionID: string,
  principal: MaintenancePrincipal,
  command: OwnerMaintenanceCommand,
) {
  if (principal.kind === "local-owner") {
    const identity =
      store.all<import("./contracts.ts").CoreIdentity>("CoreIdentity")[0];
    if (
      !identity ||
      identity.owner_id !== principal.owner_id ||
      (command.action === "abandon_model_call" &&
        command.data_domain_id !== identity.owner_id)
    )
      throw Error("MAINTENANCE_OWNER_REQUIRED");
    return;
  }
  if (
    command.action === "retry_alignment" ||
    command.action === "abandon_model_call" ||
    ["replan", "retry_merge", "repair_source"].includes(command.action)
  )
    throw Error("MAINTENANCE_OWNER_REQUIRED");
  const ids = command.authorization_event_ids ?? [];
  if (!ids.length || ids.length > 20 || !command.authorization_quote?.trim())
    throw Error("MAINTENANCE_CURRENT_MASTER_REQUIRED");
  const inputs = store
    .indexed<Input>("Input", "loop_id", [principal.loop_id])
    .filter(
      (i) =>
        i.session_id === sessionID &&
        i.producer === "MASTER" &&
        i.state === "CLAIMED" &&
        !i.failure_action,
    );
  const texts: string[] = [];
  for (const id of ids) {
    const e = store.eventById(id),
      input = inputs.find((i) =>
        store.inputAcceptedEventIDs(i.id).includes(id),
      );
    if (
      !e ||
      e.event_type !== "input.accepted" ||
      e.actor !== "MASTER_UI" ||
      e.scope.session_id !== sessionID ||
      !input
    )
      throw Error("MAINTENANCE_CURRENT_MASTER_REQUIRED");
    texts.push(store.bytes(input.payload).toString());
  }
  // Main cannot turn a general instruction into permission to discard/adopt a
  // historical proposal: the current Master text identifies this exact choice.
  if (
    !texts.some((t) => t.includes(command.authorization_quote!)) ||
    !command.authorization_quote.includes(command.proposal_id ?? "\0") ||
    !command.authorization_quote.includes(command.action)
  )
    throw Error("MAINTENANCE_SPECIFIC_MASTER_CHOICE_REQUIRED");
  for (const choice of [
    command.authority_action,
    command.target_id,
    command.value,
    command.old_constraint,
  ])
    if (choice && !command.authorization_quote.includes(choice))
      throw Error("MAINTENANCE_SPECIFIC_MASTER_CHOICE_REQUIRED");
}
export function maintenanceControl(
  store: Store,
  model: Model<Api>,
  sessionID: string,
  principal: MaintenancePrincipal,
  operationKey: string,
  command: OwnerMaintenanceCommand,
) {
  if (command.action === "retry_alignment")
    validate("AlignmentRetryCommand", { ...command, request_id: operationKey });
  else if (command.action === "abandon_model_call")
    validate("ModelCallAbandonCommand", {
      ...command,
      request_id: operationKey,
    });
  else shapeDefinition("MaintenanceControlArguments", command);
  authorize(store, sessionID, principal, command);
  const abandon = command.action === "abandon_model_call";
  const parameters = {
    sessionID,
    principal,
    command,
    ...(abandon ? { operationKey } : {}),
  };
  const operationID = abandon
      ? abandonmentID(command.call_id)
      : stableID("maintenance-control:" + operationKey),
    digest = hash(JSON.stringify(parameters));
  const prior = store.find<Operation>("Operation", operationID);
  if (prior) {
    if (prior.action.parameters_hash !== digest || !prior.receipt)
      throw Error("MAINTENANCE_REQUEST_CONFLICT");
    return store.read(prior.receipt);
  }
  function operation(
    resource: string,
    revision: number,
    result: unknown,
  ): Operation {
    return {
      schema_version: 1,
      record_type: "Operation",
      ...base(operationID),
      scope: { session_id: sessionID, task_id: null, execution_id: null },
      state: "SUCCEEDED",
      action: {
        action: "memory.maintenance.control",
        resource,
        parameters_ref: store.put(parameters),
        parameters_hash: digest,
        expected_resource_revision: String(revision),
        intent_id: operationID,
      },
      authorization_id: null,
      rule_id: null,
      rule_revision: null,
      owner_epoch: store.epoch,
      attempt_id: null,
      retry_of: null,
      receipt: store.put(result),
      effect: "APPLIED",
      error: null,
    };
  }
  if (command.action === "abandon_model_call") {
    const { call, frame } = prepareAbandonment(store, sessionID, command);
    const result = {
      operation_id: operationID,
      action: command.action,
      call_id: call.id,
      call_revision: call.revision,
      loop_id: command.loop_id,
      request_sha256: call.request.sha256,
      acknowledge_unresolved_debit: command.acknowledge_unresolved_debit,
    };
    const decision = store.event(
      "model.call_abandoned",
      { ...result, parameters_hash: digest },
      call.scope,
      "MASTER_UI",
    );
    const receipt = { ...result, decision_event_id: decision.event_id };
    store.commit(
      [...frame, operation(call.id, command.expected_call_revision, receipt)],
      [decision],
    );
    return receipt;
  }
  if (command.action === "retry_alignment") {
    const { frame, evidence } = prepareAlignmentRetry(
      store,
      sessionID,
      command,
    );
    const result = {
      operation_id: operationID,
      action: command.action,
      job_id: command.alignment_job_id,
      call_id: "call_id" in command ? command.call_id : null,
      replaced_by: frame[1]?.id ?? null,
      ...("mode" in command && command.mode === "reconcile_interruption"
        ? { acknowledge_unresolved_debit: command.acknowledge_unresolved_debit }
        : {}),
      evidence,
    };
    const decision = store.event(
      "memory.alignment.reconciled",
      { ...result, parameters_hash: digest },
      { session_id: sessionID, task_id: null, execution_id: null },
      "MASTER_UI",
    );
    const receipt = { ...result, decision_event_id: decision.event_id };
    store.commit(
      [
        ...frame,
        operation(result.job_id, command.expected_job_revision, receipt),
      ],
      [decision],
    );
    return receipt;
  }
  const cycle = store.get<MaintenanceCycle>(
    "MaintenanceCycle",
    command.cycle_id,
  );
  const session = store.get<Session>("Session", sessionID),
    cs = store.get<Consciousness>("Consciousness", session.consciousness_id);
  if (
    cycle.session_id !== sessionID ||
    cycle.revision !== command.expected_cycle_revision ||
    cs.revision !== command.expected_memory_revision ||
    ["COMPLETE", "SUPERSEDED"].includes(cycle.state)
  )
    throw Error("MAINTENANCE_REVISION_CONFLICT");
  const manifest = verifyCycleSources(
    store,
    cycle,
    command.action !== "repair_source",
  );
  const decision = store.event(
    "memory.maintenance.decided",
    {
      operation_id: operationID,
      cycle_id: cycle.id,
      proposal_id: command.proposal_id ?? null,
      action: command.action,
      parameters_hash: digest,
    },
    { session_id: sessionID, task_id: null, execution_id: null },
    "MASTER_UI",
  );
  const records: Stored[] = [];
  let targetID = command.target_id,
    targetRevision: number | undefined,
    tombstone: string | null = null,
    resolved = true;
  if (
    command.action === "replan" ||
    command.action === "retry_merge" ||
    command.action === "repair_source"
  ) {
    const job = store.get<MemoryExtractionJob>(
      "MemoryExtractionJob",
      command.extraction_job_id!,
    );
    if (
      job.session_id !== sessionID ||
      job.revision !== command.expected_job_revision ||
      (command.action !== "repair_source" &&
        !cycle.extraction_job_ids.includes(job.id))
    )
      throw Error("MAINTENANCE_JOB_CONFLICT");
    if (command.action === "repair_source")
      records.push(...repairHistoricalExtraction(store, job, cycle));
    else if (command.action === "replan")
      records.push(
        replanExtraction(
          store,
          job,
          model,
          EXTRACTION_SYSTEM,
          migrateCommitments(cs),
        ),
      );
    else {
      if (job.state !== "SUCCEEDED" || job.merged || !job.merge_error)
        throw Error("MAINTENANCE_MERGE_RETRY_NOT_APPLICABLE");
      records.push(
        revise(job, {
          merge_next_attempt_at: new Date(retryNow(store)).toISOString(),
          merge_attempts: 0,
        }),
      );
    }
  } else {
    const proposal = proposalsForCycle(store, cycle).find(
      (p) => p.id === command.proposal_id,
    );
    if (!proposal) throw Error("MAINTENANCE_PROPOSAL_NOT_FOUND");
    const originals = manifest.sources
      .map((s) => store.read<AgentMessage>(s.message_ref))
      .map((m) => typedMessageText(store, m))
      .filter((s): s is string => !!s);
    if (
      !command.source_quote.trim() ||
      !originals.some((t) => t.includes(command.source_quote))
    )
      throw Error("MAINTENANCE_ORIGINAL_SOURCE_REQUIRED");
    if (
      proposal.kind === "commitment" &&
      !command.source_quote.includes(proposal.quote!)
    )
      throw Error("MAINTENANCE_PROPOSAL_SOURCE_MISMATCH");
    const old = store.read<Record<string, Disposition>>(cycle.dispositions_ref);
    if (
      old[proposal.id] &&
      old[proposal.id].action !== "defer" &&
      old[proposal.id].resolved !== false
    )
      throw Error("MAINTENANCE_PROPOSAL_ALREADY_DISPOSED");
    if (command.action === "link_current") {
      const target =
        proposal.kind === "item"
          ? memoryItems(store, cs).find((i) => i.item_id === targetID)
          : migrateCommitments(cs).find((c) => c.id === targetID);
      if (!target || (target.revision ?? 1) !== command.target_revision)
        throw Error("MEMORY_TARGET_CONFLICT");
      if (
        "constraints" in target
          ? !proposal.item ||
            proposal.item.constraints.some(
              (c) => !target.constraints.includes(c),
            ) ||
            (proposal.item.item_id !== target.item_id &&
              proposal.item.summary !== target.summary)
          : target.text !== proposal.quote
      )
        throw Error("MAINTENANCE_LINK_MISMATCH");
      targetRevision = target.revision ?? 1;
    } else if (command.action === "adopt_into_authority") {
      const action = command.authority_action;
      if (
        !action ||
        (proposal.kind === "commitment") !== (action === "create_commitment")
      )
        throw Error("MAINTENANCE_AUTHORITY_ACTION_MISMATCH");
      const create = action === "create_item" || action === "create_commitment";
      targetID = create ? stableID(operationID + ":target") : command.target_id;
      if (!targetID || (!create && proposal.item?.item_id !== targetID))
        throw Error("MAINTENANCE_TARGET_MISMATCH");
      const adopted = adoptMaintenanceAuthority(store, cs, {
        action,
        target_id: targetID,
        target_revision: command.target_revision ?? 0,
        value: action === "create_commitment" ? proposal.quote : command.value,
        old_constraint: command.old_constraint,
        source_quote: command.source_quote,
        source_refs: manifest.sources
          .filter((s) =>
            typedMessageText(
              store,
              store.read<AgentMessage>(s.message_ref),
            )?.includes(command.source_quote),
          )
          .map((s) => s.message_ref),
        source_event_ids: manifest.sources
          .filter((s) =>
            typedMessageText(
              store,
              store.read<AgentMessage>(s.message_ref),
            )?.includes(command.source_quote),
          )
          .map((s) => s.id)
          .filter((id) => !!store.eventById(id)),
        source_end: cycle.source_end_sequence,
        cycle_id: cycle.id,
        decision_event_id: decision.event_id,
        operation_id: operationID,
        proposal_item: proposal.item,
      });
      records.push(...adopted.records, revise(cs, adopted.patch));
      targetRevision = adopted.target_revision;
      if (proposal.item && !create) {
        const target = adopted.records.find((r) => r.id === targetID)?.item;
        resolved =
          !!target &&
          proposal.item.constraints.every(
            (c) =>
              target.constraints.includes(c) ||
              (["retract_constraint", "replace_constraint"].includes(action) &&
                c === command.old_constraint),
          );
      }
      tombstone = ["retract_constraint", "replace_constraint"].includes(action)
        ? (command.old_constraint ?? null)
        : null;
    }
    const dispositions = {
      ...old,
      [proposal.id]: {
        action: command.action,
        resolved: command.action !== "defer" && resolved,
        operation_id: operationID,
        source_quote: command.source_quote,
        note: command.note,
        ...(targetID
          ? { target_id: targetID, target_revision: targetRevision }
          : {}),
      } satisfies Disposition,
    };
    records.push(revise(cycle, { dispositions_ref: store.put(dispositions) }));
  }
  const result = {
    operation_id: operationID,
    cycle_id: cycle.id,
    proposal_id: command.proposal_id ?? null,
    action: command.action,
    target_id: targetID ?? null,
    target_revision: targetRevision ?? null,
    decision_event_id: decision.event_id,
    retracted_constraint: tombstone,
  };
  store.commit(
    withCyclePublication(store, [
      ...records,
      operation(cycle.id, command.expected_cycle_revision, result),
    ]),
    [decision],
  );
  return result;
}
