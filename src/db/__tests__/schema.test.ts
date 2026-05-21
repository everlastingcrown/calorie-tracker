import type { SQLiteDatabase } from 'expo-sqlite';
import { initialiseSchema } from '../schema';

function createMockDb(columns: string[]): SQLiteDatabase {
  return {
    execSync: jest.fn(),
    getFirstSync: jest.fn(),
    getAllSync: jest.fn(() => columns.map((name) => ({ name }))),
    runSync: jest.fn(),
  } as unknown as SQLiteDatabase;
}

describe('initialiseSchema', () => {
  it('creates user profiles without a calorie target column', () => {
    const db = createMockDb(['id', 'preferred_units', 'dietary_preferences']);

    initialiseSchema(db);

    const createSchemaSql = (db.execSync as jest.Mock).mock.calls[1][0] as string;
    const userProfilesSql = createSchemaSql.slice(
      createSchemaSql.indexOf('CREATE TABLE IF NOT EXISTS user_profiles'),
      createSchemaSql.indexOf('CREATE TABLE IF NOT EXISTS sync_metadata')
    );
    expect(userProfilesSql).not.toContain('calorie_target');
  });

  it('migrates legacy user profile rows away from calorie_target', () => {
    const db = createMockDb(['id', 'calorie_target', 'preferred_units', 'dietary_preferences']);

    initialiseSchema(db);

    expect(db.execSync).toHaveBeenLastCalledWith(
      expect.stringContaining('DROP TABLE user_profiles')
    );
    expect(db.execSync).toHaveBeenLastCalledWith(
      expect.not.stringContaining('SELECT id, calorie_target')
    );
  });
});
