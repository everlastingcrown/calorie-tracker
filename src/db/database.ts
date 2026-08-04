import * as SQLite from 'expo-sqlite';
import { withDatabaseErrorHandling } from './errors';
import { seedBundledFoods } from './seedFoods';
import { CURRENT_SCHEMA_VERSION, initialiseSchema } from './schema';
import { BrandedFoodDatabaseRepository } from './repositories/BrandedFoodDatabaseRepository';

let db: SQLite.SQLiteDatabase | null = null;

export function getDatabase(): SQLite.SQLiteDatabase {
  if (!db) {
    db = withDatabaseErrorHandling('open calorie tracker data', () => {
      const database = SQLite.openDatabaseSync('calorie_tracker.db');
      database.execSync('PRAGMA foreign_keys = ON');
      initialiseSchema(database);
      new BrandedFoodDatabaseRepository(database).recoverInterruptedInstallations();
      seedBundledFoods(database, CURRENT_SCHEMA_VERSION);
      return database;
    });
  }
  return db;
}

// For use in tests only — resets the singleton
export function _resetDatabaseForTesting(): void {
  db = null;
}
