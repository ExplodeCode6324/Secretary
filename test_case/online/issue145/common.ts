import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { budgetEnv, pressure } from "../issue144/workload.ts";
import { loadProviderKey } from "../issue144/facility.ts";
import wp0 from "../../../docs/fix/evidence/issue145-consciousness-alignment/wp0-cases.json" with { type: "json" };
import { omissionCases } from "./omission.ts";
export const omission = process.env.WP6_OMISSION === "1";
// WP0 remains immutable evidence. Pin the current harness independently
// and keep both expanded scenario hashes below unchanged.
export const corpus = {
  ...wp0,
  cases: omission ? [...wp0.cases, ...omissionCases] : wp0.cases,
  pressure: {
    ...wp0.pressure,
    fileSHA256:
      "650191a1dd5e51d8ec12587d893fc0c249640eba56caec2f1411ce0abeb6d180",
  },
  env: {
    ...budgetEnv,
    SECRETARY_TASK_CONTEXT_WINDOW: "65536",
    SECRETARY_TASK_OUTPUT_TOKENS: "4096",
    SECRETARY_TOOL_GROWTH_RESERVE: "4096",
    SECRETARY_CONTEXT_SAFETY_RATIO: "0.05",
    SECRETARY_COMPACTION_TARGET: "0.3",
    SECRETARY_COMPACTION_THRESHOLD: "0.6",
    SECRETARY_COMPACTION_FORCED_THRESHOLD: "0.8",
    SECRETARY_MEMORY_UPDATE_TURNS: "2",
    SECRETARY_MEMORY_UPDATE_SECONDS: "86400",
    SECRETARY_MEMORY_MIN_INTERVAL_SECONDS: "1",
    SECRETARY_WORLD_RECALL: "shadow",
    SECRETARY_WORLD_PROFILE: "off",
  },
};
export const hash = (s: Buffer | string) =>
  createHash("sha256").update(s).digest("hex");
export const digest = (o: unknown) => hash(JSON.stringify(o));
export const read = (file: string) => JSON.parse(fs.readFileSync(file, "utf8"));
export function seal(file: string, value: unknown) {
  const fd = fs.openSync(file, "wx", 0o600);
  try {
    fs.writeFileSync(fd, JSON.stringify(value));
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  const d = fs.openSync(path.dirname(file), "r");
  try {
    fs.fsyncSync(d);
  } finally {
    fs.closeSync(d);
  }
}
export const run = (cmd: string, args: string[], cwd = process.cwd()) =>
  execFileSync(cmd, args, { cwd, encoding: "utf8", maxBuffer: 1 << 26 }).trim();
export function owned(dir: string) {
  const st = fs.lstatSync(dir);
  assert.equal(fs.realpathSync(dir), dir);
  assert(
    st.isDirectory() &&
      st.uid === process.getuid!() &&
      (st.mode & 0o777) === 0o700,
    "NOT_PRIVATE",
  );
  return dir;
}
export function key() {
  const root = process.env.WP6_KEYS!;
  assert.equal(fs.realpathSync(root), root);
  assert.equal(run("git", ["rev-parse", "--show-toplevel"], root), root);
  assert.equal(run("git", ["symbolic-ref", "--short", "HEAD"], root), "main");
  assert.equal(
    run("git", ["check-ignore", ".local/test-credentials/"], root),
    ".local/test-credentials/",
  );
  assert.equal(
    fs.statSync(
      path.join(root, ".local/test-credentials/.env.Secretary_test_deepseek"),
    ).nlink,
    1,
  );
  return loadProviderKey(root);
}
export const steps = (id: string) =>
  corpus.cases
    .find((c) => c.id === id)!
    .steps.map(
      ([op, ...args]) =>
        [
          op,
          ...args.map((v) => (op === "pressure" ? pressure(String(v)) : v)),
        ] as [string, string | number, string],
    );
export function inputs() {
  const cases = hash(
    fs.readFileSync(
      "docs/fix/evidence/issue145-consciousness-alignment/wp0-cases.json",
    ),
  );
  assert.equal(
    cases,
    "83909e88c4cd5c2046a5d289c5236a9c9bfeedd672e154ecc076a98461617f53",
  );
  assert.equal(
    hash(fs.readFileSync(corpus.pressure.path)),
    corpus.pressure.fileSHA256,
  );
  const expanded = digest(
    Object.fromEntries(
      corpus.cases.map(({ id }) => [
        id,
        steps(id).map(([op, ...args]) => [
          op,
          ...args.map((v) => (typeof v === "string" ? hash(v) : v)),
        ]),
      ]),
    ),
  );
  assert.equal(
    expanded,
    omission
      ? "df8a345534fe312586fca3a588060bc6a08ffcf68cd1b58691d6bd34863b46e6"
      : "04f0df91f3415b63b30649ea3b06b378ef804a3ebdb6e9a91bb5be45d628bdbb",
  );
  return { cases, expanded };
}
export function manifest(dir: string) {
  return Object.fromEntries(
    fs
      .readdirSync(dir, { recursive: true, encoding: "utf8" })
      .sort()
      .flatMap((name) => {
        const file = path.join(dir, name);
        const stat = fs.lstatSync(file);
        assert(!stat.isSymbolicLink(), "UNSAFE_LINK");
        return stat.isFile() ? [[name, hash(fs.readFileSync(file))]] : [];
      }),
  );
}
export class Guard {
  last = "";
  count = 0;
  check(progress: string) {
    this.count = progress === this.last ? this.count + 1 : 1;
    this.last = progress;
    assert(this.count <= 4, "NO_PROGRESS");
  }
}
export const stamp = () => new Date().toISOString();
