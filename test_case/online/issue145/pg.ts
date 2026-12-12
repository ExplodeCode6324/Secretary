import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { Client } from "pg";
import { owned, run, read, seal, digest, hash, stamp } from "./common.ts";

export type Cluster = {
  root: string;
  socket: string;
  port: number;
  db: string;
  user: string;
  dsn: string;
  runID: string;
};
export async function inspect(pg: Cluster) {
  const { root, socket, port, db, user, dsn } = pg;
  owned(root);
  owned(socket);
  owned(path.join(root, "data"));
  assert.deepEqual(read(path.join(root, "owner.json")), pg);
  assert.equal(
    dsn,
    `postgresql://${user}@localhost:${port}/${db}?host=${socket}`,
  );
  const pid = fs
    .readFileSync(path.join(root, "data/postmaster.pid"), "utf8")
    .split("\n");
  assert.equal(pid[1], root + "/data");
  assert.equal(+pid[3], port);
  assert.equal(pid[4], socket);
  assert(fs.lstatSync(socket + "/.s.PGSQL." + port).isSocket());
  const c = new Client({ connectionString: dsn });
  await c.connect();
  try {
    const {
      rows: [r],
    } = await c.query(
      "select current_setting('data_directory') as dir,current_setting('unix_socket_directories') as socket,current_setting('listen_addresses') as listen,current_user as owner,current_database() as db,current_setting('port')::integer as port,inet_server_addr() as addr,pg_backend_pid() as backend,floor(extract(epoch from pg_postmaster_start_time()))::int as started",
    );
    // The postmaster lock is written before PostgreSQL samples SQL startup
    // time. They can straddle a second boundary. Pin BOTH original readings
    // for subsequent identity checks, plus the backend parent PID.
    assert(
      r.started >= +pid[2] && r.started <= +pid[2] + 1,
      "POSTMASTER_CLOCK_DRIFT",
    );
    assert.deepEqual(r, {
      dir: root + "/data",
      socket,
      listen: "",
      owner: user,
      db,
      port,
      addr: null,
      backend: r.backend,
      started: r.started,
    });
    assert.equal(+run("ps", ["-o", "ppid=", "-p", String(r.backend)]), +pid[0]);
    return { ...r, pid: +pid[0], lockStarted: +pid[2] };
  } finally {
    await c.end();
  }
}
export async function create(dir: string, name: string, runID: string) {
  const root = fs.mkdtempSync(path.join(fs.realpathSync("/tmp"), "wp6-"));
  const socket = root + "/s",
    port = randomInt(49500, 64000),
    user = "wp6",
    db = "run_" + randomUUID().replaceAll("-", "");
  fs.mkdirSync(socket);
  const pg = {
    root,
    socket,
    port,
    user,
    db,
    runID,
    dsn: `postgresql://${user}@localhost:${port}/${db}?host=${socket}`,
  };
  seal(root + "/owner.json", pg);
  seal(dir + "/" + name + ".json", pg);
  run("initdb", [
    "-D",
    root + "/data",
    "-A",
    "trust",
    "-U",
    user,
    "--no-locale",
    "-E",
    "UTF8",
  ]);
  try {
    run("pg_ctl", [
      "-D",
      root + "/data",
      "-l",
      root + "/postgres.log",
      "-o",
      `-h '' -k ${socket} -p ${port}`,
      "-w",
      "start",
    ]);
    run("createdb", ["-h", socket, "-p", String(port), "-U", user, db]);
    const identity = await inspect(pg);
    seal(dir + "/" + name + "-verified.json", identity);
    return pg;
  } catch (e) {
    if (
      fs.existsSync(root + "/data/postmaster.pid") &&
      fs.readFileSync(root + "/data/postmaster.pid", "utf8").split("\n")[1] ===
        root + "/data"
    )
      run("pg_ctl", ["-D", root + "/data", "-m", "fast", "-w", "stop"]);
    throw e;
  }
}
export async function stop(dir: string, name: string) {
  const pg: Cluster = read(dir + "/" + name + ".json");
  const identity = await inspect(pg);
  const frozen = read(dir + "/" + name + "-verified.json");
  // The first control sealed just one clock and required exact equality.
  assert.deepEqual(
    { ...identity, backend: frozen.backend },
    { lockStarted: frozen.started, ...frozen },
  );
  const data = pg.root + "/data";
  run("pg_ctl", ["-D", data, "-m", "fast", "-w", "stop"]);
  assert.equal(spawnSync("pg_ctl", ["-D", data, "status"]).status, 3);
  fs.copyFileSync(
    pg.root + "/postgres.log",
    dir + "/" + name + ".log",
    fs.constants.COPYFILE_EXCL,
  );
  seal(dir + "/" + name + "-stopped.json", { identity, at: stamp() });
}
export async function tables(pg: Cluster) {
  await inspect(pg);
  const c = new Client({ connectionString: pg.dsn });
  await c.connect();
  try {
    const { rows } = await c.query(
      "select quote_ident(schemaname)||'.'||quote_ident(tablename) as name from pg_tables where schemaname not in ('pg_catalog','information_schema') order by 1",
    );
    const hashes: Record<string, unknown> = {};
    for (const { name } of rows) {
      const data = await c.query(
        "select to_jsonb(t)::text as row from " + name + " t order by 1",
      );
      hashes[name] = { rows: data.rowCount, sha: digest(data.rows) };
    }
    assert(rows.length);
    return hashes;
  } finally {
    await c.end();
  }
}
export async function dumpRestore(dir: string) {
  const pg: Cluster = read(dir + "/pg.json"),
    dump = dir + "/db.pgcustom";
  const original = await tables(pg);
  run("pg_dump", ["-Fc", "-f", dump, pg.dsn]);
  const restored = await create(dir, "restore", pg.runID);
  try {
    run("pg_restore", ["-e", "-d", restored.dsn, dump]);
    const copy = await tables(restored);
    assert.deepEqual(copy, original);
    seal(dir + "/restore-check.json", {
      sha256: hash(fs.readFileSync(dump)),
      original,
      copy,
    });
  } finally {
    await stop(dir, "restore");
  }
}
