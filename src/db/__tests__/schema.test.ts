import type { SQLiteDatabase } from 'expo-sqlite';
import { initialiseSchema } from '../schema';

function createMockDb({
  mealComboForeignKeys = [{ table: 'meal_combos' }, { table: 'foods' }],
  appPreferencesValueNotNull = false,
  foodSearchIndexVersion,
  userProfileColumns,
}: {
  mealComboForeignKeys?: Array<{ table: string }>;
  appPreferencesValueNotNull?: boolean;
  foodSearchIndexVersion?: string;
  userProfileColumns: string[];
}): SQLiteDatabase {
  return {
    execSync: jest.fn(),
    getFirstSync: jest.fn((sql: string) => {
      if (sql.includes("key = 'foods_fts_schema_version'")) {
        return foodSearchIndexVersion == null ? null : { value: foodSearchIndexVersion };
      }
      return null;
    }),
    getAllSync: jest.fn((sql: string) => {
      if (sql.includes('PRAGMA table_info(user_profiles)')) {
        return userProfileColumns.map((name) => ({ name }));
      }
      if (sql.includes('PRAGMA table_info(foods)')) {
        return [
          'serving_quantity',
          'serving_unit',
          'serving_description',
          'serving_weights_g',
          'country_code',
          'brand_name',
          'image_url',
          'license',
          'source_updated_at',
        ].map((name) => ({
          name,
        }));
      }
      if (sql.includes('PRAGMA table_info(diary_entries)')) {
        return ['serving_quantity', 'serving_unit'].map((name) => ({ name }));
      }
      if (sql.includes('PRAGMA table_info(burn_entries)')) {
        return ['source_type', 'synced_at', 'source_name', 'sync_details'].map((name) => ({
          name,
        }));
      }
      if (sql.includes('PRAGMA table_info(app_preferences)')) {
        return [
          { name: 'key', notnull: 1 },
          { name: 'value', notnull: appPreferencesValueNotNull ? 1 : 0 },
          { name: 'updated_at', notnull: 1 },
        ];
      }
      if (sql.includes('PRAGMA foreign_key_list(meal_combo_items)')) {
        return mealComboForeignKeys;
      }
      return [];
    }),
    runSync: jest.fn(),
  } as unknown as SQLiteDatabase;
}

describe('initialiseSchema', () => {
  it('creates user profiles without a calorie target column', () => {
    const db = createMockDb({
      userProfileColumns: ['id', 'preferred_units', 'dietary_preferences'],
    });

    initialiseSchema(db);

    const createSchemaSql = (db.execSync as jest.Mock).mock.calls[1][0] as string;
    const userProfilesSql = createSchemaSql.slice(
      createSchemaSql.indexOf('CREATE TABLE IF NOT EXISTS user_profiles'),
      createSchemaSql.indexOf('CREATE TABLE IF NOT EXISTS sync_metadata')
    );
    expect(userProfilesSql).not.toContain('calorie_target');
  });

  it('creates food references with explicit delete behavior', () => {
    const db = createMockDb({
      userProfileColumns: ['id', 'preferred_units', 'dietary_preferences'],
    });

    initialiseSchema(db);

    const createSchemaSql = (db.execSync as jest.Mock).mock.calls[1][0] as string;
    expect(createSchemaSql).toContain(
      'food_id TEXT NOT NULL REFERENCES foods(id) ON DELETE RESTRICT'
    );
    expect(createSchemaSql).toContain(
      'combo_id TEXT NOT NULL REFERENCES meal_combos(id) ON DELETE CASCADE'
    );
  });

  it('stores nullable source-authored food quality', () => {
    const db = createMockDb({
      userProfileColumns: ['id', 'preferred_units', 'dietary_preferences'],
    });

    initialiseSchema(db);

    const createSchemaSql = (db.execSync as jest.Mock).mock.calls[1][0] as string;
    expect(createSchemaSql).toContain('quality TEXT');
    expect(db.execSync).toHaveBeenCalledWith('ALTER TABLE foods ADD COLUMN quality TEXT');
  });

  it('creates tombstones for deleted automatic health burn entries', () => {
    const db = createMockDb({
      userProfileColumns: ['id', 'preferred_units', 'dietary_preferences'],
    });

    initialiseSchema(db);

    const createSchemaSql = (db.execSync as jest.Mock).mock.calls[1][0] as string;
    expect(createSchemaSql).toContain('CREATE TABLE IF NOT EXISTS deleted_health_burn_entries');
    expect(createSchemaSql).toContain('deleted_at TEXT NOT NULL');
  });

  it('stores source metadata for synced burn entries', () => {
    const db = createMockDb({
      userProfileColumns: ['id', 'preferred_units', 'dietary_preferences'],
    });

    initialiseSchema(db);

    const createSchemaSql = (db.execSync as jest.Mock).mock.calls[1][0] as string;
    expect(createSchemaSql).toContain("source_type TEXT NOT NULL DEFAULT 'manual'");
    expect(createSchemaSql).toContain('synced_at TEXT');
    expect(createSchemaSql).toContain('source_name TEXT');
    expect(createSchemaSql).toContain('sync_details TEXT');
  });

  it('stores provenance metadata for seeded foods', () => {
    const db = createMockDb({
      userProfileColumns: ['id', 'preferred_units', 'dietary_preferences'],
    });

    initialiseSchema(db);

    const createSchemaSql = (db.execSync as jest.Mock).mock.calls[1][0] as string;
    expect(createSchemaSql).toContain('country_code TEXT');
    expect(createSchemaSql).toContain('brand_name TEXT');
    expect(createSchemaSql).toContain('image_url TEXT');
    expect(createSchemaSql).toContain('license TEXT');
    expect(createSchemaSql).toContain('source_updated_at TEXT');
  });

  it('stores installed branded database metadata for update checks', () => {
    const db = createMockDb({
      userProfileColumns: ['id', 'preferred_units', 'dietary_preferences'],
    });

    initialiseSchema(db);

    const installedDatabaseSql = (db.execSync as jest.Mock).mock.calls
      .map(([sql]) => sql as string)
      .find((sql) => sql.includes('installed_food_databases'));
    expect(installedDatabaseSql).toContain('CREATE TABLE IF NOT EXISTS installed_food_databases');
    expect(installedDatabaseSql).toContain('version TEXT NOT NULL');
    expect(installedDatabaseSql).toContain('food_count INTEGER NOT NULL');
    expect(installedDatabaseSql).toContain('sha256 TEXT NOT NULL');
  });

  it('creates app preferences with nullable values', () => {
    const db = createMockDb({
      userProfileColumns: ['id', 'preferred_units', 'dietary_preferences'],
    });

    initialiseSchema(db);

    const createSchemaSql = (db.execSync as jest.Mock).mock.calls[1][0] as string;
    expect(createSchemaSql).toContain('value TEXT');
    expect(createSchemaSql).not.toContain('value TEXT NOT NULL');
  });

  it('migrates legacy app preferences values to allow null', () => {
    const db = createMockDb({
      appPreferencesValueNotNull: true,
      userProfileColumns: ['id', 'preferred_units', 'dietary_preferences'],
    });

    initialiseSchema(db);

    const appPreferencesMigrationSql = (db.execSync as jest.Mock).mock.calls
      .map(([sql]) => sql as string)
      .find((sql) => sql.includes('app_preferences_with_nullable_value'));
    expect(appPreferencesMigrationSql).toContain('value TEXT');
    expect(appPreferencesMigrationSql).toContain('DROP TABLE app_preferences');
  });

  it('creates indexes for diary and burn history queries', () => {
    const db = createMockDb({
      userProfileColumns: ['id', 'preferred_units', 'dietary_preferences'],
    });

    initialiseSchema(db);

    const createSchemaSql = (db.execSync as jest.Mock).mock.calls[1][0] as string;
    expect(createSchemaSql).toContain(
      'CREATE INDEX IF NOT EXISTS idx_diary_date_created_at ON diary_entries(date, created_at)'
    );
    expect(createSchemaSql).toContain(
      'CREATE INDEX IF NOT EXISTS idx_diary_food_id_created_at ON diary_entries(food_id, created_at)'
    );
    expect(createSchemaSql).toContain(
      'CREATE INDEX IF NOT EXISTS idx_diary_meal_type_date ON diary_entries(meal_type, date)'
    );
    expect(createSchemaSql).toContain(
      'CREATE INDEX IF NOT EXISTS idx_burn_date_created_at ON burn_entries(date, created_at)'
    );
  });

  it('creates and rebuilds the food FTS search index', () => {
    const db = createMockDb({
      userProfileColumns: ['id', 'preferred_units', 'dietary_preferences'],
    });

    initialiseSchema(db);

    const foodSearchIndexSql = (db.execSync as jest.Mock).mock.calls
      .map(([sql]) => sql as string)
      .find((sql) => sql.includes('CREATE VIRTUAL TABLE IF NOT EXISTS foods_fts'));
    expect(foodSearchIndexSql).toContain('CREATE VIRTUAL TABLE IF NOT EXISTS foods_fts');
    expect(foodSearchIndexSql).toContain('serving_description');
    expect(foodSearchIndexSql).toContain('CREATE TRIGGER IF NOT EXISTS foods_fts_insert');
    expect(db.execSync).toHaveBeenCalledWith("INSERT INTO foods_fts(foods_fts) VALUES('rebuild')");
    expect(db.runSync).toHaveBeenCalledWith(expect.stringContaining('app_preferences'), [
      'foods_fts_schema_version',
      '2',
      expect.any(String),
    ]);
  });

  it('does not rebuild the food FTS search index after the current migration', () => {
    const db = createMockDb({
      foodSearchIndexVersion: '2',
      userProfileColumns: ['id', 'preferred_units', 'dietary_preferences'],
    });

    initialiseSchema(db);

    expect(db.execSync).not.toHaveBeenCalledWith(
      "INSERT INTO foods_fts(foods_fts) VALUES('rebuild')"
    );
  });

  it('rebuilds a legacy food FTS search index after the indexed columns change', () => {
    const db = createMockDb({
      foodSearchIndexVersion: '1',
      userProfileColumns: ['id', 'preferred_units', 'dietary_preferences'],
    });

    initialiseSchema(db);

    const dropIndexSql = (db.execSync as jest.Mock).mock.calls
      .map(([sql]) => sql as string)
      .find((sql) => sql.includes('DROP TABLE IF EXISTS foods_fts'));
    expect(dropIndexSql).toContain('DROP TRIGGER IF EXISTS foods_fts_insert');
    expect(db.execSync).toHaveBeenCalledWith("INSERT INTO foods_fts(foods_fts) VALUES('rebuild')");
  });

  it('migrates legacy user profile rows away from calorie_target', () => {
    const db = createMockDb({
      userProfileColumns: ['id', 'calorie_target', 'preferred_units', 'dietary_preferences'],
    });

    initialiseSchema(db);

    const userProfileMigrationSql = (db.execSync as jest.Mock).mock.calls
      .map(([sql]) => sql as string)
      .find((sql) => sql.includes('DROP TABLE user_profiles'));
    expect(userProfileMigrationSql).toContain('DROP TABLE user_profiles');
    expect(userProfileMigrationSql).not.toContain('SELECT id, calorie_target');
  });

  it('migrates meal combo items that are missing foreign keys', () => {
    const db = createMockDb({
      mealComboForeignKeys: [],
      userProfileColumns: ['id', 'preferred_units', 'dietary_preferences'],
    });

    initialiseSchema(db);

    const mealComboMigrationSql = (db.execSync as jest.Mock).mock.calls
      .map(([sql]) => sql as string)
      .find((sql) => sql.includes('meal_combo_items_with_foreign_keys'));
    expect(mealComboMigrationSql).toContain(
      'CREATE INDEX IF NOT EXISTS idx_meal_combo_items_combo_id'
    );
  });
});
