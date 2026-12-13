import type { StreamFn } from "../../../../src/pi_secretary/src/model.ts";

// Exercise the transport's actual fetch hook. Never touch a provider.
export function refused(status: number, body?: string): StreamFn {
  return async (_m, _c, o) => {
    const original = globalThis.fetch;
    try {
      globalThis.fetch = async () => new Response(body ?? null, { status });
      await o!.fetch!("https://fixture.invalid");
    } finally {
      globalThis.fetch = original;
    }
    throw Error("HTTP " + status + (body ? " " + body : ""));
  };
}
