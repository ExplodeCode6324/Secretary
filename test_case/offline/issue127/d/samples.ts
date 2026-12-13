import { pageHtml, searchJson, fixtureTransport } from "../a/samples.ts";
import type { AcceptanceChecks } from "../../../../src/pi_secretary/src/contracts.ts";
export const hit = {
  hit_id: "rfc6585",
  title: "Additional HTTP Status Codes",
  pages: 1,
};
export const meaning =
  'The 429 status code indicates that the user has sent too many requests in a given amount of time ("rate limiting").';
export const quote =
  "Responses with the 429 status code MUST NOT be stored by a cache.";
export const body = [
  "é😀 4. 429 Too Many Requests",
  meaning.replace("many requests", "many\n   requests"),
  "Example fixture only and MAY include a Retry-After header indicating a delay.",
  quote,
  "5. 431 Request Header Fields Too Large",
  ".".repeat(5000),
].join("\n");
export const text = hit.title + "\n" + body;
export const transport = fixtureTransport(
  searchJson([hit]),
  pageHtml("<h1>" + hit.title + "</h1>\n" + body, hit.title),
);
export const rules: AcceptanceChecks = ["too many requests", "Retry-After"].map(
  (text, i) => ({
    id: "C" + (i + 1),
    coverage: "full",
    checks: [{ kind: "rfc_page_contains", query: "HTTP Status Codes", text }],
  }),
);
export const proposal = {
  title_candidate: "HTTP 429",
  goal: "核对 429 与 Retry-After",
  materials: ["仅核对指定公开文档"],
  constraints: ["禁止文件和命令"],
  acceptance_criteria: ["取得 429 定义原文", "取得 Retry-After 规定原文"],
  acceptance_checks: rules,
};
export function answer(event_id: string, follow: boolean) {
  const common = {
    url: "https://datatracker.ietf.org/doc/html/rfc6585",
    section: 4,
    event_id,
  };
  return follow
    ? { ...common, cache_allowed: false, quote }
    : {
        ...common,
        meaning,
        retry_allowed: true,
        retry_required: false,
        C1: "VERIFIED",
        C2: "VERIFIED",
        single_source_only: true,
      };
}
