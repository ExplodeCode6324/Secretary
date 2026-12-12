import type { AlignmentProposal } from "./memory-alignment-contract.ts";

export type SummaryEdit = { from: string; to: string };

// A full after-image without explicit spans may be witnessed by an exact
// single-token replacement on a linked pair of authenticated World facts.
// Never guess a span from a diff of the model's proposed text alone.
export function worldSummaryEdit(previous: string, current: string) {
  const segmenter = new Intl.Segmenter("und", { granularity: "word" });
  const old = Array.from(segmenter.segment(previous)),
    next = Array.from(segmenter.segment(current));
  if (old.length !== next.length) return;
  let edit: SummaryEdit | undefined;
  for (const [i, part] of old.entries()) {
    if (part.segment === next[i].segment) continue;
    if (edit || !part.isWordLike || !next[i].isWordLike) return;
    edit = { from: part.segment, to: next[i].segment };
  }
  return edit;
}

/** Both full images are mandatory. Verify an exact splice, including every
 * byte outside the single named span. Only a linked World edit can
 * witness a substitution in a numbered constraint. No pattern syntax. */
export function summaryEdit(
  p: Pick<AlignmentProposal, "patch" | "quote">,
  linked?: SummaryEdit,
): SummaryEdit | undefined {
  const patch = p.patch;
  if (
    !patch ||
    (patch.field === "summary"
      ? patch.index !== undefined
      : !linked ||
        patch.field !== "constraints" ||
        !Number.isSafeInteger(patch.index) ||
        patch.index! < 0) ||
    typeof patch.preimage !== "string" ||
    typeof patch.value !== "string"
  )
    return;
  const explicit = patch.replace !== undefined;
  const edit = explicit ? patch.replace : linked;
  if (
    !edit ||
    typeof edit.from !== "string" ||
    typeof edit.to !== "string" ||
    !edit.from.trim() ||
    !edit.to.trim() ||
    edit.from === edit.to ||
    !p.quote.includes(edit.to)
  )
    return;
  const offset = patch.preimage.indexOf(edit.from);
  if (offset < 0 || offset !== patch.preimage.lastIndexOf(edit.from)) return;
  if (!explicit) {
    // Do not treat a number or word inside a larger value as an exact match.
    const segmenter = new Intl.Segmenter("und", { granularity: "word" });
    if (
      segmenter.segment(patch.preimage).containing(offset)?.segment !==
        edit.from ||
      segmenter.segment(patch.value).containing(offset)?.segment !== edit.to
    )
      return;
  }
  if (
    patch.preimage.slice(0, offset) +
      edit.to +
      patch.preimage.slice(offset + edit.from.length) !==
    patch.value
  )
    return;
  // With a linked single change, even explicit wider spans must
  // reconstruct exactly the same after-image. No collateral deletions.
  if (
    explicit &&
    linked &&
    !summaryEdit({ ...p, patch: { ...patch, replace: undefined } }, linked)
  )
    return;
  return { from: edit.from, to: edit.to };
}
