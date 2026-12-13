import type {
  AcceptanceChecks,
  CriterionAssessment,
  CriterionResult,
} from "../../../../src/pi_secretary/src/contracts.ts";
import type { CriterionView } from "../../../../src/pi_secretary/src/api/contracts.ts";
import { hash } from "../../../../src/pi_secretary/src/store.ts";

// Synthetic examples for producers, the #127 reader and the offline harness.
// The live Main acceptance run must originate its own proposal and checks.
export const requirements = [
  "Deliver report.json with a numeric total of 42",
  "Deliver the restricted second file",
  "Reserve presentation quality for Master",
];
export const checks: AcceptanceChecks = [
  {
    id: "C1",
    coverage: "full",
    checks: [
      { kind: "json_equals", path: "report.json", field: "total", value: 42 },
    ],
  },
  { id: "C2", checks: [{ kind: "artifact_exists", path: "second.txt" }] },
];
export const claims: CriterionAssessment[] = [
  {
    id: "C1",
    met: true,
    evidence: "Registered the report",
    pointers: [{ kind: "artifact", path: "report.json" }],
  },
  { id: "C2", met: false, evidence: "Restricted by the assignment" },
  { id: "C3", met: "MASTER_JUDGMENT", evidence: "Awaiting Master" },
];
export const material = "证据: alpha";
const quote = "alpha";
const start = Buffer.byteLength("证据: ");
const end = start + Buffer.byteLength(quote);
const operation_id = "00000000-0000-4000-8000-000000000004";
export const referenceChecks: AcceptanceChecks = [
  {
    id: "C1",
    checks: [{ kind: "material_contains", material: "M1", text: quote }],
  },
  {
    id: "C2",
    coverage: "full",
    checks: [{ kind: "operation_stdout", command: "printf OK", stdout: "OK" }],
  },
];
export const referenceClaims: CriterionAssessment[] = [
  {
    id: "C1",
    met: true,
    evidence: "Quoted the supplied material",
    pointers: [{ kind: "material", material: "M1", start, end }],
  },
  {
    id: "C2",
    met: true,
    evidence: "See operation",
    pointers: [{ kind: "operation", operation_id }],
  },
];
export const sourceResult: CriterionResult = {
  id: "C1",
  requirement: "Locate the quote and evaluate its credibility",
  task_id: "00000000-0000-4000-8000-000000000001",
  execution_id: "00000000-0000-4000-8000-000000000002",
  result_id: "00000000-0000-4000-8000-000000000003",
  proposal_version: hash("fixture proposal"),
  detail_version: hash("fixture detail"),
  claim: referenceClaims[0],
  coverage: "partial",
  checks: [
    {
      predicate: referenceChecks[0].checks[0],
      outcome: "PASS",
      reason: "MATCH",
      evidence: {
        kind: "material",
        material: "M1",
        content_version: hash(material),
        bytes: String(Buffer.byteLength(material)),
        start,
        end,
      },
    },
  ],
  status: "NOT_VERIFIED",
  reason: "PARTIAL_COVERAGE",
  uncovered: ["Credibility"],
  checked_at: "2026-12-13T00:00:00.000Z",
};
export const sourceView: CriterionView = {
  ...sourceResult,
  delivery_status: sourceResult.status,
  observed_at: "2026-12-13T00:05:00.000Z",
};
