import { Readable } from "node:stream";
import type { RfcTransport } from "../../../../src/pi_secretary/src/rfc-transport.ts";
import type { RfcHit } from "../../../../src/pi_secretary/src/rfc-page.ts";
import type { AcceptanceChecks } from "../../../../src/pi_secretary/src/contracts.ts";

export const query = "too many";
export const anchor = "too many requests";
export const hit: RfcHit = { hit_id: "rfc6585", title: query, pages: 1 };
export const checks: AcceptanceChecks = [
  {
    id: "C1",
    coverage: "full",
    checks: [{ kind: "rfc_page_contains", query, text: anchor }],
  },
];
export const original = "é😀 too many\n   requests.";
export const span = { offset: 3, end_offset: 23, start: 7, end: 27 };

export function searchJson(hits = [hit], total_count = hits.length) {
  return JSON.stringify({
    meta: {
      limit: 5,
      next: total_count > 5 ? "?offset=5" : null,
      offset: 0,
      previous: null,
      total_count,
    },
    objects: hits.map(({ hit_id: name, title, pages }) => ({
      name,
      title,
      pages,
      rfc: name.slice(3),
      rfc_number: Number(name.slice(3)),
      type: "/api/v1/name/doctypename/rfc/",
      resource_uri: "/api/v1/doc/document/" + name + "/",
    })),
  });
}

export function pageHtml(body: string, title = query) {
  return (
    "<html><head><title>RFC 6585 - " +
    title +
    '</title></head><body><nav>ignore navigation</nav><div id="content"><div class="rfcmarkup"><pre>' +
    body +
    "</pre></div></div></body></html>"
  );
}
export const html = pageHtml("é😀 <h1>too many</h1>\n   requests.");
// Match the RFC 6585 markup at a page break, with synthetic prose.
export const splitHit = { ...hit, pages: 2 };
export const splitHtml = pageHtml(`é😀 <h1>too many</h1>
<span class="grey">A &amp; B [Page 1]</span></pre>
<pre class="newpage"><hr class="noprint" id="page-2"><span class="grey"><a href="/doc/html/rfc6585">RFC 6585</a>    too many     April 2012</span>

   requests.
A &amp; B [Page 2]`);
export const splitOriginal =
  "é😀 too many\nA & B [Page 1]\nRFC 6585    too many     April 2012\n\n   requests.\nA & B [Page 2]";
export const splitSpan = { offset: 3, end_offset: 75, start: 7, end: 79 };

export function fixtureTransport(
  json = searchJson(),
  page = html,
): RfcTransport {
  return async (request) => {
    const search = request.action === "rfc.search";
    const body = Buffer.from(search ? json : page);
    return {
      status: 200,
      headers: {
        "content-type": [
          search ? "application/json" : "text/html; charset=utf-8",
        ],
        "content-length": [String(body.length)],
      },
      body: Readable.from([body]),
    };
  };
}

// RFC 6585 pp. 2–3, https://datatracker.ietf.org/doc/html/rfc6585.
// Exact 337-byte excerpt. The surrounding pages are synthetic.
export const realBreak = `Content-Type: text/html



<span class="grey">Nottingham &amp; Fielding        Standards Track                    [Page 2]</span></pre>
<pre class="newpage"><hr class="noprint" id="page-3"><span class="grey"><a href="/doc/html/rfc6585">RFC 6585</a>              Additional HTTP Status Codes            April 2012</span>


   &lt;html&gt;`;
export const realBreakHit = {
  hit_id: "rfc6585",
  title: "Additional HTTP Status Codes",
  pages: 3,
};
export const realBreakHtml = pageHtml(
  `<h1>${realBreakHit.title}</h1>
<span class="grey">[Page 1]</span></pre>
<pre class="newpage"><hr class="noprint" id="page-2"><span class="grey"><a href="/doc/html/rfc6585">RFC 6585</a></span>
${realBreak}`,
  realBreakHit.title,
);
