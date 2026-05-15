import type { SQLiteDatabase } from 'expo-sqlite';

export function initialiseSchema(db: SQLiteDatabase): void {
  db.execSync(`
    CREATE TABLE IF NOT EXISTS foods (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      calories_per_100g REAL NOT NULL,
      protein_per_100g REAL NOT NULL,
      carbs_per_100g REAL NOT NULL,
      fat_per_100g REAL NOT NULL,
      serving_size_g REAL,
      barcode TEXT,
      source TEXT NOT NULL DEFAULT 'user',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS diary_entries (
      id TEXT PRIMARY KEY NOT NULL,
      food_id TEXT NOT NULL REFERENCES foods(id),
      date TEXT NOT NULL,
      meal_type TEXT NOT NULL,
      quantity_g REAL NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS targets (
      id TEXT PRIMARY KEY NOT NULL,
      calories REAL NOT NULL,
      protein_g REAL,
      carbs_g REAL,
      fat_g REAL,
      effective_from TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_diary_date ON diary_entries(date);

    CREATE TABLE IF NOT EXISTS meal_combos (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meal_combo_items (
      id TEXT PRIMARY KEY NOT NULL,
      combo_id TEXT NOT NULL,
      food_id TEXT NOT NULL,
      quantity_g REAL NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS user_profiles (
      id TEXT PRIMARY KEY NOT NULL,
      calorie_target REAL NOT NULL,
      preferred_units TEXT NOT NULL DEFAULT 'metric',
      dietary_preferences TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
}
