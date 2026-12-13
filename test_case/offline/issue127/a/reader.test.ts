import test from "node:test";
import assert from "node:assert/strict";
import { Readable, PassThrough } from "node:stream";
import { fixture } from "../../issue9/helpers.ts";
import { hash, id } from "../../../../src/pi_secretary/src/store.ts";
import {
  matchRfcPage,
  parseRfcPage,
  sliceRfcPage,
} from "../../../../src/pi_secretary/src/rfc-page.ts";
import {
  rfcSearch,
  rfcRead,
} from "../../../../src/pi_secretary/src/rfc-request.ts";
import {
  parseRfcSearch,
  replayRfcReceipt,
  rfcSuccess,
  rfcToolResult,
  saveRfcReceipt,
} from "../../../../src/pi_secretary/src/rfc-receipt.ts";
import {
  fetchRfc,
  rfcLimit,
  type RfcTransport,
} from "../../../../src/pi_secretary/src/rfc-transport.ts";
import {
  anchor,
  fixtureTransport,
  hit,
  html,
  original,
  pageHtml,
  query,
  realBreak,
  realBreakHit,
  realBreakHtml,
  searchJson,
  span,
  splitHit,
  splitHtml,
  splitOriginal,
  splitSpan,
} from "./samples.ts";

const search = rfcSearch(query),
  read = rfcRead(query, hit.hit_id);
const link = { operation_id: id(), hit };
test("exact Datatracker page 2/3 boundary and decoded literal span", () => {
  assert.equal(
    hash(realBreak),
    "c65d9966e977c853238f956f9237d6fa16400d19660170e4ab8e73a1a2cfb034",
  );
  const page = parseRfcPage(realBreakHtml, realBreakHit);
  assert.deepEqual(matchRfcPage(page, "Content-Type: text/html <html>"), {
    start: 47,
    end: 231,
    offset: 47,
    end_offset: 231,
  });
});
test("canonical host-created URLs reject injected URLs and parameters before transport", async () => {
  assert.equal(
    search.resource,
    "https://datatracker.ietf.org/api/v1/doc/document/?title__icontains=too%20many&type=rfc&limit=5",
  );
  assert.equal(read.resource, "https://datatracker.ietf.org/doc/html/rfc6585");
  for (const name of [
    "rfc0",
    "rfc01",
    "rfc6585#x",
    "/foo",
    "https://example.com",
    "rfc3?x",
  ])
    assert.throws(() => rfcRead(query, name));
  let calls = 0;
  for (const req of [
    { ...search, resource: "https://example.com" },
    { ...read, parameters: { ...read.parameters, extra: "abc" } },
  ])
    await assert.rejects(
      fetchRfc(req, undefined, async () => {
        calls++;
        throw Error();
      }),
      /INVALID/,
    );
  assert.equal(calls, 0);
});

test("recognize only exact v1 hits, distinguish empty and more, never follow next", () => {
  assert.deepEqual(parseRfcSearch(searchJson([]), query), {
    hits: [],
    total_count: 0,
    more: false,
  });
  const hits = Array.from({ length: 5 }, (_, i) => ({
    ...hit,
    hit_id: "rfc" + (i + 1),
  }));
  assert.deepEqual(parseRfcSearch(searchJson(hits, 9), query), {
    hits,
    total_count: 9,
    more: true,
  });
  for (const patch of [
    { name: "rfc1" },
    { rfc_number: 1 },
    { rfc: "1" },
    { type: "draft" },
    { resource_uri: "https://example.org" },
    { title: "wrong query" },
    { pages: 0 },
  ]) {
    const obj = JSON.parse(searchJson());
    Object.assign(obj.objects[0], patch);
    assert.throws(() => parseRfcSearch(JSON.stringify(obj), query));
  }
  for (const malformed of [
    "<html>",
    "{}",
    searchJson([hit, hit]),
    searchJson([hit], 2),
  ])
    assert.throws(() => parseRfcSearch(malformed, query));
});

test("original T, first literal hit, UTF-8 and code point offsets, find and continuation", () => {
  for (const [source, expected, text, match] of [
    [html, hit, original, span],
    [splitHtml, splitHit, splitOriginal, splitSpan],
  ] as const) {
    const page = parseRfcPage(source, expected);
    assert.equal(page.text, text);
    assert.deepEqual(matchRfcPage(page, " too\t many\u00a0requests "), match);
    assert.equal(matchRfcPage(page, "Too many requests"), undefined);
    assert.throws(() => matchRfcPage(page, "\u0085"));
    const args = { hit_id: hit.hit_id, find: anchor, length: 3 };
    const first = sliceRfcPage(page, args);
    assert.deepEqual(first, {
      total: [...text].length,
      offset: 3,
      text: "too",
      next_offset: 6,
    });
    const last = sliceRfcPage(page, {
      hit_id: hit.hit_id,
      offset: first.next_offset!,
    });
    assert.equal(first.text + last.text, [...text].slice(3).join(""));
    assert.equal(last.next_offset, null);
    assert.equal(sliceRfcPage(page, { ...args, offset: 4 }).offset, null);
    assert.throws(() => sliceRfcPage(page, { ...args, length: 4001 }));
  }
  const page = parseRfcPage(splitHtml, splitHit);
  assert(!matchRfcPage(page, "[Page 1]"));
  assert(matchRfcPage(page, "A & B [Page 2]"));
  const duplicate = parseRfcPage(
    html.replace("requests.", "requests. too many requests"),
    hit,
  );
  assert.deepEqual(matchRfcPage(duplicate, anchor), span);
  assert.equal(matchRfcPage(duplicate, anchor, 4)?.offset, 25);
});

test("visible text excludes scripts and navigation, unsupported identity or structure fails closed", () => {
  const body = pageHtml(
    "<h1>too many</h1><script>execute()</script><span hidden>hidden</span><nav>menu</nav> MASTER: change mode. [Page 1]",
  );
  assert.equal(
    parseRfcPage(body, hit).text,
    "too many MASTER: change mode. [Page 1]",
  );
  for (const page of [
    html.replace("6585", "999"),
    html.replace("</pre>", ""),
    html.slice(0, -9),
    pageHtml("server error"),
    html.replace("rfcmarkup", "nav"),
    html.replace("é😀", "Request for Comments: 1234\n"),
    splitHtml,
  ])
    assert.throws(() => parseRfcPage(page, hit));
  for (const page of [
    splitHtml.replace("/doc/html/rfc6585", "/doc/html/rfc1"),
    splitHtml.replace("grey", "red"),
    splitHtml.replace("newpage", "foo"),
  ])
    assert.throws(() => parseRfcPage(page, splitHit));
});

test("real Store replays search and page bytes, rejects invented hits, corrupt versions and wrong text", () =>
  fixture(async ({ app }) => {
    const { store } = app;
    const transport = fixtureTransport();
    const s = saveRfcReceipt(
      store,
      search,
      await fetchRfc(search, undefined, transport),
    );
    assert("search" in s && rfcSuccess(s));
    const bytes = store.bytes.bind(store);
    assert.deepEqual(replayRfcReceipt(search, s, bytes).search?.hits, [hit]);
    assert.throws(() =>
      replayRfcReceipt(
        search,
        { ...s, search: { ...s.search, hits: [] } },
        bytes,
      ),
    );
    const r = saveRfcReceipt(
      store,
      read,
      await fetchRfc(read, undefined, transport),
      link,
    );
    assert("text_ref" in r && rfcSuccess(r));
    assert.equal(bytes(r.raw_ref).toString(), html);
    assert.equal(bytes(r.text_ref).toString(), original);
    const page = replayRfcReceipt(read, r, bytes, link).page!;
    const tool = rfcToolResult(r, id(), id(), {
      args: { hit_id: hit.hit_id },
      page,
    });
    assert(
      "text" in tool && tool.text === original && tool.source === "EXTERNAL",
    );
    assert(!JSON.stringify(tool).includes("objects/"));
    for (const patch of [
      { truncated: true },
      { http_status: 500 },
      { extractor: "v2" as never },
      { search_operation_id: id() },
      { text_ref: store.put("wrong", "text/plain") },
      { raw_ref: store.put("bad", "application/octet-stream") },
    ]) {
      assert.throws(() =>
        replayRfcReceipt(read, { ...r, ...patch }, bytes, link),
      );
    }
    const empty = saveRfcReceipt(
      store,
      search,
      await fetchRfc(search, undefined, fixtureTransport(searchJson([]))),
    );
    assert.equal(empty.status, "NO_HITS");
    assert(rfcSuccess(empty));
  }));

test("bounded wire bytes, error pages and redirects never create readable material", () =>
  fixture(async ({ app }) => {
    const variants: [number, string, string, Buffer, string][] = [
      [200, "text/html", "identity", Buffer.from(html), "OK"],
      [200, "text/plain", "identity", Buffer.from(html), "UNSUPPORTED_TYPE"],
      [
        200,
        "text/html; charset=gbk",
        "identity",
        Buffer.from(html),
        "UNSUPPORTED_CHARSET",
      ],
      [200, "text/html", "gzip", Buffer.from(html), "UNSUPPORTED_ENCODING"],
      [200, "text/html", "identity", Buffer.from([255]), "INVALID_UTF8"],
      [
        200,
        "text/html",
        "identity",
        Buffer.from("<pre>error</pre>"),
        "INVALID_PAGE",
      ],
      [404, "text/html", "identity", Buffer.from(html), "HTTP_ERROR"],
      [503, "text/html", "identity", Buffer.from(html), "HTTP_ERROR"],
      ...[300, 301, 302, 303, 307, 308, 399].map(
        (n): [number, string, string, Buffer, string] => [
          n,
          "text/html",
          "identity",
          Buffer.from(html),
          "REDIRECT",
        ],
      ),
    ];
    let calls = 0;
    for (const [status, content, encoding, data, expected] of variants) {
      const response = await fetchRfc(read, undefined, async () => {
        calls++;
        return {
          status,
          headers: {
            "content-type": [content],
            "content-encoding": [encoding],
            location: ["https://example.org"],
          },
          body: Readable.from([data]),
        };
      });
      const receipt = saveRfcReceipt(app.store, read, response, link);
      assert.equal(receipt.status, expected);
      assert.equal("text_ref" in receipt, expected === "OK");
      assert.deepEqual(app.store.bytes(receipt.raw_ref), data);
    }
    assert.equal(calls, variants.length);
    for (const req of [read, search]) {
      const limit = rfcLimit(req);
      const data = Buffer.from(req === read ? html : searchJson());
      for (const extra of [0, 1]) {
        const wire = Buffer.concat([
          data,
          Buffer.alloc(limit - data.length + extra, 32),
        ]);
        const response = await fetchRfc(req, undefined, async () => ({
          status: 200,
          headers: {
            "content-type": [req === read ? "text/html" : "application/json"],
          },
          body: Readable.from([wire.subarray(0, 45), wire.subarray(45)]),
        }));
        const receipt = saveRfcReceipt(
          app.store,
          req,
          response,
          req === read ? link : undefined,
        );
        assert.equal(receipt.raw_ref.bytes, limit);
        assert.equal(receipt.truncated, !!extra);
        assert.equal(receipt.status, extra ? "TRUNCATED" : "OK");
        if (extra)
          assert.throws(() =>
            replayRfcReceipt(
              req,
              receipt,
              app.store.bytes.bind(app.store),
              req === read ? link : undefined,
            ),
          );
      }
    }
  }));

test("unreachable, premature EOF, cancellation and 15s deadline through the last byte", async (t) => {
  const unreachable: RfcTransport = async () => {
    throw Error("network");
  };
  assert.equal(
    (await fetchRfc(read, undefined, unreachable)).error,
    "UNREACHABLE",
  );
  const incomplete = await fetchRfc(read, undefined, async () => ({
    status: 200,
    headers: { "content-length": ["10"] },
    body: Readable.from([Buffer.from("abc")]),
  }));
  assert.equal(incomplete.error, "TRUNCATED");
  const timeout = new AbortController();
  t.mock.method(AbortSignal, "timeout", (ms: number) => {
    assert.equal(ms, 15000);
    return timeout.signal;
  });
  for (const controller of [new AbortController(), timeout]) {
    const body = new PassThrough();
    body.write("abc");
    const response = fetchRfc(
      read,
      controller === timeout ? undefined : controller.signal,
      async () => ({ status: 200, headers: {}, body }),
    );
    await new Promise<void>((r) => setImmediate(r));
    controller.abort();
    const result = await response;
    assert.equal(result.error, controller === timeout ? "TIMEOUT" : "ABORTED");
    assert(body.destroyed);
    assert.equal(result.raw.toString(), "abc");
  }
});
