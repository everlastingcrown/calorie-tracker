import type { SQLiteDatabase } from 'expo-sqlite';
import { CURRENT_SCHEMA_VERSION, initialiseSchema } from '../schema';

type SchemaState =
  | 'fresh'
  | 'deprecated'
  | 'previous'
  | 'previous10'
  | 'previous11'
  | 'previous12'
  | 'current'
  | 'legacy-column'
  | 'pre-profile';

function createMockDb(state: SchemaState = 'fresh'): SQLiteDatabase {
  return {
    execSync: jest.fn(),
    getFirstSync: jest.fn((sql: string, params?: unknown[]) => {
      if (sql.includes('sqlite_master')) {
        const table = params?.[0];
        if (state === 'fresh') return null;
        if (table === 'schema_migrations' || table === 'user_profiles' || table === 'foods') {
          return { name: table };
        }
        return null;
      }
      if (sql.includes('MAX(version)')) {
        return {
          version:
            state === 'deprecated'
              ? 8
              : state === 'previous'
                ? 9
                : state === 'previous10'
                  ? 10
                  : state === 'previous11'
                    ? 11
                    : state === 'previous12'
                      ? 12
                      : CURRENT_SCHEMA_VERSION,
        };
      }
      return null;
    }),
    getAllSync: jest.fn((sql: string) => {
      if (sql.includes('table_info(user_profiles)')) {
        return state === 'legacy-column'
          ? [{ name: 'id' }, { name: 'calorie_target' }]
          : [{ name: 'id' }, { name: 'preferred_units' }];
      }
      if (sql.includes('table_info(targets)')) {
        return state === 'pre-profile'
          ? [{ name: 'id' }]
          : [{ name: 'id' }, { name: 'macro_profile' }];
      }
      return [];
    }),
    runSync: jest.fn(),
    withTransactionSync: jest.fn((callback: () => void) => callback()),
  } as unknown as SQLiteDatabase;
}

function canonicalSql(db: SQLiteDatabase): string {
  return (db.execSync as jest.Mock).mock.calls.at(-1)?.[0] as string;
}

describe('initialiseSchema', () => {
  it('creates one canonical current schema with no migration helpers', () => {
    const db = createMockDb();

    initialiseSchema(db);

    const sql = canonicalSql(db);
    expect(CURRENT_SCHEMA_VERSION).toBe(13);
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS foods');
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS installed_food_databases');
    expect(sql).toContain("macro_approach TEXT NOT NULL DEFAULT 'percentage'");
    expect(sql).toContain('body_weight_kg REAL');
    expect(sql).toContain('macro_editor_state TEXT');
    expect(sql).toContain('goal_adjustment_calories REAL NOT NULL DEFAULT 0');
    expect(sql).toContain('base_calories REAL');
    expect(sql).toContain("activity_level TEXT NOT NULL DEFAULT 'none'");
    expect(sql).toContain('protein_g_per_kg REAL');
    expect(sql).toContain("macro_profile TEXT NOT NULL DEFAULT 'standard'");
    expect(sql).toContain('CREATE VIRTUAL TABLE IF NOT EXISTS foods_fts');
    expect(sql).toContain('CREATE TRIGGER IF NOT EXISTS foods_fts_insert');
    expect(sql).toContain('food_id TEXT NOT NULL REFERENCES foods(id) ON DELETE RESTRICT');
    expect(sql).toContain('combo_id TEXT NOT NULL REFERENCES meal_combos(id) ON DELETE CASCADE');
    expect(sql).toContain(`schema_version INTEGER NOT NULL DEFAULT ${CURRENT_SCHEMA_VERSION}`);
    expect(sql).not.toContain('ALTER TABLE');
    expect(sql).not.toContain('calorie_target');
  });

  it('records only the consolidated schema version', () => {
    const db = createMockDb('current');

    initialiseSchema(db);

    expect(db.runSync).toHaveBeenCalledWith('DELETE FROM schema_migrations');
    expect(db.runSync).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO schema_migrations'),
      [CURRENT_SCHEMA_VERSION, expect.any(String)]
    );
    expect(db.runSync).toHaveBeenCalledWith('ALTER TABLE foods ADD COLUMN quick_add_protein REAL');
    expect(db.runSync).toHaveBeenCalledWith('ALTER TABLE foods ADD COLUMN quick_add_carbs REAL');
    expect(db.runSync).toHaveBeenCalledWith('ALTER TABLE foods ADD COLUMN quick_add_fat REAL');
    expect(db.runSync).toHaveBeenCalledWith(
      "ALTER TABLE targets ADD COLUMN macro_approach TEXT NOT NULL DEFAULT 'percentage'"
    );
    expect(db.runSync).toHaveBeenCalledWith('ALTER TABLE targets ADD COLUMN body_weight_kg REAL');
    expect(db.runSync).toHaveBeenCalledWith(
      'ALTER TABLE targets ADD COLUMN macro_editor_state TEXT'
    );
    expect(db.runSync).toHaveBeenCalledWith('ALTER TABLE targets ADD COLUMN base_calories REAL');
    expect(db.runSync).toHaveBeenCalledWith('ALTER TABLE targets ADD COLUMN protein_g_per_kg REAL');
    expect(db.runSync).toHaveBeenCalledWith(
      'ALTER TABLE user_profiles ADD COLUMN body_weight_kg REAL'
    );
  });

  it('upgrades version 9 without resetting user data', () => {
    const db = createMockDb('previous');
    initialiseSchema(db);
    expect((db.execSync as jest.Mock).mock.calls[0][0]).not.toContain('DROP TABLE');
    expect(db.runSync).toHaveBeenCalledWith(
      'ALTER TABLE targets ADD COLUMN goal_adjustment_calories REAL NOT NULL DEFAULT 0'
    );
  });

  it('upgrades version 10 without resetting user data', () => {
    const db = createMockDb('previous10');
    initialiseSchema(db);
    expect((db.execSync as jest.Mock).mock.calls[0][0]).not.toContain('DROP TABLE');
    expect(db.runSync).toHaveBeenCalledWith('ALTER TABLE targets ADD COLUMN base_calories REAL');
  });

  it('upgrades version 11 without resetting target history', () => {
    const db = createMockDb('previous11');
    initialiseSchema(db);
    expect((db.execSync as jest.Mock).mock.calls[0][0]).not.toContain('DROP TABLE');
    expect(db.runSync).toHaveBeenCalledWith(
      'ALTER TABLE targets ADD COLUMN macro_editor_state TEXT'
    );
  });

  it('upgrades version 12 with nullable row provenance and no inferred release', () => {
    const db = createMockDb('previous12');
    initialiseSchema(db);
    expect((db.execSync as jest.Mock).mock.calls[0][0]).not.toContain('DROP TABLE');
    expect(db.runSync).toHaveBeenCalledWith('ALTER TABLE foods ADD COLUMN dataset_release TEXT');
    expect(
      (db.runSync as jest.Mock).mock.calls.some(([sql]) =>
        /UPDATE foods.*dataset_release/s.test(sql)
      )
    ).toBe(false);
  });

  it('adds the macro profile column without resetting current user data', () => {
    const db = createMockDb('pre-profile');

    initialiseSchema(db);

    expect(db.runSync).toHaveBeenCalledWith(
      "ALTER TABLE targets ADD COLUMN macro_profile TEXT NOT NULL DEFAULT 'standard'"
    );
    expect(db.runSync).toHaveBeenCalledWith(
      expect.stringContaining("UPDATE targets SET macro_profile = 'custom'")
    );
    expect((db.execSync as jest.Mock).mock.calls[0][0]).not.toContain('DROP TABLE');
  });

  it('forces a clean slate for a deprecated recorded version', () => {
    const db = createMockDb('deprecated');

    initialiseSchema(db);

    const resetSql = (db.execSync as jest.Mock).mock.calls[0][0] as string;
    expect(resetSql).toContain('DROP TABLE IF EXISTS diary_entries');
    expect(resetSql).toContain('DROP TABLE IF EXISTS foods');
    expect(resetSql).toContain('DROP TABLE IF EXISTS schema_migrations');
    expect(resetSql).not.toContain('INSERT INTO');
  });

  it('forces a clean slate when a legacy SQL column marker remains', () => {
    const db = createMockDb('legacy-column');

    initialiseSchema(db);

    expect((db.execSync as jest.Mock).mock.calls[0][0]).toContain(
      'DROP TABLE IF EXISTS user_profiles'
    );
  });

  it('does not reset a database already on the consolidated version', () => {
    const db = createMockDb('current');

    initialiseSchema(db);

    expect(db.execSync).toHaveBeenCalledTimes(1);
    expect(canonicalSql(db)).not.toContain('DROP TABLE IF EXISTS foods');
  });
});
