import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openSqliteTestDatabase } from '@/db/testing/sqliteTestDatabase';
import type { SQLiteDatabase } from 'expo-sqlite';
import { initialiseSchema } from '@/db/schema';
import { replaceBundledFoods, replaceBundledFoodsAsync } from '@/db/seedFoods';
import { BrandedFoodDatabaseRepository } from '@/db/repositories/BrandedFoodDatabaseRepository';
import { DiaryRepository } from '@/db/repositories/DiaryRepository';
import { MealComboRepository } from '@/db/repositories/MealComboRepository';
import { BackupSerializer } from '../BackupSerializer';
import { MissingFoodSourcesError } from '@/services/import/ImportService';
import type { Food, InstalledFoodDatabase } from '@/types';

const stagingDatabases = new WeakMap<SQLiteDatabase, SQLiteDatabase>();

// Exercise the production SQL, FTS triggers, FK restrictions, and transaction rollback.
function createDatabase() {
  const directory = mkdtempSync(join(tmpdir(), 'release-staging-'));
  const appPath = join(directory, 'app.db');
  const sqlite = new DatabaseSync(appPath);
  const staging = openSqliteTestDatabase(join(directory, 'staging.db'));
  sqlite.exec('PRAGMA foreign_keys = ON');
  const transaction = (callback: () => void) => {
    sqlite.exec('BEGIN');
    try {
      callback();
      sqlite.exec('COMMIT');
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  };
  const db = {
    databasePath: appPath,
    execSync: (sql: string) => sqlite.exec(sql),
    runSync: jest.fn((sql: string, params: never[] = []) => sqlite.prepare(sql).run(...params)),
    getFirstAsync: async (sql: string, params: never[] = []) =>
      sqlite.prepare(sql).get(...params) ?? null,
    getFirstSync: (sql: string, params: never[] = []) => sqlite.prepare(sql).get(...params) ?? null,
    getAllSync: (sql: string, params: never[] = []) => sqlite.prepare(sql).all(...params),
    withTransactionSync: transaction,
    withTransactionAsync: async (callback: () => Promise<void>) => {
      sqlite.exec('BEGIN');
      try {
        await callback();
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
    prepareAsync: async (sql: string) => ({
      executeAsync: async (params: never[]) => sqlite.prepare(sql).run(...params),
      finalizeAsync: async () => undefined,
    }),
    runAsync: async (sql: string, params: never[] = []) => sqlite.prepare(sql).run(...params),
  } as unknown as SQLiteDatabase;
  initialiseSchema(db);
  (db.runSync as jest.Mock).mockClear();
  stagingDatabases.set(db, staging.db);
  return {
    db,
    close: () => {
      sqlite.close();
      staging.close();
      rmSync(directory, { recursive: true, force: true });
    },
  };
}
const sample: Food = {
  id: 'authored-food',
  name: 'Apple',
  caloriesPer100g: 52,
  proteinPer100g: 0.3,
  carbsPer100g: 14,
  fatPer100g: 0.2,
  servingSizeG: 100,
  barcode: null,
  source: 'usda',
  countryCode: 'US',
  createdAt: '2026-01-01T00:00:00.000Z',
};
const branded: InstalledFoodDatabase = {
  id: 'off-us',
  countryCode: 'US',
  countryName: 'United States',
  version: 'release-1',
  foodCount: 1,
  source: 'Open Food Facts',
  license: 'ODbL',
  sha256: 'a'.repeat(64),
  sizeBytes: 1024,
  installedAt: sample.createdAt,
  updatedAt: sample.createdAt,
};
async function install(
  db: SQLiteDatabase,
  source: 'seed' | 'branded',
  version: string,
  foods: Food[]
) {
  if (source === 'seed') replaceBundledFoods(db, version, foods);
  else {
    async function* chunks() {
      yield foods;
    }
    await new BrandedFoodDatabaseRepository(db, () => stagingDatabases.get(db)!).install(
      { ...branded, version },
      chunks()
    );
  }
}
function addReferences(db: SQLiteDatabase) {
  new DiaryRepository(db).create({
    id: 'entry',
    foodId: sample.id,
    date: '2026-09-01',
    mealType: 'breakfast',
    quantityG: 100,
    createdAt: sample.createdAt,
  });
  new MealComboRepository(db).create({
    id: 'meal',
    name: 'Breakfast',
    createdAt: sample.createdAt,
    updatedAt: sample.createdAt,
  });
  new MealComboRepository(db).addItem({
    id: 'item',
    comboId: 'meal',
    foodId: sample.id,
    quantityG: 100,
    sortOrder: 0,
  });
}

describe.each(['seed', 'branded'] as const)('%s release backup round-trip', (source) => {
  let oldPhone: ReturnType<typeof createDatabase>;
  let newPhone: ReturnType<typeof createDatabase>;
  const food = {
    ...sample,
    source: source === 'seed' ? ('usda' as const) : ('branded_database' as const),
  };
  beforeEach(async () => {
    oldPhone = createDatabase();
    newPhone = createDatabase();
    await install(oldPhone.db, source, 'release-1', [food]);
    addReferences(oldPhone.db);
  });
  afterEach(() => {
    oldPhone.close();
    newPhone.close();
  });

  it('keeps removed referenced rows tied to their original release after an upgrade', async () => {
    await install(oldPhone.db, source, 'release-2', []);
    const json = new BackupSerializer(oldPhone.db).serialize();
    const reference = JSON.parse(json).foodReferences[0];
    expect(reference).toMatchObject({
      releaseVersion: 'release-1',
      nutritionSignature: '[52,0.3,14,0.2]',
    });
    expect(JSON.parse(json).foods).toEqual([]);
    await install(newPhone.db, source, 'release-2', []);
    const serializer = new BackupSerializer(newPhone.db);
    const raw = serializer.deserialize(json);
    expect(() => serializer.restore(raw, 'overwrite')).toThrow(MissingFoodSourcesError);
    expect(() => serializer.restore(raw, 'overwrite', 'use_installed')).toThrow(
      MissingFoodSourcesError
    );
    expect(serializer.restore(raw, 'overwrite', 'skip')).toMatchObject({
      diaryEntriesImported: 0,
      mealComboItemsImported: 0,
    });
  });

  it.each([
    ['changed', 80],
    ['unchanged', 52],
  ] as const)(
    'requires acknowledgement for %s food across releases',
    async (_, caloriesPer100g) => {
      const json = new BackupSerializer(oldPhone.db).serialize();
      await install(newPhone.db, source, 'release-2', [{ ...food, caloriesPer100g }]);
      const serializer = new BackupSerializer(newPhone.db);
      const raw = serializer.deserialize(json);
      (newPhone.db.runSync as jest.Mock).mockClear();
      try {
        serializer.restore(raw, 'overwrite');
        throw new Error('Expected review');
      } catch (error) {
        expect(error).toBeInstanceOf(MissingFoodSourcesError);
        const issue = (error as MissingFoodSourcesError).missingSources[0].foodIssues![0];
        expect(issue.reason).toContain('release release-1 → release-2');
        expect(issue.reason.includes('calories or macros changed')).toBe(caloriesPer100g !== 52);
      }
      expect(newPhone.db.runSync).not.toHaveBeenCalled();
      expect(serializer.restore(raw, 'overwrite', 'use_installed')).toMatchObject({
        diaryEntriesImported: 1,
        mealComboItemsImported: 1,
      });
      const restored = serializer.createData();
      expect(restored.foodReferences[0].releaseVersion).toBe('release-2');
      expect(restored.foodReferences[0].nutritionSignature).toBe(`[${caloriesPer100g},0.3,14,0.2]`);
      expect(restored.diaryEntries).toEqual(JSON.parse(json).diaryEntries);
      expect(restored.mealComboItems).toEqual(JSON.parse(json).mealComboItems);
    }
  );

  it('skips affected preference references as well as diary and meal items', async () => {
    const data = new BackupSerializer(oldPhone.db).createData();
    data.appPreferences.favoriteFoodIds = JSON.stringify([sample.id, 'unrelated-intent']);
    data.appPreferences.hiddenRecentFoodIds = JSON.stringify([sample.id]);
    await install(newPhone.db, source, 'release-2', []);
    new BackupSerializer(newPhone.db).restore(data, 'overwrite', 'skip');
    expect(
      newPhone.db.getFirstSync("SELECT value FROM app_preferences WHERE key = 'favoriteFoodIds'")
    ).toEqual({ value: '["unrelated-intent"]' });
    expect(
      newPhone.db.getFirstSync(
        "SELECT value FROM app_preferences WHERE key = 'hiddenRecentFoodIds'"
      )
    ).toEqual({ value: '[]' });
  });

  it.each(['[52,-1,14,0.2]', '[52,null,14,0.2]', '[52,0.3,14]', 'not-json'])(
    'rejects malformed nutrition signatures even with acknowledgement: %s',
    (signature) => {
      const data = new BackupSerializer(oldPhone.db).createData();
      data.foodReferences[0].nutritionSignature = signature;
      (newPhone.db.runSync as jest.Mock).mockClear();
      expect(() =>
        new BackupSerializer(newPhone.db).restore(data, 'overwrite', 'use_installed')
      ).toThrow('Invalid food reference');
      expect(newPhone.db.runSync).not.toHaveBeenCalled();
    }
  );

  it('restores matching releases without a warning', async () => {
    await install(newPhone.db, source, 'release-1', [food]);
    const serializer = new BackupSerializer(newPhone.db);
    expect(
      serializer.restoreJson(new BackupSerializer(oldPhone.db).serialize(), 'overwrite')
        .diaryEntriesImported
    ).toBe(1);
  });

  it('fails closed for legacy version 8 references until explicitly acknowledged', async () => {
    await install(newPhone.db, source, 'release-1', [food]);
    const backup = new BackupSerializer(oldPhone.db).createData();
    const legacy = {
      ...backup,
      version: 8,
      foodReferences: backup.foodReferences.map(
        ({ foodName: _n, releaseVersion: _r, datasetSource: _s, nutritionSignature: _f, ...ref }) =>
          ref
      ),
    };
    const serializer = new BackupSerializer(newPhone.db);
    const raw = serializer.deserialize(JSON.stringify(legacy));
    expect(() => serializer.restore(raw, 'merge')).toThrow(MissingFoodSourcesError);
    expect(serializer.restore(raw, 'merge', 'use_installed').diaryEntriesImported).toBe(1);
  });

  it('detects nutrition changes even if release metadata is unchanged', async () => {
    await install(newPhone.db, source, 'release-1', [{ ...food, proteinPer100g: 2 }]);
    expect(() =>
      new BackupSerializer(newPhone.db).restoreJson(
        new BackupSerializer(oldPhone.db).serialize(),
        'merge'
      )
    ).toThrow(MissingFoodSourcesError);
  });
});

it('records provenance on the asynchronous seed installer', async () => {
  const { db, close } = createDatabase();
  try {
    await replaceBundledFoodsAsync(db, 'async-release', [sample]);
    expect(db.getFirstSync('SELECT dataset_release FROM foods WHERE id = ?', [sample.id])).toEqual({
      dataset_release: 'async-release',
    });
  } finally {
    close();
  }
});
