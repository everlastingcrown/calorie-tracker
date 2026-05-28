import * as SQLite from 'expo-sqlite';
import { withDatabaseErrorHandling } from './errors';
import { initialiseSchema } from './schema';

let db: SQLite.SQLiteDatabase | null = null;

export function getDatabase(): SQLite.SQLiteDatabase {
  if (!db) {
    db = withDatabaseErrorHandling('open calorie tracker data', () => {
      const database = SQLite.openDatabaseSync('calorie_tracker.db');
      database.execSync('PRAGMA foreign_keys = ON');
      initialiseSchema(database);
      return database;
    });
  }
  return db;
}

// For use in tests only — resets the singleton
export function _resetDatabaseForTesting(): void {
  db = null;
}
