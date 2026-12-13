import { Type } from "typebox";
import schema from "../../contracts/contracts.schema.json" with { type: "json" };
import { canonical } from "./api/protocol.ts";
import { canonicalArtifactPath } from "./artifact-path.ts";
import type {
  AcceptanceChecks,
  CriterionAssessment,
  TaskProposal,
} from "./contracts.ts";
import { shapeDefinition } from "./store.ts";
import { proposalRfcQuery, rfcAnchor, rfcQuery } from "./rfc-request.ts";

// Tool schemas travel independently of the Store's $defs. Inline just these
// bounded subtrees, keeping JSON scalar types (including null) intact.
const defs = schema.$defs;
export const acceptanceChecksTool = Type.Unsafe<AcceptanceChecks>({
  ...defs.AcceptanceChecks,
  items: {
    ...defs.CriterionChecks,
    properties: {
      ...defs.CriterionChecks.properties,
      checks: {
        ...defs.CriterionChecks.properties.checks,
        items: defs.AcceptanceCheck,
      },
    },
  },
});
export const assessmentTool = Type.Unsafe<CriterionAssessment>({
  ...defs.CriterionAssessment,
  properties: {
    ...defs.CriterionAssessment.properties,
    pointers: {
      ...defs.CriterionAssessment.properties.pointers,
      items: {
        anyOf: defs.EvidencePointer.anyOf.map((s) =>
          s.properties.operation_id
            ? {
                ...s,
                properties: {
                  ...s.properties,
                  operation_id: { type: "string", format: "uuid" },
                },
              }
            : s,
        ),
      },
    },
  },
});

function assertPath(path: string) {
  if (canonicalArtifactPath(path) !== path || /^[a-z]:/i.test(path))
    throw Error("INVALID_ARTIFACT_PATH");
}

// The only material addressing space is the effective proposal's ordered
// source list. Checkpoint/result context and model-supplied CAS paths never bind.
export function materialSource(proposal: TaskProposal, material: string) {
  if (!/^M[1-9][0-9]{0,8}$/.test(material)) return;
  const index = Number(material.slice(1)) - 1;
  const ref = proposal.source_context_refs?.[index];
  const input = proposal.context_refs[index];
  if (
    ref?.media_type !== "text/plain" ||
    input?.sha256 !== ref.sha256 ||
    input.media_type !== ref.media_type ||
    input.bytes !== ref.bytes ||
    input.path !== ref.path
  )
    return;
  return ref;
}

export function validateChecks(checks: AcceptanceChecks) {
  try {
    shapeDefinition("AcceptanceChecks", checks);
  } catch {
    throw Error("INVALID_ACCEPTANCE_CHECKS");
  }
  if (Buffer.byteLength(JSON.stringify(checks)) > 32768)
    throw Error("INVALID_ACCEPTANCE_CHECKS_SIZE");
  const criteria = new Set<string>();
  const expected = new Map<string, string>();
  for (const group of checks) {
    if (criteria.has(group.id)) throw Error("INVALID_DUPLICATE_CRITERION");
    criteria.add(group.id);
    const seen = new Set<string>();
    if (
      group.coverage === "full" &&
      group.checks.every(
        (c) => c.kind === "artifact_exists" || c.kind === "json_field",
      )
    )
      throw Error("INVALID_PRESENCE_ONLY_COVERAGE");
    for (const check of group.checks) {
      if ("path" in check) assertPath(check.path);
      if ("command" in check && check.command.includes("\0"))
        throw Error("INVALID_RECEIPT_COMMAND");
      let key = canonical(check);
      if (check.kind === "operation_stdout")
        key = canonical({ ...check, timeout: check.timeout ?? 120 });
      if (check.kind === "rfc_page_contains")
        key = canonical({
          ...check,
          query: rfcQuery(check.query),
          text: rfcAnchor(check.text),
        });
      if (seen.has(key)) throw Error("INVALID_DUPLICATE_CHECK");
      seen.add(key);
      if (check.kind === "json_equals" || check.kind === "operation_stdout") {
        const target = canonical(
          check.kind === "json_equals"
            ? [check.kind, check.path, check.field]
            : [check.kind, check.command, check.timeout ?? 120],
        );
        const value = canonical(
          check.kind === "json_equals" ? check.value : check.stdout,
        );
        if (expected.has(target) && value !== expected.get(target))
          throw Error("INVALID_CONFLICTING_CHECKS");
        expected.set(target, value);
      }
    }
  }
}

export function bindChecks(proposal: TaskProposal) {
  proposalRfcQuery(proposal);
  for (const group of proposal.acceptance_checks ?? []) {
    if (!proposal.acceptance_criteria[Number(group.id.slice(1)) - 1]?.trim())
      throw Error("INVALID_CHECK_CRITERION");
    for (const check of group.checks)
      if (
        check.kind === "material_contains" &&
        !materialSource(proposal, check.material)
      )
        throw Error("INVALID_CHECK_MATERIAL");
  }
}

// Hints remain executor claims. The verifier resolves them independently.
export function validateAssessment(
  proposal: TaskProposal,
  assessment: CriterionAssessment,
) {
  try {
    shapeDefinition("CriterionAssessment", assessment);
  } catch {
    throw Error("INVALID_ACCEPTANCE_ASSESSMENT");
  }
  for (const p of assessment.pointers ?? []) {
    if (p.kind === "artifact") assertPath(p.path);
    if (p.kind === "material") {
      const source = materialSource(proposal, p.material);
      if (!source || p.start >= p.end || p.end > source.bytes)
        throw Error("INVALID_MATERIAL_RANGE");
    }
  }
}
