/** Shared deterministic World terms/aliases, with source-code-point offsets. */
import { normalize } from "./world-catalog.ts";
import { prepareRecall, tokens, type WorldSnapshot } from "./world-recall.ts";

export function normalizedText(text: string, exact = false) {
  const starts: number[] = [],
    ends: number[] = [];
  let value = "",
    offset = 0;
  // Normalize graphemes together so combining accents and compatibility forms
  // retain the exact original span. Maps are indexed by normalized UTF-16 offset.
  for (const { segment } of new Intl.Segmenter("en", {
    granularity: "grapheme",
  }).segment(text)) {
    const length = Array.from(segment).length;
    const part = (
      exact ? segment : segment.normalize("NFKC")
    ).toLocaleLowerCase("en-US");
    for (const c of part) {
      if (!exact && /\s/u.test(c)) {
        if (value.endsWith(" ")) {
          ends[ends.length - 1] = offset + length;
          continue;
        }
        value += " ";
        starts.push(offset);
        ends.push(offset + length);
      } else {
        value += c;
        for (let n = 0; n < c.length; n++) {
          starts.push(offset);
          ends.push(offset + length);
        }
      }
    }
    offset += length;
  }
  return { value, starts, ends };
}
export type LexicalPlan = {
  phrase: string;
  groups: string[][];
  ambiguities: { selector: string; entity_ids: string[] }[];
};
export function lexicalPlan(
  query: string,
  snapshot?: WorldSnapshot,
): LexicalPlan {
  const phrase = normalizedText(query).value.trim();
  let rest = phrase;
  const groups: string[][] = [],
    ambiguities: LexicalPlan["ambiguities"] = [];
  if (snapshot?.ready) {
    const { labels } = prepareRecall(snapshot);
    for (const { key, entities, pattern } of [...labels].sort(
      (a, b) => b.key.length - a.key.length || a.key.localeCompare(b.key),
    )) {
      if (!(pattern ? pattern.test(rest) : rest.includes(key))) continue;
      if (entities.length > 1) {
        ambiguities.push({ selector: key, entity_ids: entities });
        continue; // An ambiguous alias must not silently choose one entity.
      }
      const entity = snapshot.entities.find((e) => e.id === entities[0])!;
      groups.push(
        [
          ...new Set(
            [entity.display_name, ...entity.aliases, entity.id]
              .map((x) => normalizedText(x).value.trim())
              .filter(Boolean),
          ),
        ].sort(),
      );
      rest = rest.replaceAll(key, " ");
    }
  }
  for (const term of tokens(rest)) groups.push([normalize(term)]);
  if (!groups.length && phrase) groups.push([phrase]);
  return { phrase, groups, ambiguities };
}
export const likePattern = (text: string) =>
  "%" + text.replace(/[\\%_]/g, (c) => "\\" + c) + "%";
export function matchOffsets(body: string, plan: LexicalPlan, exact = false) {
  const mapped = normalizedText(body, exact);
  const haystack = mapped.value;
  const needles = exact
    ? [plan.phrase.toLocaleLowerCase("en-US")]
    : [plan.phrase, ...plan.groups.flat()];
  const spans: { start: number; end: number }[] = [];
  for (const term of needles) {
    const at = haystack.indexOf(term);
    if (at < 0 || !term) continue;
    const start = mapped.starts[at];
    const end = mapped.ends[at + term.length - 1];
    if (!spans.some((x) => x.start === start && x.end === end))
      spans.push({ start, end });
  }
  return spans.sort((a, b) => a.start - b.start || b.end - a.end);
}
