import { isUtf8 } from "node:buffer";
import { isDeepStrictEqual } from "node:util";
import type { ObjectRef } from "./contracts.ts";
import type { Store } from "./store.ts";
import {
  parseRfcPage,
  rfcExtractor,
  sliceRfcPage,
  type RfcHit,
  type RfcPage,
} from "./rfc-page.ts";
import { rfcRead, type RfcReadArgs, type RfcRequest } from "./rfc-request.ts";
import { rfcHttpError, rfcLimit, type RfcResponse } from "./rfc-transport.ts";

export type RfcSearchLink = { operation_id: string; hit: RfcHit };

export function parseRfcSearch(json: string, query: string) {
  const { meta, objects } = JSON.parse(json);
  const total: number = meta.total_count;
  if (
    meta.limit !== 5 ||
    meta.offset !== 0 ||
    meta.previous !== null ||
    !Number.isSafeInteger(total) ||
    total < 0 ||
    !Array.isArray(objects) ||
    objects.length !== Math.min(total, 5) ||
    (total > 5
      ? typeof meta.next !== "string" || !meta.next
      : meta.next !== null)
  )
    throw Error("INVALID_RFC_SEARCH");
  const hits: RfcHit[] = [];
  for (const item of objects) {
    const { name, title, rfc, rfc_number, type, pages } = item;
    rfcRead(query, name);
    if (
      type !== "/api/v1/name/doctypename/rfc/" ||
      !Number.isSafeInteger(rfc_number) ||
      rfc !== String(rfc_number) ||
      name !== "rfc" + rfc ||
      item.resource_uri !== "/api/v1/doc/document/" + name + "/" ||
      !Number.isSafeInteger(pages) ||
      pages < 1 ||
      typeof title !== "string" ||
      title.length > 512 ||
      /[\p{Cc}\p{Cs}]/u.test(title) ||
      !title.toLowerCase().includes(query.toLowerCase()) ||
      hits.some((hit) => hit.hit_id === name)
    )
      throw Error("INVALID_RFC_HIT");
    hits.push({ hit_id: name, title, pages });
  }
  return { hits, total_count: total, more: total > hits.length };
}

type Failure =
  | NonNullable<RfcResponse["error"] | ReturnType<typeof rfcHttpError>>
  | "INVALID_UTF8"
  | "INVALID_SEARCH"
  | "INVALID_PAGE";
type Result =
  | { status: Failure }
  | { status: "OK" | "NO_HITS"; search: ReturnType<typeof parseRfcSearch> }
  | { status: "OK"; extractor: typeof rfcExtractor; text_ref: ObjectRef };

export type RfcReceipt = Omit<RfcResponse, "raw" | "error"> & {
  source: "EXTERNAL";
  provider: "ietf-datatracker-v1";
  action: RfcRequest["action"];
  query: string;
  url: string;
  raw_ref: ObjectRef;
  truncated: boolean;
  hit_id?: string;
  search_operation_id?: string;
} & Result;

export function rfcSuccess(receipt: RfcReceipt) {
  return receipt.status === "OK" || receipt.status === "NO_HITS";
}

function decode(
  request: RfcRequest,
  response: RfcResponse,
  link?: RfcSearchLink,
) {
  const { raw, error } = response;
  const failure = error ?? rfcHttpError(request, response);
  if (failure) return { status: failure } as const;
  if (!isUtf8(raw)) return { status: "INVALID_UTF8" as const };
  try {
    if (request.action === "rfc.search") {
      const search = parseRfcSearch(raw.toString(), request.parameters.query);
      return {
        status: search.hits.length ? ("OK" as const) : ("NO_HITS" as const),
        search,
      };
    }
    return {
      status: "OK" as const,
      page: parseRfcPage(raw.toString(), link!.hit),
    };
  } catch {
    return {
      status:
        request.action === "rfc.search"
          ? ("INVALID_SEARCH" as const)
          : ("INVALID_PAGE" as const),
    };
  }
}

function binding(request: RfcRequest, link?: RfcSearchLink) {
  const base = {
    source: "EXTERNAL" as const,
    provider: "ietf-datatracker-v1" as const,
    action: request.action,
    query: request.parameters.query,
    url: request.resource,
  };
  if (request.action === "rfc.search") {
    if (link) throw Error("INVALID_RFC_LINK");
    return base;
  }
  if (!link || link.hit.hit_id !== request.parameters.hit_id)
    throw Error("INVALID_RFC_LINK");
  return {
    ...base,
    hit_id: link.hit.hit_id,
    search_operation_id: link.operation_id,
  };
}

export function saveRfcReceipt(
  store: Pick<Store, "put">,
  request: RfcRequest,
  response: RfcResponse,
  link?: RfcSearchLink,
): RfcReceipt {
  const { raw, error, ...meta } = response;
  if (raw.length > rfcLimit(request)) throw Error("INVALID_RFC_SIZE");
  const base = {
    ...binding(request, link),
    ...meta,
    truncated: error === "TRUNCATED" || (!!error && raw.length > 0),
    raw_ref: store.put(raw, "application/octet-stream"),
  };
  const result = decode(request, response, link);
  if (result.page)
    return {
      ...base,
      status: "OK",
      extractor: rfcExtractor,
      text_ref: store.put(result.page.text, "text/plain"),
    };
  return { ...base, ...result };
}

// The caller authenticates the operation, event and search chain, supplies
// its bounded CAS reader, and must never use a tool/model-provided receipt.
export function replayRfcReceipt(
  request: RfcRequest,
  receipt: RfcReceipt,
  bytes: (ref: ObjectRef, media: string) => Buffer,
  link?: RfcSearchLink,
) {
  const {
    started_at,
    finished_at,
    http_status,
    content_type,
    content_encoding,
    content_length,
    raw_ref,
  } = receipt;
  const meta = {
    started_at,
    finished_at,
    http_status,
    content_type,
    content_encoding,
    content_length,
  };
  if (
    !rfcSuccess(receipt) ||
    receipt.truncated ||
    raw_ref.media_type !== "application/octet-stream" ||
    raw_ref.path !== "objects/" + raw_ref.sha256 ||
    !Number.isSafeInteger(raw_ref.bytes) ||
    raw_ref.bytes < 0 ||
    raw_ref.bytes > rfcLimit(request) ||
    (content_length !== null && raw_ref.bytes !== content_length) ||
    new Date(started_at).toISOString() !== started_at ||
    new Date(finished_at).toISOString() !== finished_at ||
    finished_at < started_at
  )
    throw Error("INVALID_RFC_RECEIPT");
  const raw = bytes(raw_ref, "application/octet-stream");
  const result = decode(request, { ...meta, raw, error: null }, link);
  const base = {
    ...binding(request, link),
    ...meta,
    truncated: false,
    raw_ref,
  };
  if (result.page && "text_ref" in receipt) {
    const { text_ref } = receipt;
    if (
      text_ref.media_type === "text/plain" &&
      text_ref.path === "objects/" + text_ref.sha256 &&
      text_ref.bytes === Buffer.byteLength(result.page.text) &&
      isDeepStrictEqual(receipt, {
        ...base,
        status: "OK",
        extractor: rfcExtractor,
        text_ref,
      }) &&
      bytes(text_ref, "text/plain").equals(Buffer.from(result.page.text))
    )
      return { page: result.page };
  } else if (
    result.search &&
    isDeepStrictEqual(receipt, { ...base, ...result })
  )
    return { search: result.search };
  throw Error("INVALID_RFC_RECEIPT");
}

export function rfcToolResult(
  receipt: RfcReceipt,
  operation_id: string,
  event_id: string,
  read?: { args: RfcReadArgs; page: RfcPage },
) {
  const {
    source,
    provider,
    action,
    query,
    url,
    status,
    http_status,
    truncated,
  } = receipt;
  const base = {
    source,
    provider,
    action,
    query,
    url,
    status,
    http_status,
    truncated,
    operation_id,
    event_id,
  };
  if ("search" in receipt) return { ...base, ...receipt.search };
  if ("text_ref" in receipt) {
    if (!read || read.args.hit_id !== receipt.hit_id)
      throw Error("INVALID_RFC_READ");
    return {
      ...base,
      hit_id: receipt.hit_id,
      search_operation_id: receipt.search_operation_id,
      content_version: receipt.text_ref.sha256,
      extractor: receipt.extractor,
      ...sliceRfcPage(read.page, read.args),
    };
  }
  return { ...base, observed_bytes: receipt.raw_ref.bytes };
}
