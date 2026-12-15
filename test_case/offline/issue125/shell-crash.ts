import { approvedShell } from "./shell-approval.ts";

const [dir, phase] = process.argv.slice(2);
const { app, e } = await approvedShell(dir);
const commit = app.store.commit.bind(app.store);
app.store.commit = (records, events, ...rest) => {
  const target = events?.some(
    (event) => event.event_type === "operation.result",
  );
  if (target && phase === "before") process.kill(process.pid, "SIGKILL");
  commit(records, events, ...rest);
  if (target && phase === "after") process.kill(process.pid, "SIGKILL");
};
await app.scheduler.run(e.id);
await app.close();
throw Error("COMMIT_BOUNDARY_NOT_REACHED");
