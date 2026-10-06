import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';

/** Host test adapter for the Expo APIs; production SQL runs against real SQLite. */
export function openSqliteTestDatabase(databasePath: string) {
  const sqlite = new DatabaseSync(databasePath);
  const db = {
    databasePath,
    execSync: (sql: string) => sqlite.exec(sql),
    execAsync: async (sql: string) => sqlite.exec(sql),
    runSync: (sql: string, params: never[] = []) => sqlite.prepare(sql).run(...params),
    runAsync: async (sql: string, params: never[] = []) => sqlite.prepare(sql).run(...params),
    getFirstSync: (sql: string, params: never[] = []) => sqlite.prepare(sql).get(...params) ?? null,
    getFirstAsync: async (sql: string, params: never[] = []) =>
      sqlite.prepare(sql).get(...params) ?? null,
    getAllSync: (sql: string, params: never[] = []) => sqlite.prepare(sql).all(...params),
    isInTransactionSync: () => sqlite.isTransaction,
    prepareAsync: async (sql: string) => {
      const statement = sqlite.prepare(sql);
      return {
        executeAsync: async (params: never[]) => statement.run(...params),
        finalizeAsync: async () => undefined,
      };
    },
    withTransactionSync: (callback: () => void) => {
      sqlite.exec('BEGIN');
      try {
        callback();
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
    withTransactionAsync: async (callback: () => Promise<void>) => {
      sqlite.exec('BEGIN');
      try {
        await callback();
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  } as unknown as SQLiteDatabase;
  return { db, close: () => sqlite.close() };
}
