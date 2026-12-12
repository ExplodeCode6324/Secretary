import test from "node:test";
import assert from "node:assert/strict";
import { searchQuery } from "../../../src/pi_secretary/src/memory-search.ts";
import { publicSearchOptions } from "../../online/benchmark/public-reader.ts";

const at = "2026-01-01T00:00:00.000Z";
test("public component routes Log options and explicitly refuses World/cursor capabilities", () => {
  assert.deepEqual(
    publicSearchOptions({ query: "x", source: "log", history: false }, at),
    {
      query: "x",
      to: "2026-01-01T00:00:00.001Z",
    },
  );
  for (const args of [
    { source: "both" },
    { source: "world" },
    { history: true },
    { kinds: ["fact"] },
    { subject: "x" },
    { predicate: "x" },
    { topic: "x" },
    { world_cursor: "x" },
    { log_cursor: "x" },
    { cursor: "x" },
  ])
    assert.throws(
      () => publicSearchOptions({ query: "x", ...args }, at),
      /PUBLIC_(WORLD|CURSOR)_UNSUPPORTED/,
    );
  assert.throws(
    () => publicSearchOptions({ query: "x", to: "2027-01-01T00:00:00Z" }, at),
    /PUBLIC_FUTURE_QUERY/,
  );
  assert.throws(
    () =>
      searchQuery(
        "component",
        publicSearchOptions({ query: "x", unknown: true }, at),
      ),
    /UNSUPPORTED_SEARCH_FILTER/,
  );
});
