import type { ObjectRef, OperationLogRecord } from "./contracts.ts";
import type { Store, Stored } from "./store.ts";

// Use the same proof readers for publication and restart. Never delegate a
// mutable read to the current Store: even a later withdrawal or new Settings
// owner can change the set of admissible cuts at an earlier frame.
export function atPublication(store: Store, sequence: number): Store {
  const digest = store.journalDigestAt(sequence);
  const frames = store.projectionFrames.slice(0, sequence);
  const refs = new Map<string, Map<string, ObjectRef>>();
  const events = new Map<string, OperationLogRecord>();
  const logs: OperationLogRecord[] = [];
  for (const frame of frames) {
    for (const m of frame.mutations) {
      let byID = refs.get(m.object_type);
      if (!byID) refs.set(m.object_type, (byID = new Map()));
      byID.set(m.object_id, m.snapshot);
    }
    for (const e of frame.log_records) {
      events.set(e.event_id, e);
      logs.push(e);
    }
  }
  const records = new Map<ObjectRef, Stored>();
  function load<T extends Stored>(ref: ObjectRef) {
    if (!records.has(ref)) records.set(ref, store.read<Stored>(ref));
    return records.get(ref) as T;
  }
  function find<T extends Stored>(type: T["record_type"], id: string) {
    const ref = refs.get(type)?.get(id);
    return ref && load<T>(ref);
  }
  function all<T extends Stored>(type?: T["record_type"]) {
    if (!type) throw Error("CROP_UNBOUND_RECORD_TYPE");
    return [...(refs.get(type)?.values() ?? [])].map(load<T>);
  }
  function receiptSequence(key: string) {
    const at = store.receiptSequence(key);
    return at <= sequence ? at : Infinity;
  }
  // A read-only facade with no write, unbounded index or live fallback.
  // A new dependency that isn't explicitly supported must fail closed.
  const view: Partial<Store> = {
    dir: store.dir,
    sequence,
    digest,
    projectionFrames: frames,
    logs,
    eventSequence: logs.at(-1)?.sequence ?? 0,
    bytes: store.bytes.bind(store),
    read: store.read.bind(store),
    all,
    find,
    get<T extends Stored>(type: T["record_type"], id: string) {
      const result = find<T>(type, id);
      if (!result) throw Error("CROP_SOURCE_MISSING");
      return result;
    },
    indexed<T extends Stored>(
      type: T["record_type"],
      field: string,
      values: unknown[],
      exclude = false,
    ) {
      if (
        ![
          "session_id",
          "payload.sha256",
          "loop_id",
          "target_id",
          "state",
        ].includes(field)
      )
        throw Error("CROP_UNBOUND_INDEX");
      return all<T>(type).filter((record) => {
        const value = field
          .split(".")
          .reduce<unknown>(
            (v, k) => (v as Record<string, unknown>)?.[k],
            record,
          );
        return values.includes(value) !== exclude;
      });
    },
    firstSequence(type: string, id: string) {
      const first = store.firstSequence(type, id);
      return first <= sequence ? first : 0;
    },
    journalDigestAt(at: number) {
      if (at > sequence) throw Error("CROP_FUTURE_DIGEST");
      return store.journalDigestAt(at);
    },
    recordsAt<T extends Stored>(type: T["record_type"], at: number) {
      if (at > sequence) throw Error("CROP_FUTURE_RECORDS");
      return store.recordsAt<T>(type, at);
    },
    transactionForEvent(id: string) {
      if (!events.has(id)) throw Error("EVENT_NOT_COMMITTED");
      return store.transactionForEvent(id);
    },
    eventsSince: (type: string, after: number) =>
      logs.filter((e) => e.event_type === type && e.sequence > after),
    events: (type: string) => logs.filter((e) => e.event_type === type),
    eventById: (id: string) => events.get(id),
    inputAcceptedEventIDs: (id: string) =>
      store.inputAcceptedEventIDs(id).filter((key) => events.has(key)),
    receiptSequence,
    receipt<T>(key: string, hash: string, legacy?: string[]) {
      return receiptSequence(key) <= sequence
        ? store.receipt<T>(key, hash, legacy)
        : undefined;
    },
  };
  // Proof readers can depend on additional Store methods over time. A
  // missing binding is always a programming fault, never missing evidence.
  return new Proxy(view as Store, {
    get(target, key, receiver) {
      if (!Object.hasOwn(target, key))
        throw Error("CROP_UNBOUND_METHOD:" + String(key));
      return Reflect.get(target, key, receiver);
    },
  });
}
