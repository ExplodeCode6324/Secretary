import assert from "node:assert/strict";
import test from "node:test";
import type { App } from "../../../src/pi_secretary/src/app.ts";
import type { WorkItem } from "../../../src/pi_secretary/src/contracts.ts";
import { readLogSource } from "../../../src/pi_secretary/src/memory-sources.ts";
import { fixtureModel } from "../../../src/pi_secretary/src/model.ts";
import { hash, id } from "../../../src/pi_secretary/src/store.ts";
import {
  assertSummaryAuthorityPolicy,
  createSummaryPlan,
  parseSummarySegment,
  revalidateSummaryOutput,
  type SummaryCandidate,
} from "../../../src/pi_secretary/src/summary.ts";
import {
  outputFeedback,
  OutputError,
} from "../../../src/pi_secretary/src/summary-output.ts";
import { summaryAuthorities } from "../../../src/pi_secretary/src/summary-authority.ts";
import { input } from "../issue145/helpers/wp4.ts";
import {
  countStream,
  itemCandidate,
  withApp,
} from "../issue147/helpers/regression-harness.ts";

const oldValue = "paper notebook";
const replacement = "cloth notebook";
const note = "Print constraint_additions on the spine.";
const quote = "Replace paper notebook with cloth notebook.";
const model = { ...fixtureModel, contextWindow: 200000, maxTokens: 16384 };
const historical = "Use blue binding.";
async function context(
  app: App,
  state: WorkItem["state"] = "OPEN",
  constraints = [oldValue],
) {
  const { store } = app;
  const before = await input(app, historical);
  const source = quote + " " + note;
  const source_ref = await input(app, source);
  const refs = [store.eventById(source_ref)!.payload];
  const old = itemCandidate({
    item_id: id(),
    summary: "Notebook",
    state,
    revision: 4,
    constraints,
    source_refs: refs,
  });
  const candidate = { items: [old], completed: 0 };
  const options = {
    model,
    refs,
    items: [old],
    commitments: [],
    sources: [{ id: source_ref, text: source }],
    authorities: summaryAuthorities(store, [old], [source_ref]),
  };
  const plan = createSummaryPlan({ ...options, ordinary: true });
  const legacy = {
    ...createSummaryPlan(options),
    addition_feedback_hash: plan.addition_feedback_hash,
  };
  const loopID = id();
  const parse = (
    value: unknown,
    frozen = plan,
    prior: SummaryCandidate = candidate,
  ) =>
    parseSummarySegment({
      store,
      refs,
      loopID,
      attempt: 1,
      ordinary: true,
      candidate: prior,
      plan: frozen,
      text: JSON.stringify(value),
    });
  const edit = {
    item_id: old.item_id,
    constraint: oldValue,
    source_quote: quote,
    source_ref,
  };
  const changed = { ...old, constraints: [replacement] };
  return {
    before,
    source_ref,
    old,
    edit,
    changed,
    plan,
    legacy,
    parse,
    options,
  };
}

test("ordinary root operations retain only host authority and revalidate the original quote", () =>
  withApp(
    "ordinary-authority-",
    countStream().stream,
    async ({ app }) => {
      const { old, edit, changed, parse, plan, before } = await context(app);
      const echo = {
        authority: { kind: "SETTINGS" },
        revision: 100,
        state: "CANCELLED",
        obligation_scope: "Other",
        extra: true,
      };
      const value = {
        items: [{ ...changed, ...echo }],
        constraint_retractions: [{ ...edit, ...echo }],
        ...echo,
      };
      const result = parse(value);
      assert.equal(result.items[0].state, "OPEN");
      assert.equal(result.items[0].revision, 4);
      assert.deepEqual(result.items[0].constraints, [replacement]);
      for (const change of [
        result.constraint_additions![0],
        result.constraint_retractions![0],
      ]) {
        assert.equal(change.authority?.kind, "MASTER_ORIGINAL");
        assert.equal(change.segment, 0);
        for (const key of ["state", "obligation_scope", "revision", "extra"])
          assert.ok(!(key in change));
      }
      revalidateSummaryOutput(app.store, plan, result, [old]);
      const damaged = structuredClone(result);
      damaged.constraint_retractions![0].source_quote = "fabrication";
      assert.throws(
        () => revalidateSummaryOutput(app.store, plan, damaged, [old]),
        /SUMMARY_OUTPUT_EVIDENCE_MISMATCH/,
      );
      const add = { ...edit, constraint: replacement, ...echo };
      const explicit = parse({ ...value, constraint_additions: [add] });
      assert.equal(explicit.constraint_additions!.length, 1);
      for (const source_ref of ["", " ", null, 1, [], before, id()]) {
        assert.throws(
          () =>
            parse({
              ...value,
              constraint_retractions: [{ ...edit, source_ref }],
            }),
          /SUMMARY_INVALID_CONSTRAINT_RETRACTION/,
        );
        assert.throws(
          () =>
            parse({ ...value, constraint_additions: [{ ...add, source_ref }] }),
          /SUMMARY_INVALID_CONSTRAINT_ADDITION/,
        );
      }
      for (const bad of [
        { source_quote: "" },
        { source_quote: " " },
        { source_quote: "missing" },
        { constraint: "other" },
        { item_id: id() },
      ]) {
        assert.throws(
          () =>
            parse({ ...value, constraint_retractions: [{ ...edit, ...bad }] }),
          /SUMMARY_INVALID_CONSTRAINT_RETRACTION/,
        );
      }
      for (const key of ["constraint_additions", "constraint_retractions"]) {
        for (const bad of [null, {}, [null], [{}], Array(17).fill(edit)]) {
          assert.throws(
            () => parse({ items: [old], [key]: bad }),
            /SUMMARY_INVALID_CONSTRAINT/,
          );
        }
        for (const bad of [
          { items: [{ ...old, [key]: [] }] },
          { items: [old], wrapper: [{ nested: { [key]: [] } }] },
          { ...value, constraint_retractions: [{ ...edit, [key]: [] }] },
        ]) {
          assert.throws(() => parse(bad), /SUMMARY_CONSTRAINT_PLACEMENT/);
        }
      }
      assert.throws(
        () => parse({ items: [old], constraint_retractions: [edit] }),
        /SUMMARY_CONFLICTING_CONSTRAINT/,
      );
      assert.throws(
        () => parse({ ...value, constraint_additions: [edit] }),
        /SUMMARY_CONFLICTING_CONSTRAINT/,
      );
      assert.throws(
        () => parse({ items: [old, old] }),
        /SUMMARY_DUPLICATE_ITEM_ID/,
      );
      for (const item_id of ["", null, 0, id()])
        assert.throws(
          () => parse({ items: [{ ...old, item_id }] }),
          /SUMMARY_INVALID_ITEM_ID/,
        );
      assert.throws(
        () =>
          parse({ items: [{ ...old, constraints: Array(17).fill(oldValue) }] }),
        /MEMORY_FIELD_LIMIT/,
      );
      assert.throws(
        () =>
          parse({
            items: [{ ...old, summary: "x".repeat(plan.max_candidate_bytes) }],
          }),
        /SUMMARY_AGGREGATE_LIMIT/,
      );
      assert.throws(() => parse({ items: [{ ...old, tier: "BACKGROUND" }] }));
      assert.deepEqual(parse({ items: [changed] }).items[0].constraints, [
        oldValue,
        replacement,
      ]);
    },
    { model },
  ));

test("only new items may cite their own constraints, and every explicit citation counts", () =>
  withApp(
    "ordinary-citations-",
    countStream().stream,
    async ({ app }) => {
      const { old, edit, parse, before, plan } = await context(app);
      const { item_id, ...fresh } = {
        ...old,
        constraints: [note],
        summary: note,
      };
      const citation = {
        constraint: note,
        source_quote: note,
        source_ref: edit.source_ref,
        authority: { kind: "SETTINGS" },
      };
      const cited = (entry: unknown) => ({
        items: [{ ...fresh, constraint_sources: entry }],
      });
      for (const value of [
        { items: [fresh] },
        cited([citation]),
        cited([{ ...citation, source_ref: undefined }]),
      ]) {
        const result = parse(value);
        assert.notEqual(result.items[0].item_id, item_id);
        assert.equal(
          result.constraint_additions![0].authority?.kind,
          "MASTER_ORIGINAL",
        );
        revalidateSummaryOutput(app.store, plan, result, [old]);
      }
      assert.throws(
        () => parse({ items: [fresh], constraint_sources: [citation] }),
        /SUMMARY_CONSTRAINT_PLACEMENT/,
      );
      assert.throws(
        () => parse({ items: [{ ...old, constraint_sources: [] }] }),
        /SUMMARY_CONSTRAINT_PLACEMENT/,
      );
      assert.throws(
        () =>
          parse({
            items: [fresh],
            constraint_additions: [{ ...edit, constraint_sources: [] }],
          }),
        /SUMMARY_CONSTRAINT_PLACEMENT/,
      );
      for (const entry of [
        null,
        {},
        [null],
        [{}],
        Array(17).fill(citation),
        ...[
          { constraint: "wrong" },
          { source_ref: "" },
          { source_ref: null },
          { source_quote: " " },
          { item_id },
        ].map((bad) => [{ ...citation, ...bad }]),
      ])
        assert.throws(
          () => parse(cited(entry)),
          /SUMMARY_INVALID_NEW_CONSTRAINT_SOURCE/,
        );
      for (const bad of [
        { source_ref: before },
        { source_ref: id() },
        { source_quote: "fabrication" },
      ]) {
        for (const entries of [
          [{ ...citation, ...bad }],
          [citation, { ...citation, ...bad }],
        ]) {
          assert.throws(
            () => parse(cited(entries)),
            /SUMMARY_UNAUTHORIZED_NEW_CONSTRAINT/,
          );
        }
      }
    },
    { model },
  ));

for (const state of ["COMPLETED", "CANCELLED"] as const)
  test(
    state +
      " edits fail before projection, legacy values and the v5 parser are preserved",
    () =>
      withApp(
        "ordinary-terminal-",
        countStream().stream,
        async ({ app }) => {
          const values = [
            oldValue,
            ...Array.from({ length: 17 }, (_, i) => "keep " + i),
          ];
          const { old, edit, changed, parse, legacy } = await context(
            app,
            state,
            values,
          );
          const plain = { ...old, constraints: [] };
          for (const constraints of [[], [values[5], values[2], values[0]]])
            assert.deepEqual(
              parse({ items: [{ ...old, constraints }] }).items[0].constraints,
              values,
            );
          const mixed = {
            items: [
              {
                ...changed,
                state: "OPEN",
                obligation_scope: "Other",
                constraint_retractions: [edit],
              },
            ],
          };
          const oldResult = parse(mixed, legacy);
          assert.deepEqual(oldResult.items[0].constraints, [
            ...values,
            replacement,
          ]);
          assert.equal(oldResult.ordinary_output_hash, undefined);
          assert.throws(
            () => parse(mixed),
            (reason: OutputError) => {
              assert.match(reason.message, /SUMMARY_CONSTRAINT_PLACEMENT/);
              assert.match(reason.message, /SUMMARY_TERMINAL_CONSTRAINT/);
              return true;
            },
          );
          for (const value of [
            { items: [changed] },
            { items: [plain], constraint_retractions: [edit] },
            {
              items: [{ ...plain, constraints: [oldValue] }],
              constraint_additions: [edit],
            },
            { items: [{ ...plain, constraint_additions: [edit] }] },
          ])
            assert.throws(() => parse(value), /SUMMARY_TERMINAL_CONSTRAINT/);
        },
        { model },
      ),
  );

test("ordinary supplements require their own sourced addition for replacements", () =>
  withApp(
    "ordinary-supplement-",
    countStream().stream,
    async ({ app }) => {
      const { old, edit, changed, options, parse } = await context(app);
      const { store } = app;
      const row = readLogSource(store, edit.source_ref);
      const fragment = {
        role: "older_original" as const,
        status: row.status,
        reason: "history",
        ref: row.ref!,
        text: row.body!,
        body_hash: row.body_hash!,
        item_ids: [old.item_id],
        offset: 0,
        end: Array.from(row.body!).length,
        original_event_ids: row.original_event_ids,
        complete: true,
        required: true,
      };
      const plan = createSummaryPlan({
        ...options,
        ordinary: true,
        sources: [],
        supplements: [fragment],
        authorities: summaryAuthorities(store, [old], [], [fragment]),
      });
      const first = parse({ items: [old] }, plan);
      const value = { items: [changed], constraint_retractions: [edit] };
      const unsourced = parse(value, plan, first);
      assert.deepEqual(unsourced.constraint_additions, []);
      assert.deepEqual(unsourced.items[0].constraints, [replacement]);
      const authorized = parse(
        {
          ...value,
          constraint_additions: [{ ...edit, constraint: replacement }],
        },
        plan,
        first,
      );
      assert.equal(
        authorized.constraint_additions![0].source_ref,
        edit.source_ref,
      );
      revalidateSummaryOutput(store, plan, authorized, [old]);
    },
    { model },
  ));

test("ordinary marker, feedback and prompt are inseparable and hints never echo the error", () =>
  withApp(
    "ordinary-freeze-",
    countStream().stream,
    async ({ app }) => {
      const { plan, legacy, old, parse } = await context(app);
      for (const variant of [
        { ordinary_output: undefined },
        { ordinary_output: { ...plan.ordinary_output!, hash: "bad" } },
        { ordinary_output: { ...plan.ordinary_output!, version: "unknown" } },
        { addition_feedback_hash: undefined },
        { system_hash: undefined },
        { system: legacy.system, system_hash: hash(legacy.system) },
      ])
        assert.throws(
          () =>
            assertSummaryAuthorityPolicy(
              app.store,
              { ...plan, ...variant },
              [],
            ),
          /SUMMARY_OUTPUT_CONTRACT_MISMATCH/,
        );
      const damaged = {
        ...parse({ items: [old] }),
        ordinary_output_hash: undefined,
      };
      assert.throws(
        () => revalidateSummaryOutput(app.store, plan, damaged, [old]),
        /SUMMARY_OUTPUT_CHECKPOINT_MISMATCH/,
      );
      const hint = outputFeedback(
        [
          "SUMMARY_CONSTRAINT_PLACEMENT",
          "SUMMARY_TERMINAL_CONSTRAINT",
          "SUMMARY_INVALID_ITEM_ID",
          "SUMMARY_CONFLICTING_CONSTRAINT",
          "SUMMARY_INVALID_CONSTRAINT_ADDITION",
          "private sample",
          old.item_id,
          quote,
        ].join(" "),
        true,
      )!;
      assert.ok(hint.length <= 512);
      for (const word of [
        "Root only",
        "COMPLETED/CANCELLED",
        "previous item_id",
        "source_quote",
        "Mirror",
        "retracted",
        "conflicts",
      ])
        assert.ok(hint.includes(word));
      for (const word of ["private sample", old.item_id, quote])
        assert.ok(!hint.includes(word));
      assert.equal(outputFeedback(null), null);
      assert.doesNotMatch(
        outputFeedback("provider error private sample")!,
        /private sample|Mirror/,
      );
    },
    { model },
  ));
