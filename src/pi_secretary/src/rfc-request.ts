import { Type, type Static } from "typebox";
import type { TaskProposal } from "./contracts.ts";

export const rfcSearchTool = Type.Object({}, { additionalProperties: false });
export const rfcReadTool = Type.Object(
  {
    hit_id: Type.String({ pattern: "^rfc[1-9][0-9]{0,8}$" }),
    find: Type.Optional(
      Type.String({ minLength: 1, maxLength: 256, pattern: "\\S" }),
    ),
    offset: Type.Optional(Type.Integer({ minimum: 0, maximum: 524288 })),
    length: Type.Optional(Type.Integer({ minimum: 1, maximum: 4000 })),
  },
  { additionalProperties: false },
);
export type RfcReadArgs = Static<typeof rfcReadTool>;

export function rfcQuery(value: string) {
  if (
    typeof value !== "string" ||
    value.length > 80 ||
    !/^ *[A-Za-z][A-Za-z0-9 ]*$/.test(value)
  )
    throw Error("INVALID_RFC_QUERY");
  return value.trim().replace(/ +/g, " ");
}

export function rfcAnchor(value: string) {
  if (
    typeof value !== "string" ||
    [...value].length > 256 ||
    /[\p{Cs}\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(value)
  )
    throw Error("INVALID_RFC_ANCHOR");
  const text = value.replace(/\p{White_Space}+/gu, " ").replace(/^ | $/g, "");
  if (!text) throw Error("INVALID_RFC_ANCHOR");
  return text;
}

export function proposalRfcQuery(
  proposal: Pick<TaskProposal, "executor" | "acceptance_checks">,
) {
  let query: string | undefined;
  for (const group of proposal.acceptance_checks ?? []) {
    for (const check of group.checks) {
      if (check.kind !== "rfc_page_contains") continue;
      if (proposal.executor.kind !== "AGENT")
        throw Error("INVALID_RFC_EXECUTOR");
      const next = rfcQuery(check.query);
      if (query !== undefined && next !== query)
        throw Error("INVALID_RFC_QUERIES");
      query = next;
    }
  }
  return query;
}

const origin = "https://datatracker.ietf.org";
export function rfcSearch(value: string) {
  const query = rfcQuery(value);
  return {
    action: "rfc.search" as const,
    resource:
      origin +
      "/api/v1/doc/document/?title__icontains=" +
      encodeURIComponent(query) +
      "&type=rfc&limit=5",
    parameters: { query },
  };
}

export function rfcRead(value: string, hit_id: string) {
  if (typeof hit_id !== "string" || !/^rfc[1-9][0-9]{0,8}$/.test(hit_id))
    throw Error("INVALID_RFC_HIT");
  return {
    action: "rfc.read" as const,
    resource: origin + "/doc/html/" + hit_id,
    parameters: { hit_id, query: rfcQuery(value) },
  };
}
export type RfcRequest = ReturnType<typeof rfcSearch | typeof rfcRead>;
