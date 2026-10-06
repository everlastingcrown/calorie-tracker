import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';
import { checkBrandedInstallIsolation, isolationScenarios } from './brandedInstallIsolation';

/** Development-only probe: invoke in an Expo Android/iOS build; never uses the app database. */
export async function runNativeBrandedInstallIsolation(
  platform: typeof Platform.OS = Platform.OS
): Promise<string[]> {
  if (platform !== 'android' && platform !== 'ios') {
    throw new Error('Run the branded install probe on Android or iOS');
  }
  const results: string[] = [];
  const runId = Date.now();
  for (const [index, scenario] of isolationScenarios.entries()) {
    const prefix = `branded-isolation-${runId}-${index}`;
    const db = SQLite.openDatabaseSync(`${prefix}-app.db`);
    const staging = SQLite.openDatabaseSync(`${prefix}-staging.db`);
    db.execSync('PRAGMA foreign_keys = ON');
    await checkBrandedInstallIsolation(db, staging, scenario);
    results.push(`${platform}: ${scenario}: PASS`);
    // Deliberately keep native connections alive until the probe process exits, matching the
    // installer's lifecycle and avoiding Expo SDK 55's Android connection-close crash path.
  }
  return results;
}
