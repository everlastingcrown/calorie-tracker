import * as SQLite from 'expo-sqlite';
import { initialiseSchema } from './schema';

let db: SQLite.SQLiteDatabase | null = null;

export function getDatabase(): SQLite.SQLiteDatabase {
  if (!db) {
    db = SQLite.openDatabaseSync('calorie_tracker.db');
    db.execSync('PRAGMA foreign_keys = ON');
    initialiseSchema(db);
  }
  return db;
}

// For use in tests only — resets the singleton
export function _resetDatabaseForTesting(): void {
  db = null;
}
