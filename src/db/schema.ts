import type { SQLiteDatabase } from 'expo-sqlite';

export const CURRENT_SCHEMA_VERSION = 13;

interface TableNameRow {
  name: string;
}

interface SchemaVersionRow {
  version: number | null;
}

interface TableInfoRow {
  name: string;
}

const RESET_SCHEMA_SQL = `
  PRAGMA foreign_keys = OFF;
  DROP TRIGGER IF EXISTS foods_fts_insert;
  DROP TRIGGER IF EXISTS foods_fts_delete;
  DROP TRIGGER IF EXISTS foods_fts_update;
  DROP TABLE IF EXISTS foods_fts;
  DROP TABLE IF EXISTS sync_queue;
  DROP TABLE IF EXISTS sync_conflicts;
  DROP TABLE IF EXISTS sync_changes;
  DROP TABLE IF EXISTS sync_metadata;
  DROP TABLE IF EXISTS meal_combo_items;
  DROP TABLE IF EXISTS meal_combos;
  DROP TABLE IF EXISTS diary_entries;
  DROP TABLE IF EXISTS burn_entries;
  DROP TABLE IF EXISTS deleted_health_burn_entries;
  DROP TABLE IF EXISTS targets;
  DROP TABLE IF EXISTS user_profiles;
  DROP TABLE IF EXISTS installed_food_databases;
  DROP TABLE IF EXISTS app_preferences;
  DROP TABLE IF EXISTS foods;
  DROP TABLE IF EXISTS schema_migrations;
  PRAGMA foreign_keys = ON;
`;

function tableExists(db: SQLiteDatabase, table: string): boolean {
  return Boolean(
    db.getFirstSync<TableNameRow>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
      [table]
    )
  );
}

function hasLegacySchemaMarkers(db: SQLiteDatabase): boolean {
  if (!tableExists(db, 'schema_migrations')) {
    return tableExists(db, 'foods');
  }

  const recordedVersion = db.getFirstSync<SchemaVersionRow>(
    'SELECT MAX(version) AS version FROM schema_migrations'
  )?.version;
  // Production versions 9 and 10 can be upgraded in place.
  if (
    recordedVersion !== CURRENT_SCHEMA_VERSION &&
    recordedVersion !== 12 &&
    recordedVersion !== 11 &&
    recordedVersion !== 10 &&
    recordedVersion !== 9
  )
    return true;

  if (!tableExists(db, 'user_profiles')) return false;
  return db
    .getAllSync<TableInfoRow>('PRAGMA table_info(user_profiles)')
    .some((column) => column.name === 'calorie_target');
}

export function initialiseSchema(db: SQLiteDatabase): void {
  if (hasLegacySchemaMarkers(db)) {
    // Initial production v1 intentionally has no pre-release migration path.
    // Any deprecated schema is discarded so no legacy rows are normalized forward.
    db.execSync(RESET_SCHEMA_SQL);
  }

  db.execSync(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY NOT NULL,
      applied_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS foods (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      calories_per_100g REAL NOT NULL,
      protein_per_100g REAL NOT NULL,
      carbs_per_100g REAL NOT NULL,
      fat_per_100g REAL NOT NULL,
      quick_add_protein REAL,
      quick_add_carbs REAL,
      quick_add_fat REAL,
      quality TEXT,
      serving_size_g REAL,
      serving_quantity REAL,
      serving_unit TEXT NOT NULL DEFAULT 'g',
      serving_description TEXT,
      serving_weights_g TEXT,
      serving_sizes TEXT,
      barcode TEXT,
      source TEXT NOT NULL DEFAULT 'user',
      country_code TEXT,
      brand_name TEXT,
      image_url TEXT,
      license TEXT,
      source_updated_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS diary_entries (
      id TEXT PRIMARY KEY NOT NULL,
      food_id TEXT NOT NULL REFERENCES foods(id) ON DELETE RESTRICT,
      date TEXT NOT NULL,
      meal_type TEXT NOT NULL,
      quantity_g REAL NOT NULL,
      serving_quantity REAL,
      serving_unit TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS burn_entries (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      date TEXT NOT NULL,
      duration_minutes REAL NOT NULL,
      calories_burned REAL NOT NULL,
      created_at TEXT NOT NULL,
      source_type TEXT NOT NULL DEFAULT 'manual',
      synced_at TEXT,
      source_name TEXT,
      sync_details TEXT
    );

    CREATE TABLE IF NOT EXISTS deleted_health_burn_entries (
      id TEXT PRIMARY KEY NOT NULL,
      deleted_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS targets (
      id TEXT PRIMARY KEY NOT NULL,
      calories REAL NOT NULL,
      base_calories REAL,
      activity_level TEXT NOT NULL DEFAULT 'none',
      weight_goal TEXT NOT NULL DEFAULT 'maintain',
      weekly_rate_kg REAL,
      maintenance_calories REAL,
      goal_adjustment_calories REAL NOT NULL DEFAULT 0,
      macro_target_mode TEXT NOT NULL DEFAULT 'grams',
      macro_profile TEXT NOT NULL DEFAULT 'standard',
      macro_approach TEXT NOT NULL DEFAULT 'percentage',
      macro_editor_state TEXT,
      body_weight_kg REAL,
      protein_g_per_kg REAL,
      carbs_g_per_kg REAL,
      fat_g_per_kg REAL,
      protein_g REAL,
      carbs_g REAL,
      fat_g REAL,
      protein_percent REAL,
      carbs_percent REAL,
      fat_percent REAL,
      effective_from TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meal_combos (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS meal_combo_items (
      id TEXT PRIMARY KEY NOT NULL,
      combo_id TEXT NOT NULL REFERENCES meal_combos(id) ON DELETE CASCADE,
      food_id TEXT NOT NULL REFERENCES foods(id) ON DELETE RESTRICT,
      quantity_g REAL NOT NULL,
      serving_quantity REAL,
      serving_unit TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS user_profiles (
      id TEXT PRIMARY KEY NOT NULL,
      preferred_units TEXT NOT NULL DEFAULT 'metric',
      dietary_preferences TEXT NOT NULL DEFAULT '[]',
      body_weight_kg REAL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_preferences (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS installed_food_databases (
      id TEXT PRIMARY KEY NOT NULL,
      country_code TEXT NOT NULL,
      country_name TEXT NOT NULL,
      version TEXT NOT NULL,
      food_count INTEGER NOT NULL,
      source TEXT NOT NULL,
      license TEXT,
      sha256 TEXT NOT NULL,
      size_bytes INTEGER,
      installed_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sync_metadata (
      provider_id TEXT PRIMARY KEY NOT NULL,
      cursor TEXT,
      last_synced_at TEXT,
      schema_version INTEGER NOT NULL DEFAULT ${CURRENT_SCHEMA_VERSION}
    );

    CREATE TABLE IF NOT EXISTS sync_changes (
      id TEXT PRIMARY KEY NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      operation TEXT NOT NULL,
      payload TEXT NOT NULL,
      changed_at TEXT NOT NULL,
      synced_at TEXT
    );

    CREATE TABLE IF NOT EXISTS sync_queue (
      id TEXT PRIMARY KEY NOT NULL,
      change_id TEXT NOT NULL REFERENCES sync_changes(id),
      provider_id TEXT NOT NULL,
      status TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      next_attempt_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sync_conflicts (
      id TEXT PRIMARY KEY NOT NULL,
      provider_id TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      local_change_id TEXT,
      remote_payload TEXT NOT NULL,
      local_changed_at TEXT,
      remote_changed_at TEXT NOT NULL,
      resolution TEXT NOT NULL,
      resolved_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_diary_date ON diary_entries(date);
    CREATE INDEX IF NOT EXISTS idx_diary_date_created_at ON diary_entries(date, created_at);
    CREATE INDEX IF NOT EXISTS idx_diary_food_id_created_at ON diary_entries(food_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_diary_meal_type_date ON diary_entries(meal_type, date);
    CREATE INDEX IF NOT EXISTS idx_burn_date ON burn_entries(date);
    CREATE INDEX IF NOT EXISTS idx_burn_date_created_at ON burn_entries(date, created_at);
    CREATE INDEX IF NOT EXISTS idx_meal_combo_items_combo_id ON meal_combo_items(combo_id);
    CREATE INDEX IF NOT EXISTS idx_installed_food_databases_country
      ON installed_food_databases(country_code);
    CREATE INDEX IF NOT EXISTS idx_sync_changes_record
      ON sync_changes(entity_type, entity_id, synced_at);
    CREATE INDEX IF NOT EXISTS idx_sync_queue_provider_status
      ON sync_queue(provider_id, status, next_attempt_at);

    CREATE VIRTUAL TABLE IF NOT EXISTS foods_fts USING fts5(
      name,
      brand_name,
      serving_description,
      content='foods',
      content_rowid='rowid',
      tokenize='unicode61 remove_diacritics 2'
    );

    CREATE TRIGGER IF NOT EXISTS foods_fts_insert AFTER INSERT ON foods BEGIN
      INSERT INTO foods_fts(rowid, name, brand_name, serving_description)
      VALUES (new.rowid, new.name, new.brand_name, new.serving_description);
    END;

    CREATE TRIGGER IF NOT EXISTS foods_fts_delete AFTER DELETE ON foods BEGIN
      INSERT INTO foods_fts(foods_fts, rowid, name, brand_name, serving_description)
      VALUES ('delete', old.rowid, old.name, old.brand_name, old.serving_description);
    END;

    CREATE TRIGGER IF NOT EXISTS foods_fts_update AFTER UPDATE ON foods BEGIN
      INSERT INTO foods_fts(foods_fts, rowid, name, brand_name, serving_description)
      VALUES ('delete', old.rowid, old.name, old.brand_name, old.serving_description);
      INSERT INTO foods_fts(rowid, name, brand_name, serving_description)
      VALUES (new.rowid, new.name, new.brand_name, new.serving_description);
    END;
  `);

  const foodColumns = db.getAllSync<TableInfoRow>('PRAGMA table_info(foods)');
  if (!foodColumns.some((column) => column.name === 'dataset_release')) {
    db.runSync('ALTER TABLE foods ADD COLUMN dataset_release TEXT');
  }
  if (!foodColumns.some((column) => column.name === 'quick_add_protein')) {
    db.runSync('ALTER TABLE foods ADD COLUMN quick_add_protein REAL');
  }
  if (!foodColumns.some((column) => column.name === 'quick_add_carbs')) {
    db.runSync('ALTER TABLE foods ADD COLUMN quick_add_carbs REAL');
  }
  if (!foodColumns.some((column) => column.name === 'quick_add_fat')) {
    db.runSync('ALTER TABLE foods ADD COLUMN quick_add_fat REAL');
  }

  const targetColumns = db.getAllSync<TableInfoRow>('PRAGMA table_info(targets)');
  if (!targetColumns.some((column) => column.name === 'macro_profile')) {
    db.runSync("ALTER TABLE targets ADD COLUMN macro_profile TEXT NOT NULL DEFAULT 'standard'");
    db.runSync(
      "UPDATE targets SET macro_profile = 'custom' WHERE macro_target_mode = 'percentage' OR protein_g IS NOT NULL OR carbs_g IS NOT NULL OR fat_g IS NOT NULL"
    );
  }

  db.withTransactionSync(() => {
    if (!targetColumns.some((column) => column.name === 'base_calories')) {
      db.runSync('ALTER TABLE targets ADD COLUMN base_calories REAL');
    }
    if (!targetColumns.some((column) => column.name === 'activity_level')) {
      db.runSync("ALTER TABLE targets ADD COLUMN activity_level TEXT NOT NULL DEFAULT 'none'");
    }
    if (!targetColumns.some((column) => column.name === 'weight_goal')) {
      db.runSync("ALTER TABLE targets ADD COLUMN weight_goal TEXT NOT NULL DEFAULT 'maintain'");
    }
    if (!targetColumns.some((column) => column.name === 'weekly_rate_kg')) {
      db.runSync('ALTER TABLE targets ADD COLUMN weekly_rate_kg REAL');
    }
    if (!targetColumns.some((column) => column.name === 'goal_adjustment_calories')) {
      db.runSync('ALTER TABLE targets ADD COLUMN goal_adjustment_calories REAL NOT NULL DEFAULT 0');
    }
    if (!targetColumns.some((column) => column.name === 'macro_approach')) {
      db.runSync(
        "ALTER TABLE targets ADD COLUMN macro_approach TEXT NOT NULL DEFAULT 'percentage'"
      );
    }
    if (!targetColumns.some((column) => column.name === 'macro_editor_state')) {
      db.runSync('ALTER TABLE targets ADD COLUMN macro_editor_state TEXT');
    }
    if (!targetColumns.some((column) => column.name === 'body_weight_kg')) {
      db.runSync('ALTER TABLE targets ADD COLUMN body_weight_kg REAL');
    }
    if (!targetColumns.some((column) => column.name === 'protein_g_per_kg')) {
      db.runSync('ALTER TABLE targets ADD COLUMN protein_g_per_kg REAL');
    }
    if (!targetColumns.some((column) => column.name === 'carbs_g_per_kg')) {
      db.runSync('ALTER TABLE targets ADD COLUMN carbs_g_per_kg REAL');
    }
    if (!targetColumns.some((column) => column.name === 'fat_g_per_kg')) {
      db.runSync('ALTER TABLE targets ADD COLUMN fat_g_per_kg REAL');
    }
    const profileColumns = db.getAllSync<TableInfoRow>('PRAGMA table_info(user_profiles)');
    if (!profileColumns.some((column) => column.name === 'body_weight_kg')) {
      db.runSync('ALTER TABLE user_profiles ADD COLUMN body_weight_kg REAL');
    }
    db.runSync('DELETE FROM schema_migrations');
    db.runSync(
      `INSERT INTO schema_migrations (version, applied_at)
       VALUES (?, ?)`,
      [CURRENT_SCHEMA_VERSION, new Date().toISOString()]
    );
  });
}
