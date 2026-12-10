import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  copyFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const REPO_ROOT = fileURLToPath(new URL("../../..", import.meta.url));

test("docs check ignores untracked reports but rejects tracked broken links and forbidden ja/fr dirs", () => {
  const root = mkdtempSync(join(tmpdir(), "secretary-docs-check-"));
  const run = (command: string, args: string[]) => {
    const result = spawnSync(command, args, { cwd: root, encoding: "utf8" });
    assert.ifError(result.error);
    return result;
  };
  const git = (...args: string[]) => {
    const result = run("git", args);
    assert.equal(result.status, 0, result.stderr);
  };
  try {
    for (const dir of [
      "src/pi_secretary/scripts",
      "docs/tui",
      "test_case/offline",
    ])
      mkdirSync(join(root, dir), { recursive: true });
    const script = "src/pi_secretary/scripts/check-docs.py";
    copyFileSync(
      new URL("../../../" + script, import.meta.url),
      join(root, script),
    );
    writeFileSync(join(root, "README.md"), "[Guide](docs/guide.md)\n");
    writeFileSync(join(root, "docs/guide.md"), "# Guide\n");
    writeFileSync(join(root, "docs/migration-map.json"), "{}\n");
    const requirements = "docs/tui/requirements-and-backend-plan.md";
    const coverage = "docs/tui/api-coverage.md";
    writeFileSync(
      join(root, requirements),
      "[API coverage](api-coverage.md)\n",
    );
    writeFileSync(join(root, coverage), "# Coverage\n");
    for (const [name, target] of [
      ["README.zh-CN.md", "docs/tui/requirements-and-backend-plan.md"],
      ["docs/README.md", "tui/requirements-and-backend-plan.md"],
    ])
      writeFileSync(join(root, name), `[TUI requirements](${target})\n`);
    // Spaces and newlines must not split a filename returned by Git.
    const report = "test_case/local report\nfixture.md";
    writeFileSync(join(root, report), "[Broken](missing-evidence.txt)\n");
    git("init", "--quiet");
    git("add", "README.md", "README.zh-CN.md", "docs");
    let result = run("python3", [script]);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(JSON.parse(result.stdout).markdown_files, 6);
    // Forbidden docs/ja and docs/fr directories or files must be rejected.
    mkdirSync(join(root, "docs/ja"), { recursive: true });
    writeFileSync(join(root, "docs/ja/guide.md"), "# Stale ja\n");
    mkdirSync(join(root, "docs/fr"), { recursive: true });
    writeFileSync(join(root, "docs/fr/guide.md"), "# Stale fr\n");
    result = run("python3", [script]);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.deepEqual(JSON.parse(result.stdout).errors, [
      "forbidden localized directory exists: docs/ja",
      "forbidden localized directory exists: docs/fr",
    ]);
    rmSync(join(root, "docs/ja"), { recursive: true, force: true });
    rmSync(join(root, "docs/fr"), { recursive: true, force: true });
    result = run("python3", [script]);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    // Current TUI pages remain mandatory even if an accidental deletion is staged.
    git("rm", "--force", coverage);
    result = run("python3", [script]);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.deepEqual(JSON.parse(result.stdout).errors, [
      `${requirements}: api-coverage.md`,
      "missing current TUI document: docs/tui/api-coverage.md",
    ]);
    writeFileSync(join(root, coverage), "# Coverage\n");
    git("add", coverage);
    writeFileSync(join(root, "docs/README.md"), "# No current navigation\n");
    result = run("python3", [script]);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.deepEqual(JSON.parse(result.stdout).errors, [
      "missing current TUI navigation: docs/README.md",
    ]);
    writeFileSync(
      join(root, "docs/README.md"),
      "[TUI](tui/requirements-and-backend-plan.md)\n",
    );
    rmSync(join(root, "README.zh-CN.md"));
    result = run("python3", [script]);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.deepEqual(JSON.parse(result.stdout).errors, [
      "missing tracked document: README.zh-CN.md",
      "missing current TUI navigation: README.zh-CN.md",
    ]);
    writeFileSync(
      join(root, "README.zh-CN.md"),
      "[TUI requirements](docs/tui/requirements-and-backend-plan.md)\n",
    );
    git("add", report);
    result = run("python3", [script]);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.deepEqual(JSON.parse(result.stdout).errors, [
      `${report}: missing-evidence.txt`,
    ]);
    writeFileSync(join(root, report), "[Guide](../docs/guide.md)\n");
    result = run("python3", [script]);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    writeFileSync(join(root, "docs/guide.md"), "[Broken](missing.md)\n");
    result = run("python3", [script]);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.deepEqual(JSON.parse(result.stdout).errors, [
      "docs/guide.md: missing.md",
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("localize-docs --check keeps 4-lang root READMEs, bilingual docs/en only, and rejects docs/ja or docs/fr", () => {
  const script = "src/pi_secretary/scripts/localize-docs.py";
  assert.equal(existsSync(join(REPO_ROOT, "docs/ja")), false);
  assert.equal(existsSync(join(REPO_ROOT, "docs/fr")), false);

  const checkResult = spawnSync("python3", [script, "--check"], {
    cwd: REPO_ROOT,
    encoding: "utf8",
  });
  assert.ifError(checkResult.error);
  assert.equal(
    checkResult.status,
    0,
    checkResult.stdout + checkResult.stderr,
  );
  // --check must never regenerate docs/ja or docs/fr.
  assert.equal(existsSync(join(REPO_ROOT, "docs/ja")), false);
  assert.equal(existsSync(join(REPO_ROOT, "docs/fr")), false);

  // Root READMEs retain 4-language navigation; ja/fr technical links resolve to docs/en/.
  const rootNav =
    "[English](README.md) | [日本語](README.ja.md) | [Français](README.fr.md) | [中文](README.zh-CN.md)";
  for (const name of ["README.md", "README.ja.md", "README.fr.md"]) {
    const content = readFileSync(join(REPO_ROOT, name), "utf8");
    assert.ok(content.includes(rootNav), `${name} missing 4-language nav bar`);
  }
  for (const name of ["README.ja.md", "README.fr.md"]) {
    const content = readFileSync(join(REPO_ROOT, name), "utf8");
    assert.ok(
      content.includes("(docs/en/operations.md#development-checks)"),
      `${name} should link to docs/en/operations.md#development-checks`,
    );
    assert.ok(
      content.includes("(docs/en/architecture.md)"),
      `${name} should link to docs/en/architecture.md`,
    );
    assert.ok(
      content.includes("(docs/en/README.md)"),
      `${name} should link to docs/en/README.md`,
    );
    assert.equal(
      content.includes("docs/ja/"),
      false,
      `${name} must not link to docs/ja/`,
    );
    assert.equal(
      content.includes("docs/fr/"),
      false,
      `${name} must not link to docs/fr/`,
    );
  }

  // Non-root docs/en pages emit bilingual nav bars only.
  const enArch = readFileSync(
    join(REPO_ROOT, "docs/en/architecture.md"),
    "utf8",
  );
  assert.ok(enArch.includes("[English](architecture.md) | [中文](../architecture.md)"));
  assert.equal(enArch.includes("[日本語]("), false);
  assert.equal(enArch.includes("[Français]("), false);

  // Manifest outputs include only root README.{md,ja.md,fr.md} and docs/en/**.
  const manifest = JSON.parse(
    readFileSync(join(REPO_ROOT, "docs/i18n/manifest.json"), "utf8"),
  ) as { outputs: string[]; source_sha256: Record<string, string> };
  for (const out of manifest.outputs) {
    assert.equal(out.startsWith("docs/ja/"), false, `unexpected ja output: ${out}`);
    assert.equal(out.startsWith("docs/fr/"), false, `unexpected fr output: ${out}`);
  }

  // Isolated copy verifies --check rejects forbidden dirs and wrong translation tuple lengths.
  const tempRoot = mkdtempSync(join(tmpdir(), "secretary-localize-check-"));
  const copyRel = (rel: string) => {
    const dst = join(tempRoot, rel);
    mkdirSync(dirname(dst), { recursive: true });
    copyFileSync(join(REPO_ROOT, rel), dst);
  };
  try {
    copyRel(script);
    copyRel("docs/i18n/translations.json");
    copyRel("docs/i18n/manifest.json");
    for (const rel of Object.keys(manifest.source_sha256)) copyRel(rel);
    for (const rel of manifest.outputs) copyRel(rel);

    let res = spawnSync("python3", [script, "--check"], {
      cwd: tempRoot,
      encoding: "utf8",
    });
    assert.equal(res.status, 0, res.stdout + res.stderr);

    // Reject leftover docs/ja directory.
    mkdirSync(join(tempRoot, "docs/ja"), { recursive: true });
    writeFileSync(join(tempRoot, "docs/ja/README.md"), "# Stale\n");
    res = spawnSync("python3", [script, "--check"], {
      cwd: tempRoot,
      encoding: "utf8",
    });
    assert.equal(res.status, 1, res.stdout + res.stderr);
    assert.match(res.stderr, /Forbidden localized directories present: docs\/ja/);
    rmSync(join(tempRoot, "docs/ja"), { recursive: true, force: true });

    // Reject non-root translation unit carrying unused ja/fr entries.
    const catalogPath = join(tempRoot, "docs/i18n/translations.json");
    const catalog = JSON.parse(readFileSync(catalogPath, "utf8")) as Record<
      string,
      string[]
    >;
    const nonRootKey = Object.keys(catalog).find((k) => catalog[k].length === 1);
    assert.ok(nonRootKey, "expected at least one 1-element non-root unit");
    catalog[nonRootKey] = [catalog[nonRootKey][0], "extra-ja", "extra-fr"];
    writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + "\n");
    res = spawnSync("python3", [script, "--check"], {
      cwd: tempRoot,
      encoding: "utf8",
    });
    assert.equal(res.status, 1, res.stdout + res.stderr);
    assert.match(res.stderr, /Invalid translation unit length/);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});
