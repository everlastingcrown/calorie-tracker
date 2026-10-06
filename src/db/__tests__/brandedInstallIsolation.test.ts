import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as SQLite from 'expo-sqlite';
import { runNativeBrandedInstallIsolation } from '../testing/runNativeBrandedInstallIsolation';
import { openSqliteTestDatabase } from '../testing/sqliteTestDatabase';
import { isolationScenarios } from '../testing/brandedInstallIsolation';

jest.mock('expo-sqlite', () => ({ openDatabaseSync: jest.fn() }));

describe.each(['android', 'ios'] as const)(
  '%s install connection path (host SQLite)',
  (platform) => {
    it('preserves concurrent user writes in every failure scenario and reuses staging safely', async () => {
      const directory = mkdtempSync(join(tmpdir(), 'branded-isolation-'));
      const databases: ReturnType<typeof openSqliteTestDatabase>[] = [];
      (SQLite.openDatabaseSync as jest.Mock).mockImplementation((name: string) => {
        const database = openSqliteTestDatabase(join(directory, name));
        databases.push(database);
        return database.db;
      });
      try {
        const results = await runNativeBrandedInstallIsolation(platform);
        expect(results).toEqual(
          isolationScenarios.map((scenario) => `${platform}: ${scenario}: PASS`)
        );
        expect(databases).toHaveLength(isolationScenarios.length * 2);
      } finally {
        for (const database of databases) database.close();
        rmSync(directory, { recursive: true, force: true });
      }
    });
  }
);
