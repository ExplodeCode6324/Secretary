import type { Store } from "./store.ts";
import type { BudgetRole } from "./budget.ts";
import type { ObjectRef, Scope } from "./contracts.ts";
import type { RequestEvidence } from "./request-evidence.ts";
type Previous = {
  call_id: string;
  role?: BudgetRole;
  evidence?: RequestEvidence;
  payload_ref?: ObjectRef;
};
const indexes = new WeakMap<
  Store,
  { length: number; last: Map<string, ObjectRef> }
>();
const key = (scope: Scope, role: string) =>
  JSON.stringify([scope.session_id, scope.execution_id, role]);
/** Metadata-only lazy projection; one read per newly committed payload event. */
export function previousRequestEvidence(
  store: Store,
  scope: Scope,
  role: BudgetRole,
) {
  let index = indexes.get(store);
  if (!index) indexes.set(store, (index = { length: 0, last: new Map() }));
  const events = store.events("model.payload");
  while (index.length < events.length) {
    const event = events[index.length];
    const p = store.read<Previous>(event.payload);
    if (p.role) index.last.set(key(event.scope, p.role), event.payload);
    index.length++;
  }
  const ref = index.last.get(key(scope, role));
  return ref ? store.read<Previous>(ref) : undefined;
}
