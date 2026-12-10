import type {
  ProgramRegistration,
  TaskMode,
  TaskModeSource,
} from "./contracts.ts";

export type { TaskMode, TaskModeSource };
export type TaskModeActor = "MASTER_UI" | "MAIN" | "CORE";

export type TaskModeCarrier = {
  task_mode?: unknown;
  task_mode_source?: TaskModeSource | null;
  task_mode_revision?: number | null;
  task_mode_updated_at?: string | null;
  task_mode_updated_by?: TaskModeActor | null;
};

export type EffectiveTaskMode = {
  task_mode: TaskMode;
  task_mode_source: TaskModeSource;
  task_mode_revision: number;
  task_mode_updated_at: string | null;
  task_mode_updated_by: TaskModeActor | null;
};

export function isTaskMode(value: unknown): value is TaskMode {
  return value === "default" || value === "strict";
}

export function assertTaskMode(raw: unknown): TaskMode {
  if (!isTaskMode(raw)) throw Error("INVALID_TASK_MODE");
  return raw;
}

export function parseTaskMode(
  raw: unknown,
):
  | { task_mode: "default"; task_mode_source: "DEFAULT_NORMALIZED"; explicit: false }
  | { task_mode: TaskMode; explicit: true } {
  if (raw === undefined || raw === null) {
    return {
      task_mode: "default",
      task_mode_source: "DEFAULT_NORMALIZED",
      explicit: false,
    };
  }
  if (isTaskMode(raw)) return { task_mode: raw, explicit: true };
  throw Error("INVALID_TASK_MODE");
}

function readCarrier(carrier?: TaskModeCarrier | null): EffectiveTaskMode | null {
  if (!carrier) return null;
  if (carrier.task_mode === undefined || carrier.task_mode === null) return null;
  const mode = assertTaskMode(carrier.task_mode);
  const revision =
    typeof carrier.task_mode_revision === "number" &&
    Number.isSafeInteger(carrier.task_mode_revision) &&
    carrier.task_mode_revision >= 1
      ? carrier.task_mode_revision
      : 1;
  return {
    task_mode: mode,
    task_mode_source: carrier.task_mode_source ?? "LEGACY_NORMALIZED",
    task_mode_revision: revision,
    task_mode_updated_at: carrier.task_mode_updated_at ?? null,
    task_mode_updated_by: carrier.task_mode_updated_by ?? null,
  };
}

export function effectiveTaskMode(
  record?: TaskModeCarrier | null,
  fallback?: TaskModeCarrier | null,
): EffectiveTaskMode {
  const primary = readCarrier(record);
  if (primary) return primary;
  const secondary = readCarrier(fallback);
  if (secondary) return secondary;
  return {
    task_mode: "default",
    task_mode_source: "LEGACY_NORMALIZED",
    task_mode_revision: 1,
    task_mode_updated_at: null,
    task_mode_updated_by: null,
  };
}

export function taskModeApiView(
  record?: TaskModeCarrier | null,
  fallback?: TaskModeCarrier | null,
) {
  const m = effectiveTaskMode(record, fallback);
  return {
    task_mode: m.task_mode,
    task_mode_source: m.task_mode_source,
    task_mode_revision: String(m.task_mode_revision),
  };
}

export function assertProgramAdapterCapabilities(
  program: Pick<
    ProgramRegistration,
    "supports_world_isolation" | "supports_task_mode_strict"
  >,
  mode: TaskMode,
) {
  if (program.supports_world_isolation === false)
    throw Error("ADAPTER_ISOLATION_UNSUPPORTED");
  if (mode === "strict" && program.supports_task_mode_strict === false)
    throw Error("ADAPTER_ISOLATION_UNSUPPORTED");
}
