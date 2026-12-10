import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { Execution } from "./contracts.ts";
import { noLinks, overlaps } from "./scopes.ts";
import { root as repoRoot, type Store } from "./store.ts";

export type TaskSandboxSpec =
  | {
      kind: "seatbelt";
      binary: string;
      profile_path: string;
    }
  | {
      kind: "landlock";
      rw_paths: string[];
      ro_paths: string[];
      ro_files: string[];
      dev_rw_paths: string[];
      blocked_tcp_ports: number[];
    };

export type PreparedTaskSandbox = {
  home: string;
  tmp: string;
  sandbox: TaskSandboxSpec;
  cleanup: () => void;
};

const corePorts = new WeakMap<Store, Set<number>>();

export function registerCorePort(store: Store, port: number) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) return;
  let ports = corePorts.get(store);
  if (!ports) corePorts.set(store, (ports = new Set()));
  ports.add(port);
}

export function unregisterCorePort(store: Store, port: number) {
  corePorts.get(store)?.delete(port);
}

export function canonicalizeMaybeMissing(target: string): string {
  const resolved = path.resolve(target);
  const missing: string[] = [];
  let cursor = resolved;
  while (true) {
    try {
      const real = fs.realpathSync(cursor);
      return missing.length ? path.join(real, ...missing.reverse()) : real;
    } catch {
      const parent = path.dirname(cursor);
      if (parent === cursor) return resolved;
      missing.push(path.basename(cursor));
      cursor = parent;
    }
  }
}

function parsePortFromUrl(raw: string | undefined): number | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.port) {
      const p = Number(parsed.port);
      if (Number.isInteger(p) && p >= 1 && p <= 65535) return p;
    }
    if (parsed.protocol === "postgres:" || parsed.protocol === "postgresql:")
      return 5432;
  } catch {
    /* Ignore malformed URLs. */
  }
  return null;
}

function readRuntimeMeta(): Record<string, unknown> | null {
  const candidates = [
    process.env.SECRETARY_RUNTIME_FILE,
    path.join(repoRoot, ".local", "runtime.json"),
  ].filter((v): v is string => !!v);
  for (const file of candidates) {
    try {
      const raw = JSON.parse(fs.readFileSync(file, "utf8"));
      if (raw && typeof raw === "object") return raw as Record<string, unknown>;
    } catch {
      /* Optional runtime metadata. */
    }
  }
  return null;
}

export function blockedLoopbackPorts(store: Store): number[] {
  const ports = new Set<number>([5432]);
  for (const p of corePorts.get(store) ?? []) ports.add(p);
  try {
    const endpoint = JSON.parse(
      fs.readFileSync(path.join(store.dir, "core-endpoint.json"), "utf8"),
    ) as { url?: string };
    const p = parsePortFromUrl(endpoint.url);
    if (p) ports.add(p);
  } catch {
    /* No core-endpoint.json yet. */
  }
  const pgPort = Number(process.env.PGPORT);
  if (Number.isInteger(pgPort) && pgPort >= 1 && pgPort <= 65535)
    ports.add(pgPort);
  const envDbPort = parsePortFromUrl(process.env.SECRETARY_DATABASE_URL);
  if (envDbPort) ports.add(envDbPort);
  const meta = readRuntimeMeta();
  if (meta) {
    for (const key of ["database_url", "dsn", "core_url"]) {
      const p = parsePortFromUrl(
        typeof meta[key] === "string" ? (meta[key] as string) : undefined,
      );
      if (p) ports.add(p);
    }
    for (const key of ["postgres_port", "pg_port", "core_port"]) {
      const p = Number(meta[key]);
      if (Number.isInteger(p) && p >= 1 && p <= 65535) ports.add(p);
    }
  }
  return [...ports].sort((a, b) => a - b);
}

export function sensitiveHostPaths(store: Store): string[] {
  const denied = new Set<string>();
  const add = (p: string | undefined | null) => {
    if (!p || !p.trim()) return;
    denied.add(canonicalizeMaybeMissing(p));
  };
  const homes = new Set<string>();
  try {
    homes.add(os.homedir());
  } catch {}
  if (process.env.HOME) homes.add(process.env.HOME);
  for (const home of homes) {
    for (const rel of [
      ".ssh",
      ".aws",
      ".gnupg",
      path.join(".config", "gh"),
      ".pgpass",
      ".netrc",
      path.join("Library", "LaunchAgents"),
    ]) {
      add(path.join(home, rel));
    }
  }
  add(process.env.SECRETARY_CREDENTIALS_FILE);
  add(process.env.SECRETARY_RUNTIME_FILE);
  if (process.env.SECRETARY_DATA) {
    const dataReal = canonicalizeMaybeMissing(process.env.SECRETARY_DATA);
    const storeReal = canonicalizeMaybeMissing(store.dir);
    if (dataReal !== storeReal) add(dataReal);
  }
  add(path.join(repoRoot, ".local"));
  add(path.join(repoRoot, "local_postgres_data"));
  const meta = readRuntimeMeta();
  if (meta) {
    for (const key of [
      "credentials_file",
      "postgres_data_dir",
      "pgdata",
      "data_dir",
    ]) {
      if (typeof meta[key] === "string") add(meta[key] as string);
    }
  }
  return [...denied].sort();
}

export function assertTaskPathIsolated(
  store: Store,
  target: string,
  taskID: string,
) {
  const canonicalTarget = canonicalizeMaybeMissing(target);
  const storeReal = fs.realpathSync(store.dir);
  const taskWorkReal = canonicalizeMaybeMissing(
    path.join(storeReal, "workspaces", taskID, "work"),
  );
  if (overlaps(canonicalTarget, storeReal)) {
    const insideOwnWork =
      canonicalTarget === taskWorkReal ||
      canonicalTarget.startsWith(taskWorkReal + path.sep);
    if (!insideOwnWork) throw Error("WORLD_ISOLATION_VIOLATION");
    return;
  }
  for (const denied of sensitiveHostPaths(store)) {
    if (overlaps(canonicalTarget, denied))
      throw Error("WORLD_ISOLATION_VIOLATION");
  }
}

export function assertNoHardlinkIfExists(target: string) {
  let stat: fs.Stats;
  try {
    stat = fs.lstatSync(target);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }
  if (stat.isSymbolicLink()) throw Error("SYMLINK_REJECTED");
  if (stat.isFile() && stat.nlink > 1) throw Error("HARDLINK_REJECTED");
}

export function readRegularFileNoLinks(target: string): Buffer {
  noLinks(target);
  const fd = fs.openSync(target, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile()) throw Error("INVALID_RESOURCE");
    if (stat.nlink > 1) throw Error("HARDLINK_REJECTED");
    return fs.readFileSync(fd);
  } finally {
    fs.closeSync(fd);
  }
}

export function ensureExecutionDirs(store: Store, execution: Execution) {
  const storeReal = fs.realpathSync(store.dir);
  const execDir = path.join(
    storeReal,
    "workspaces",
    execution.task_id,
    "executions",
    execution.id,
  );
  const home = path.join(execDir, "home");
  const tmp = path.join(execDir, "tmp");
  noLinks(execDir);
  noLinks(home);
  noLinks(tmp);
  fs.mkdirSync(home, { recursive: true, mode: 0o700 });
  fs.mkdirSync(tmp, { recursive: true, mode: 0o700 });
  fs.chmodSync(home, 0o700);
  fs.chmodSync(tmp, 0o700);
  return {
    execDir: fs.realpathSync(execDir),
    home: fs.realpathSync(home),
    tmp: fs.realpathSync(tmp),
  };
}

function escapeSeatbelt(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function ancestorsUnderDenied(allowedPath: string, deniedRoots: string[]): string[] {
  const ancestors = new Set<string>();
  for (const denied of deniedRoots) {
    if (allowedPath === denied || !allowedPath.startsWith(denied + path.sep))
      continue;
    let cursor = path.dirname(allowedPath);
    while (cursor.length >= denied.length) {
      ancestors.add(cursor);
      if (cursor === denied) break;
      const parent = path.dirname(cursor);
      if (parent === cursor) break;
      cursor = parent;
    }
  }
  return [...ancestors];
}

export function buildSeatbeltProfile(options: {
  storeReal: string;
  taskRootReal: string;
  execHome: string;
  execTmp: string;
  deniedPaths: string[];
  blockedPorts: number[];
  programEntrypointReal?: string;
  pgSocketDirs?: string[];
}): string {
  const deniedRoots = [...new Set([options.storeReal, ...options.deniedPaths])].sort();
  const ancestorLiterals = new Set<string>();
  for (const allowed of [
    options.taskRootReal,
    options.execHome,
    options.execTmp,
    ...(options.programEntrypointReal ? [options.programEntrypointReal] : []),
  ]) {
    for (const a of ancestorsUnderDenied(allowed, deniedRoots))
      ancestorLiterals.add(a);
  }
  const lines: string[] = [
    "(version 1)",
    "(allow default)",
    "(deny process-info* (target others))",
    "(deny file-read* file-write*",
    ...deniedRoots.map((p) => `  (subpath "${escapeSeatbelt(p)}")`),
    ")",
  ];
  if (ancestorLiterals.size > 0) {
    lines.push(
      "(allow file-read-metadata",
      ...[...ancestorLiterals]
        .sort()
        .map((p) => `  (literal "${escapeSeatbelt(p)}")`),
      ")",
    );
  }
  lines.push(
    "(allow file-read* file-write*",
    `  (subpath "${escapeSeatbelt(options.taskRootReal)}")`,
    `  (subpath "${escapeSeatbelt(options.execHome)}")`,
    `  (subpath "${escapeSeatbelt(options.execTmp)}")`,
    ")",
  );
  if (options.programEntrypointReal) {
    lines.push(
      "(allow file-read-data file-read-metadata",
      `  (literal "${escapeSeatbelt(options.programEntrypointReal)}")`,
      ")",
    );
  }
  const netRules: string[] = [
    ...options.blockedPorts.map((p) => `  (remote tcp "localhost:${p}")`),
    '  (remote unix-socket (regex #"/.+\\.s\\.PGSQL\\..*"))',
    ...(options.pgSocketDirs ?? []).map(
      (dir) => `  (remote unix-socket (subpath "${escapeSeatbelt(dir)}"))`,
    ),
  ];
  if (netRules.length > 0) {
    lines.push("(deny network-outbound", ...netRules, ")");
  }
  return lines.join("\n") + "\n";
}

export function prepareTaskSandbox(
  store: Store,
  execution: Execution,
  options: {
    operationID: string;
    taskRoot: string;
    programEntrypoint?: string;
    platform?: NodeJS.Platform;
    seatbeltBinary?: string;
  },
): PreparedTaskSandbox {
  const platform = options.platform ?? process.platform;
  if (platform !== "darwin" && platform !== "linux")
    throw Error("TASK_SANDBOX_UNAVAILABLE");
  const storeReal = fs.realpathSync(store.dir);
  const taskRootReal = fs.realpathSync(options.taskRoot);
  const { execDir, home, tmp } = ensureExecutionDirs(store, execution);
  let programEntrypointReal: string | undefined;
  if (options.programEntrypoint) {
    programEntrypointReal = fs.realpathSync(options.programEntrypoint);
    const protectedStorePaths = [
      path.join(storeReal, "objects"),
      path.join(storeReal, "workspaces"),
      path.join(storeReal, "push-secrets"),
      path.join(storeReal, "core-endpoint.json"),
      path.join(storeReal, "owner.lock"),
      path.join(storeReal, "core.log"),
    ];
    const isJournal =
      path.dirname(programEntrypointReal) === storeReal &&
      path.basename(programEntrypointReal).startsWith("journal.jsonl");
    if (
      isJournal ||
      programEntrypointReal === storeReal ||
      protectedStorePaths.some((p) => overlaps(programEntrypointReal!, p))
    )
      throw Error("TASK_SANDBOX_UNAVAILABLE");
  }
  const blockedPorts = blockedLoopbackPorts(store);
  const deniedPaths = sensitiveHostPaths(store);

  if (platform === "darwin") {
    const binary = options.seatbeltBinary ?? "/usr/bin/sandbox-exec";
    try {
      fs.accessSync(binary, fs.constants.X_OK);
    } catch {
      throw Error("TASK_SANDBOX_UNAVAILABLE");
    }
    const pgSocketDirs: string[] = [];
    if (process.env.PGHOST && path.isAbsolute(process.env.PGHOST))
      pgSocketDirs.push(canonicalizeMaybeMissing(process.env.PGHOST));
    const profile = buildSeatbeltProfile({
      storeReal,
      taskRootReal,
      execHome: home,
      execTmp: tmp,
      deniedPaths,
      blockedPorts,
      programEntrypointReal,
      pgSocketDirs,
    });
    const profilePath = path.join(execDir, `sandbox-${options.operationID}.sb`);
    fs.writeFileSync(profilePath, profile, { mode: 0o600 });
    fs.chmodSync(profilePath, 0o600);
    return {
      home,
      tmp,
      sandbox: {
        kind: "seatbelt",
        binary,
        profile_path: profilePath,
      },
      cleanup: () => {
        try {
          fs.rmSync(profilePath, { force: true });
        } catch {}
      },
    };
  }

  const roPaths = new Set<string>([
    "/usr",
    "/bin",
    "/sbin",
    "/lib",
    "/lib64",
    "/etc",
    "/proc/self",
    "/sys",
    "/opt",
    "/run/systemd/resolve",
    path.dirname(process.execPath),
  ]);
  try {
    roPaths.add(path.dirname(fs.realpathSync(process.execPath)));
  } catch {}
  return {
    home,
    tmp,
    sandbox: {
      kind: "landlock",
      rw_paths: [taskRootReal, home, tmp],
      ro_paths: [...roPaths].filter((p) => !overlaps(p, storeReal)),
      ro_files: programEntrypointReal ? [programEntrypointReal] : [],
      dev_rw_paths: [
        "/dev/null",
        "/dev/zero",
        "/dev/urandom",
        "/dev/tty",
        "/dev/full",
      ],
      blocked_tcp_ports: blockedPorts,
    },
    cleanup: () => {},
  };
}
