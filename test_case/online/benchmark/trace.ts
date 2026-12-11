import { AsyncLocalStorage } from "node:async_hooks";
import { performance } from "node:perf_hooks";

/** Only fixed controller labels belong here, never paths, SQL or error payloads. */
export type TraceEvent = {
  phase: string;
  status: "enter" | "leave" | "error" | "abort";
  elapsed_ms: number;
  duration_ms: number;
  budget_ms: number | null;
  last_completed: string | null;
  after_timeout: boolean;
};
export type TraceOptions = {
  signal?: AbortSignal;
  budget_ms?: number;
  trace?: (event: TraceEvent) => void;
};
type Span = { phase: string; start: number; budget: number | null };
class Trace {
  readonly started = performance.now();
  readonly active: Span[] = [];
  last: string | null = null;
  constructor(readonly options: TraceOptions) {}
  emit(span: Span, status: TraceEvent["status"]) {
    const now = performance.now();
    // Observability must not turn a successfully allocated resource into a
    // rejected return value before the owner can register it for cleanup.
    try {
      this.options.trace?.({
        phase: span.phase,
        status,
        elapsed_ms: Math.round(now - this.started),
        duration_ms: Math.round(now - span.start),
        budget_ms: span.budget,
        last_completed: this.last,
        after_timeout: this.options.signal?.aborted ?? false,
      });
    } catch {
      /* A broken diagnostic sink cannot change lifecycle semantics. */
    }
  }
  begin(phase: string, budget: number | null) {
    const span = { phase, start: performance.now(), budget };
    this.active.push(span);
    this.emit(span, "enter");
    return (status: "leave" | "error") => {
      this.active.splice(this.active.indexOf(span), 1);
      if (status === "leave") this.last = phase;
      this.emit(span, status);
    };
  }
  abort = () => {
    this.emit(
      this.active.at(-1) ?? {
        phase: "self-check",
        start: this.started,
        budget: this.options.budget_ms ?? null,
      },
      "abort",
    );
  };
}
const context = new AsyncLocalStorage<Trace>();
export function traceSnapshot() {
  const trace = context.getStore();
  if (!trace) return null;
  return {
    phase: trace.active.at(-1)?.phase ?? null,
    last_completed: trace.last,
    elapsed_ms: Math.round(performance.now() - trace.started),
    after_timeout: trace.options.signal?.aborted ?? false,
  };
}

export async function withTrace<T>(
  options: TraceOptions,
  fn: () => Promise<T>,
) {
  if (!options.trace) return fn();
  const trace = new Trace(options);
  options.signal?.addEventListener("abort", trace.abort, { once: true });
  try {
    return await context.run(trace, () =>
      traced("self-check", fn, options.budget_ms),
    );
  } finally {
    options.signal?.removeEventListener("abort", trace.abort);
  }
}
export function traced<T>(
  phase: string,
  fn: () => Promise<T>,
  budget?: number,
): Promise<T> {
  const trace = context.getStore();
  if (!trace) return fn();
  const end = trace.begin(phase, budget ?? null);
  return (async () => {
    try {
      const result = await fn();
      end("leave");
      return result;
    } catch (error) {
      end("error");
      throw error;
    }
  })();
}
export function tracedSync<T>(phase: string, fn: () => T, budget?: number): T {
  const trace = context.getStore();
  if (!trace) return fn();
  const end = trace.begin(phase, budget ?? null);
  try {
    const result = fn();
    end("leave");
    return result;
  } catch (error) {
    end("error");
    throw error;
  }
}
