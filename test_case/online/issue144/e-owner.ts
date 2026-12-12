import assert from "node:assert/strict";
import type { Store } from "../../../src/pi_secretary/src/store.ts";
import type {
  CompactionJob,
  ModelCall,
  ObjectRef,
} from "../../../src/pi_secretary/src/contracts.ts";
import { digest } from "./workload.ts";
import type { Payload } from "./transport.ts";

export type EOwnerBinding = {
  version: 1;
  owner: string;
  session: string;
  currentDelta: string;
  frozenSupplement: ObjectRef;
  frozenPlanHash: string;
};

export function eOwnerBinding(
  store: Store,
  owner: CompactionJob,
  session: string,
  currentDelta: string,
): EOwnerBinding {
  assert(owner.supplement_ref && owner.progress_ref, "E_OWNER_NOT_FROZEN");
  return {
    version: 1,
    owner: owner.id,
    session,
    currentDelta,
    frozenSupplement: owner.supplement_ref,
    frozenPlanHash: digest(
      JSON.stringify(store.read<any>(owner.progress_ref).plan),
    ),
  };
}

export function assertEOwnerBinding(
  actual: EOwnerBinding,
  expected: EOwnerBinding,
) {
  assert.deepEqual(actual, expected, "E_TARGET_OWNER_BINDING_CHANGED");
}

// onPayload has already persisted the product request evidence. Never infer
// ownership from overlapping supplements, current-delta membership or ordering.
export function summaryRequestOwner(store: Store, payload: Payload) {
  const event = store.events("model.payload").at(-1);
  assert(event, "E_SUMMARY_REQUEST_EVIDENCE_MISSING");
  const evidence = store.read<any>(event.payload);
  assert.equal(evidence.role, "summary", "E_SUMMARY_REQUEST_ROLE_MISMATCH");
  assert.equal(
    digest(JSON.stringify(store.read(evidence.payload_ref))),
    digest(JSON.stringify(payload)),
    "E_SUMMARY_REQUEST_HASH_MISMATCH",
  );
  const call = store.get<ModelCall>("ModelCall", evidence.call_id);
  assert.equal(call.context_id, evidence.context_id);
  const context = store.get<any>("Context", call.context_id);
  return {
    owner: store.get<CompactionJob>("CompactionJob", context.loop_id),
    call: call.id,
    event: event.event_id,
  };
}

export function eOwnerWireKind(binding: EOwnerBinding, owner: string) {
  assert(binding.owner && owner, "E_TARGET_OWNER_REQUIRED");
  return owner === binding.owner
    ? "maintenance-original-wire"
    : "maintenance-later-owner-lineage";
}
