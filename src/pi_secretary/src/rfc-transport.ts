import https from "node:https";
import type { Readable } from "node:stream";
import { isDeepStrictEqual } from "node:util";
import { rfcRead, rfcSearch, type RfcRequest } from "./rfc-request.ts";

export const rfcLimit = (request: RfcRequest) =>
  request.action === "rfc.search" ? 128 * 1024 : 512 * 1024;

function canonicalRequest(request: RfcRequest) {
  const { query } = request.parameters;
  const canonical =
    request.action === "rfc.search"
      ? rfcSearch(query)
      : rfcRead(query, request.parameters.hit_id);
  if (!isDeepStrictEqual(request, canonical))
    throw Error("INVALID_RFC_REQUEST");
  return canonical;
}

export type RfcTransport = (
  request: RfcRequest,
  signal: AbortSignal,
) => Promise<{
  status: number;
  headers: Record<string, string[] | undefined>;
  body: Readable;
}>;

// One fresh HTTPS connection. Do not use an ambient cookie jar, auth hint,
// decompressor, retrying agent or redirect handler.
export const ietfTransport: RfcTransport = (request, signal) =>
  new Promise((resolve, reject) => {
    https
      .get(
        canonicalRequest(request).resource,
        {
          signal,
          agent: false,
          rejectUnauthorized: true,
          headers: { "Accept-Encoding": "identity" },
        },
        (response) => {
          resolve({
            status: response.statusCode ?? 0,
            headers: response.headersDistinct,
            body: response,
          });
        },
      )
      .on("error", reject);
  });

export type RfcResponse = {
  started_at: string;
  finished_at: string;
  http_status: number | null;
  content_type: string | null;
  content_encoding: string | null;
  content_length: number | null;
  raw: Buffer;
  error:
    | "TIMEOUT"
    | "UNREACHABLE"
    | "ABORTED"
    | "TRUNCATED"
    | "TRANSFER_FAILED"
    | null;
};

export function rfcHttpError(
  request: RfcRequest,
  response: Omit<RfcResponse, "raw" | "error">,
) {
  const { http_status, content_type, content_encoding } = response;
  if (http_status !== 200)
    return http_status && http_status >= 300 && http_status < 400
      ? "REDIRECT"
      : "HTTP_ERROR";
  if (
    content_encoding !== null &&
    content_encoding.toLowerCase() !== "identity"
  )
    return "UNSUPPORTED_ENCODING";
  const mime =
    request.action === "rfc.search" ? "application/json" : "text/html";
  const parts = content_type?.split(";").map((s) => s.trim().toLowerCase());
  if (parts?.[0] !== mime) return "UNSUPPORTED_TYPE";
  if (
    parts.length > 2 ||
    (parts.length === 2 && !/^charset\s*=\s*(?:"utf-8"|utf-8)$/.test(parts[1]))
  )
    return "UNSUPPORTED_CHARSET";
  return null;
}

function header(values: string[] | undefined) {
  if (!values) return null;
  return values.length === 1 && values[0].length <= 128 ? values[0] : "INVALID";
}

export async function fetchRfc(
  request: RfcRequest,
  signal?: AbortSignal,
  transport: RfcTransport = ietfTransport,
): Promise<RfcResponse> {
  const canonical = canonicalRequest(request);
  const timeout = AbortSignal.timeout(15000);
  const stop = signal ? AbortSignal.any([timeout, signal]) : timeout;
  const response: RfcResponse = {
    started_at: new Date().toISOString(),
    finished_at: "",
    http_status: null,
    content_type: null,
    content_encoding: null,
    content_length: null,
    raw: Buffer.alloc(0),
    error: null,
  };
  const limit = rfcLimit(request);
  const buffer = Buffer.alloc(limit);
  let bytes = 0;
  let body: Readable | undefined;
  const cancel = () => body?.destroy();
  try {
    stop.throwIfAborted();
    const received = await transport(canonical, stop);
    body = received.body;
    stop.throwIfAborted();
    stop.addEventListener("abort", cancel, { once: true });
    response.http_status = received.status;
    response.content_type = header(received.headers["content-type"]);
    response.content_encoding = header(received.headers["content-encoding"]);
    const length = header(received.headers["content-length"]);
    if (length !== null) {
      if (!/^\d+$/.test(length) || !Number.isSafeInteger(Number(length)))
        throw Error("BAD_LENGTH");
      response.content_length = Number(length);
    }
    // Retain error bytes too, without decoding them as search hits or text.
    for await (const chunk of body) {
      stop.throwIfAborted();
      const block = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      const copied = block.copy(buffer, bytes);
      bytes += copied;
      if (
        copied < block.length ||
        (bytes === limit && (response.content_length ?? 0) > limit)
      ) {
        response.error = "TRUNCATED";
        break;
      }
    }
    stop.throwIfAborted();
    if (response.content_length !== null && bytes !== response.content_length)
      response.error = "TRUNCATED";
  } catch {
    response.error = signal?.aborted
      ? "ABORTED"
      : timeout.aborted
        ? "TIMEOUT"
        : !body
          ? "UNREACHABLE"
          : bytes
            ? "TRUNCATED"
            : "TRANSFER_FAILED";
  } finally {
    stop.removeEventListener("abort", cancel);
    body?.destroy();
    response.raw = buffer.subarray(0, bytes);
    response.finished_at = new Date().toISOString();
  }
  return response;
}
