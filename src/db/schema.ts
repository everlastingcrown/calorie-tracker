import type { SQLiteDatabase } from 'expo-sqlite';

export const CURRENT_SCHEMA_VERSION = 8;

interface TableInfoRow {
  name: string;
  notnull?: number;
}

interface ForeignKeyListRow {
  table: string;
}

interface AppPreferenceRow {
  value: string | null;
}

export const DROP_FOOD_SEARCH_TRIGGERS_SQL = `
  DROP TRIGGER IF EXISTS foods_fts_insert;
  DROP TRIGGER IF EXISTS foods_fts_delete;
  DROP TRIGGER IF EXISTS foods_fts_update;
`;

export const CREATE_FOOD_SEARCH_TRIGGERS_SQL = `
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
`;

function tableHasColumn(db: SQLiteDatabase, table: string, column: string): boolean {
  const columns = db.getAllSync<TableInfoRow>(`PRAGMA table_info(${table})`);
  return columns.some((tableColumn) => tableColumn.name === column);
}

function addColumnIfMissing(
  db: SQLiteDatabase,
  table: string,
  column: string,
  definition: string
): void {
  if (tableHasColumn(db, table, column)) return;
  db.execSync(`ALTER TABLE ${table} ADD COLUMN ${definition}`);
}

function dropLegacyUserProfileCalorieTarget(db: SQLiteDatabase): void {
  const hasLegacyCalorieTarget = tableHasColumn(db, 'user_profiles', 'calorie_target');

  if (!hasLegacyCalorieTarget) return;

  db.execSync(`
    CREATE TABLE IF NOT EXISTS user_profiles_without_calorie_target (
      id TEXT PRIMARY KEY NOT NULL,
      preferred_units TEXT NOT NULL DEFAULT 'metric',
      dietary_preferences TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    INSERT INTO user_profiles_without_calorie_target
      (id, preferred_units, dietary_preferences, created_at, updated_at)
    SELECT id, preferred_units, dietary_preferences, created_at, updated_at
    FROM user_profiles;

    DROP TABLE user_profiles;

    ALTER TABLE user_profiles_without_calorie_target RENAME TO user_profiles;
  `);
}

function migrateMealComboItemsForeignKeys(db: SQLiteDatabase): void {
  const foreignKeys = db.getAllSync<ForeignKeyListRow>('PRAGMA foreign_key_list(meal_combo_items)');
  const hasComboReference = foreignKeys.some((foreignKey) => foreignKey.table === 'meal_combos');
  const hasFoodReference = foreignKeys.some((foreignKey) => foreignKey.table === 'foods');

  if (hasComboReference && hasFoodReference) return;

  db.execSync(`
    DROP TABLE IF EXISTS meal_combo_items_with_foreign_keys;

    CREATE TABLE IF NOT EXISTS meal_combo_items_with_foreign_keys (
      id TEXT PRIMARY KEY NOT NULL,
	      combo_id TEXT NOT NULL REFERENCES meal_combos(id) ON DELETE CASCADE,
	      food_id TEXT NOT NULL REFERENCES foods(id) ON DELETE RESTRICT,
	      quantity_g REAL NOT NULL,
	      serving_quantity REAL,
	      serving_unit TEXT,
	      sort_order INTEGER NOT NULL DEFAULT 0
	    );

	    INSERT INTO meal_combo_items_with_foreign_keys
	      (id, combo_id, food_id, quantity_g, serving_quantity, serving_unit, sort_order)
	    SELECT id, combo_id, food_id, quantity_g, serving_quantity, serving_unit, sort_order
	    FROM meal_combo_items;

    DROP TABLE meal_combo_items;

    ALTER TABLE meal_combo_items_with_foreign_keys RENAME TO meal_combo_items;

    CREATE INDEX IF NOT EXISTS idx_meal_combo_items_combo_id ON meal_combo_items(combo_id);
  `);
}

function addServingUnitColumns(db: SQLiteDatabase): void {
  addColumnIfMissing(db, 'foods', 'serving_quantity', 'serving_quantity REAL');
  addColumnIfMissing(db, 'foods', 'serving_unit', "serving_unit TEXT NOT NULL DEFAULT 'g'");
  addColumnIfMissing(db, 'foods', 'serving_description', 'serving_description TEXT');
  addColumnIfMissing(db, 'foods', 'serving_weights_g', 'serving_weights_g TEXT');
  addColumnIfMissing(db, 'foods', 'serving_sizes', 'serving_sizes TEXT');
  addColumnIfMissing(db, 'diary_entries', 'serving_quantity', 'serving_quantity REAL');
  addColumnIfMissing(db, 'diary_entries', 'serving_unit', 'serving_unit TEXT');
  addColumnIfMissing(db, 'meal_combo_items', 'serving_quantity', 'serving_quantity REAL');
  addColumnIfMissing(db, 'meal_combo_items', 'serving_unit', 'serving_unit TEXT');
}

function addBurnSourceColumns(db: SQLiteDatabase): void {
  addColumnIfMissing(
    db,
    'burn_entries',
    'source_type',
    "source_type TEXT NOT NULL DEFAULT 'manual'"
  );
  addColumnIfMissing(db, 'burn_entries', 'synced_at', 'synced_at TEXT');
  addColumnIfMissing(db, 'burn_entries', 'source_name', 'source_name TEXT');
  addColumnIfMissing(db, 'burn_entries', 'sync_details', 'sync_details TEXT');
}

function addFoodSeedMetadataColumns(db: SQLiteDatabase): void {
  addColumnIfMissing(db, 'foods', 'country_code', 'country_code TEXT');
  addColumnIfMissing(db, 'foods', 'brand_name', 'brand_name TEXT');
  addColumnIfMissing(db, 'foods', 'image_url', 'image_url TEXT');
  addColumnIfMissing(db, 'foods', 'license', 'license TEXT');
  addColumnIfMissing(db, 'foods', 'source_updated_at', 'source_updated_at TEXT');
  addColumnIfMissing(db, 'foods', 'quality', 'quality TEXT');
}

function addMacroTargetModeColumns(db: SQLiteDatabase): void {
  addColumnIfMissing(
    db,
    'targets',
    'macro_target_mode',
    "macro_target_mode TEXT NOT NULL DEFAULT 'grams'"
  );
  addColumnIfMissing(db, 'targets', 'protein_percent', 'protein_percent REAL');
  addColumnIfMissing(db, 'targets', 'carbs_percent', 'carbs_percent REAL');
  addColumnIfMissing(db, 'targets', 'fat_percent', 'fat_percent REAL');
}

function addTargetMaintenanceCaloriesColumn(db: SQLiteDatabase): void {
  addColumnIfMissing(db, 'targets', 'maintenance_calories', 'maintenance_calories REAL');
}

function ensureInstalledFoodDatabasesTable(db: SQLiteDatabase): void {
  db.execSync(`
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

    CREATE INDEX IF NOT EXISTS idx_installed_food_databases_country
      ON installed_food_databases(country_code);
  `);
}

function ensureAppPreferencesValueAllowsNull(db: SQLiteDatabase): void {
  const columns = db.getAllSync<TableInfoRow>('PRAGMA table_info(app_preferences)');
  const valueColumn = columns.find((column) => column.name === 'value');

  if (!valueColumn || valueColumn.notnull !== 1) return;

  db.execSync(`
    CREATE TABLE IF NOT EXISTS app_preferences_with_nullable_value (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT,
      updated_at TEXT NOT NULL
    );

    INSERT INTO app_preferences_with_nullable_value
      (key, value, updated_at)
    SELECT key, value, updated_at
    FROM app_preferences;

    DROP TABLE app_preferences;

    ALTER TABLE app_preferences_with_nullable_value RENAME TO app_preferences;
  `);
}

function ensureFoodSearchIndex(db: SQLiteDatabase): void {
  const foodSearchIndexVersion = db.getFirstSync<AppPreferenceRow>(
    "SELECT value FROM app_preferences WHERE key = 'foods_fts_schema_version'"
  );
  const needsIndexRebuild = foodSearchIndexVersion?.value !== '2';

  if (needsIndexRebuild) {
    db.execSync(`
      ${DROP_FOOD_SEARCH_TRIGGERS_SQL}
      DROP TABLE IF EXISTS foods_fts;
    `);
  }

  db.execSync(`
    CREATE VIRTUAL TABLE IF NOT EXISTS foods_fts USING fts5(
      name,
      brand_name,
      serving_description,
      content='foods',
      content_rowid='rowid',
      tokenize='unicode61 remove_diacritics 2'
    );

    ${CREATE_FOOD_SEARCH_TRIGGERS_SQL}
  `);

  if (!needsIndexRebuild) return;

  db.execSync("INSERT INTO foods_fts(foods_fts) VALUES('rebuild')");
  db.runSync(
    `INSERT OR REPLACE INTO app_preferences (key, value, updated_at)
     VALUES (?, ?, ?)`,
    ['foods_fts_schema_version', '2', new Date().toISOString()]
  );
}

export function initialiseSchema(db: SQLiteDatabase): void {
  db.execSync(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  db.execSync(`
    CREATE TABLE IF NOT EXISTS foods (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      calories_per_100g REAL NOT NULL,
      protein_per_100g REAL NOT NULL,
      carbs_per_100g REAL NOT NULL,
      fat_per_100g REAL NOT NULL,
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
      maintenance_calories REAL,
      macro_target_mode TEXT NOT NULL DEFAULT 'grams',
      protein_g REAL,
      carbs_g REAL,
      fat_g REAL,
      protein_percent REAL,
      carbs_percent REAL,
      fat_percent REAL,
      effective_from TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_diary_date ON diary_entries(date);
    CREATE INDEX IF NOT EXISTS idx_diary_date_created_at ON diary_entries(date, created_at);
    CREATE INDEX IF NOT EXISTS idx_diary_food_id_created_at ON diary_entries(food_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_diary_meal_type_date ON diary_entries(meal_type, date);
    CREATE INDEX IF NOT EXISTS idx_burn_date ON burn_entries(date);
    CREATE INDEX IF NOT EXISTS idx_burn_date_created_at ON burn_entries(date, created_at);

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

    CREATE INDEX IF NOT EXISTS idx_meal_combo_items_combo_id ON meal_combo_items(combo_id);

    CREATE TABLE IF NOT EXISTS user_profiles (
      id TEXT PRIMARY KEY NOT NULL,
      preferred_units TEXT NOT NULL DEFAULT 'metric',
      dietary_preferences TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_preferences (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT,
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

    CREATE INDEX IF NOT EXISTS idx_sync_changes_record
      ON sync_changes(entity_type, entity_id, synced_at);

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

    CREATE INDEX IF NOT EXISTS idx_sync_queue_provider_status
      ON sync_queue(provider_id, status, next_attempt_at);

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
  `);

  db.runSync(
    `INSERT OR IGNORE INTO schema_migrations (version, applied_at)
     VALUES (?, ?)`,
    [CURRENT_SCHEMA_VERSION, new Date().toISOString()]
  );

  dropLegacyUserProfileCalorieTarget(db);
  addServingUnitColumns(db);
  migrateMealComboItemsForeignKeys(db);
  addBurnSourceColumns(db);
  addFoodSeedMetadataColumns(db);
  addMacroTargetModeColumns(db);
  addTargetMaintenanceCaloriesColumn(db);
  ensureInstalledFoodDatabasesTable(db);
  ensureAppPreferencesValueAllowsNull(db);
  ensureFoodSearchIndex(db);
}
