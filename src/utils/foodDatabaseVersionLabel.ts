/** Keep release build metadata out of everyday database labels. */
export function foodDatabaseVersionLabel(version: string): string {
  const semver = /^v?(\d+\.\d+\.\d+)(?:[-+].*)?$/.exec(version);
  return semver?.[1] ?? version;
}
