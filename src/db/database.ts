import * as SQLite from 'expo-sqlite';

let db: SQLite.SQLiteDatabase | null = null;

export function getDatabase(): SQLite.SQLiteDatabase {
  if (!db) {
    db = SQLite.openDatabaseSync('calorie_tracker.db');
  }
  return db;
}

// For use in tests only — resets the singleton
export function _resetDatabaseForTesting(): void {
  db = null;
}
