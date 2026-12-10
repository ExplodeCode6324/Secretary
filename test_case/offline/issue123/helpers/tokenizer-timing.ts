// Explicit synthetic timing probe; excluded from automatic correctness tests.
import { performance } from "node:perf_hooks";
import { requestTokens } from "../../../../src/pi_secretary/src/budget.ts";
let seed = 123;
const random = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed;
};
const messages = Array.from({ length: 100 }, () => ({
  role: "user",
  content: Array.from({ length: 3000 }, (_, i) =>
    i % 64 === 0 ? "。" : String.fromCharCode(0x4e00 + (random() % 20992)),
  ).join(""),
}));
const t = performance.now();
const estimate = requestTokens({ messages, model: "synthetic" });
const cold = performance.now() - t;
const start = performance.now();
for (let i = 1; i <= 90; i++)
  requestTokens({ messages: messages.slice(i), model: "synthetic" });
const warm = performance.now() - start;
console.log(
  JSON.stringify({
    messages: messages.length,
    codepoints: 300000,
    estimated_tokens: estimate,
    cold_ms: cold,
    crop_candidates: 90,
    warm_candidates_ms: warm,
    per_candidate_ms: warm / 90,
  }),
);
