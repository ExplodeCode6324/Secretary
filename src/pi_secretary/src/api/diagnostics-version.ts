export const diagnosticsVersion = {
  diagnostics_schema_version: "4",
  capability_version: 4,
} as const;

// Version gate for recorded snapshots as well as live readers. Historical
// envelopes stay in their own shape. No downgrade or inferred capabilities.
export function diagnosticsSnapshotVersion(
  value: unknown,
  supported: readonly (3 | 4)[] = [3, 4],
): 3 | 4 {
  const v = value as {
    diagnostics_schema_version?: unknown;
    capability_version?: unknown;
  } | null;
  const version = v?.capability_version;
  if (
    (version !== 3 && version !== 4) ||
    v?.diagnostics_schema_version !== String(version) ||
    !supported.includes(version)
  )
    throw Error("UNSUPPORTED_DIAGNOSTICS_VERSION");
  return version;
}
