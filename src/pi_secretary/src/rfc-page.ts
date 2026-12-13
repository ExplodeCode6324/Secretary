import { parse, type DefaultTreeAdapterTypes } from "parse5";
import { rfcAnchor, type RfcReadArgs } from "./rfc-request.ts";

export const rfcExtractor = "rfc-pre-v1";
export type RfcHit = { hit_id: string; title: string; pages: number };
export type RfcPage = {
  text: string;
  // UTF-16 ranges in T occupied by structurally identified page furniture.
  furniture: [number, number][];
};
type Element = DefaultTreeAdapterTypes.Element;
type Node = DefaultTreeAdapterTypes.Node;

function requirePage(condition: unknown): asserts condition {
  if (!condition) throw Error("INVALID_RFC_PAGE");
}
const attr = (el: Element, key: string) =>
  el.attrs.find((a) => a.name === key)?.value;
const hasClass = (el: Element, name: string) =>
  attr(el, "class")?.split(/\s+/).includes(name);
const hidden = (el: Element) =>
  ["script", "style", "noscript", "template", "nav"].includes(el.tagName) ||
  attr(el, "hidden") !== undefined ||
  attr(el, "aria-hidden") === "true" ||
  /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(
    attr(el, "style") ?? "",
  );

function visible(node: Node, depth = 0): string {
  requirePage(depth < 64);
  if (node.nodeName === "#text" && "value" in node) return node.value;
  if (!("tagName" in node) || hidden(node) || node.tagName === "hr") return "";
  if (node.tagName === "br") return "\n";
  requirePage(
    /^(?:a|span|h[1-6]|b|i|em|strong|code|title)$/.test(node.tagName),
  );
  return node.childNodes.map((n) => visible(n, depth + 1)).join("");
}

export function parseRfcPage(html: string, hit: RfcHit): RfcPage {
  requirePage(!html.includes("\0"));
  const document = parse(html, { sourceCodeLocationInfo: true });
  const titles: Element[] = [],
    blocks: Element[] = [];
  function walk(node: Node, content = false, depth = 0) {
    requirePage(depth < 128);
    if ("tagName" in node) {
      if (hidden(node)) return;
      if (node.tagName === "html") requirePage(node.sourceCodeLocation?.endTag);
      if (node.tagName === "title") titles.push(node);
      content ||= attr(node, "id") === "content";
      if (content && node.tagName === "pre") {
        requirePage(
          node.sourceCodeLocation?.endTag &&
            node.parentNode &&
            "tagName" in node.parentNode &&
            hasClass(node.parentNode, "rfcmarkup"),
        );
        blocks.push(node);
      }
    }
    if ("childNodes" in node)
      for (const child of node.childNodes) walk(child, content, depth + 1);
  }
  walk(document);
  const number = hit.hit_id.slice(3);
  const title = (s: string) => s.replace(/\s+/g, " ").trim();
  requirePage(
    titles.length === 1 &&
      title(visible(titles[0])) === "RFC " + number + " - " + title(hit.title),
  );
  requirePage(blocks.length > 0 && blocks.length === hit.pages);
  const furniture: RfcPage["furniture"] = [];
  let text = "";
  for (const [i, block] of blocks.entries()) {
    if (i) text += "\n";
    const parts = block.childNodes.map((node) => ({
      node,
      text: visible(node),
    }));
    const first = parts.find((p) => p.text.trim());
    const last = parts.findLast((p) => p.text.trim());
    requirePage(first && last && block.parentNode === blocks[0].parentNode);
    const grey = (node: Node): node is Element =>
      "tagName" in node &&
      node.tagName === "span" &&
      hasClass(node, "grey") === true;
    if (!i) {
      const heading = parts.find((p) => p.node.nodeName === "h1");
      requirePage(heading && title(heading.text) === title(hit.title));
      const printed = parts
        .map((p) => p.text)
        .join("")
        .match(/^Request for Comments:\s*(\d+)/im);
      requirePage(!printed || printed[1] === number);
    } else {
      requirePage(hasClass(block, "newpage") && grey(first.node));
      const link = first.node.childNodes.find((n) => n.nodeName === "a");
      requirePage(
        link &&
          "tagName" in link &&
          attr(link, "href") === "/doc/html/" + hit.hit_id &&
          title(visible(link)) === "RFC " + number,
      );
    }
    const footer = i < blocks.length - 1;
    if (footer)
      requirePage(
        grey(last.node) &&
          last.text.trimEnd().endsWith("[Page " + (i + 1) + "]"),
      );
    for (const part of parts) {
      if ((i && part === first) || (footer && part === last))
        furniture.push([text.length, text.length + part.text.length]);
      text += part.text;
    }
  }
  return { text, furniture };
}

// Mask furniture without changing UTF-16 indices. Each non-space run maps
// directly into T. A hit between runs includes the entire intervening gap.
export function matchRfcPage(page: RfcPage, anchor: string, offset = 0) {
  const { text, furniture } = page;
  const needle = rfcAnchor(anchor);
  const masked: string[] = [];
  let pos = 0;
  for (const [start, end] of furniture) {
    masked.push(text.slice(pos, start), " ".repeat(end - start));
    pos = end;
  }
  masked.push(text.slice(pos));
  const startAt = [...text].slice(0, offset).join("").length;
  const runs: string[] = [];
  // Boundary i is the start of comparison unit i and the end of unit i-1.
  // Thus each folded space spans [previousEnd, nextRunStart) in T.
  const original: number[] = [];
  let previousEnd = 0;
  for (const match of masked.join("").matchAll(/\P{White_Space}+/gu)) {
    if (runs.length) original.push(previousEnd);
    runs.push(match[0]);
    for (let i = 0; i < match[0].length; i++) original.push(match.index + i);
    previousEnd = match.index + match[0].length;
  }
  original.push(previousEnd);
  const from = original.findIndex((p) => p >= startAt);
  if (from < 0) return;
  const at = runs.join(" ").indexOf(needle, from);
  if (at < 0) return;
  const before = text.slice(0, original[at]);
  const through = text.slice(0, original[at + needle.length]);
  return {
    start: Buffer.byteLength(before),
    end: Buffer.byteLength(through),
    offset: [...before].length,
    end_offset: [...through].length,
  };
}

export function sliceRfcPage(
  page: RfcPage,
  { find, offset = 0, length = 2000 }: RfcReadArgs,
) {
  const all = [...page.text];
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    offset > all.length ||
    !Number.isSafeInteger(length) ||
    length < 1 ||
    length > 4000
  )
    throw Error("INVALID_RFC_RANGE");
  const start =
    find === undefined ? offset : matchRfcPage(page, find, offset)?.offset;
  const end = start === undefined ? null : Math.min(all.length, start + length);
  return {
    total: all.length,
    offset: start ?? null,
    text: end === null ? "" : all.slice(start, end).join(""),
    next_offset: end !== null && end < all.length ? end : null,
  };
}
