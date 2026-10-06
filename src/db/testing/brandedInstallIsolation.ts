import type { SQLiteDatabase } from 'expo-sqlite';
import { initialiseSchema } from '../schema';
import { BrandedFoodDatabaseRepository } from '../repositories/BrandedFoodDatabaseRepository';
import { DiaryRepository } from '../repositories/DiaryRepository';
import { BurnRepository } from '../repositories/BurnRepository';
import { FoodRepository } from '../repositories/FoodRepository';
import type { Food, InstalledFoodDatabase } from '@/types';

export const isolationScenarios = [
  'success',
  'manual cancel',
  'malformed final chunk',
  'staging database failure',
  'publication database failure',
  'cancel before commit',
] as const;
export type IsolationScenario = (typeof isolationScenarios)[number];

/** Run only against disposable databases. Shared by host SQL tests and Expo device probes. */
export async function checkBrandedInstallIsolation(
  db: SQLiteDatabase,
  staging: SQLiteDatabase,
  scenario: IsolationScenario
): Promise<void> {
  const check = (condition: boolean, message: string) => {
    if (!condition) throw new Error(`${scenario}: ${message}`);
  };
  initialiseSchema(db);
  const food: Food = {
    id: 'isolation-food',
    name: 'Isolation cereal',
    caloriesPer100g: 380,
    proteinPer100g: 8,
    carbsPer100g: 74,
    fatPer100g: 4,
    servingSizeG: 40,
    barcode: null,
    source: 'branded_database',
    countryCode: 'US',
    createdAt: '2026-10-01T00:00:00.000Z',
  };
  const metadata: InstalledFoodDatabase = {
    id: 'isolation-us',
    countryCode: 'US',
    countryName: 'United States',
    version: 'old',
    foodCount: 1,
    source: 'Open Food Facts',
    license: 'ODbL',
    sha256: 'a'.repeat(64),
    sizeBytes: 1024,
    installedAt: food.createdAt,
    updatedAt: food.createdAt,
  };
  const repo = new BrandedFoodDatabaseRepository(db, () => staging);
  async function* initial() {
    yield [food];
  }
  await repo.install(metadata, initial());
  const diary = new DiaryRepository(db);
  const entry = {
    id: 'edited',
    foodId: food.id,
    date: '2026-10-01',
    mealType: 'breakfast' as const,
    quantityG: 100,
    createdAt: food.createdAt,
  };
  diary.create(entry);
  diary.create({ ...entry, id: 'deleted' });
  const burns = new BurnRepository(db);
  burns.create({
    id: 'health-old',
    name: 'Old health snapshot',
    date: entry.date,
    durationMinutes: 0,
    caloriesBurned: 100,
    sourceType: 'synced_active_calories',
    createdAt: food.createdAt,
  });
  let cancelled = false;
  let writesCompleted = false;
  async function* incoming() {
    yield [{ ...food, caloriesPer100g: 400 }];
    // These execute while ingestion's native staging transaction is open.
    diary.create({ ...entry, id: 'added' });
    diary.update({ ...entry, quantityG: 75 });
    diary.delete('deleted'); // Opens its own synchronous transaction.
    burns.create({
      id: 'exercise',
      name: 'Walk',
      date: entry.date,
      durationMinutes: 30,
      caloriesBurned: 150,
      createdAt: food.createdAt,
    });
    burns.deleteDailyHealthEntriesByDateExcept(entry.date, 'health-new');
    burns.create({
      id: 'health-new',
      name: 'Health snapshot',
      date: entry.date,
      durationMinutes: 0,
      caloriesBurned: 250,
      sourceType: 'synced_active_calories',
      createdAt: food.createdAt,
    });
    db.runSync(
      "INSERT OR REPLACE INTO app_preferences (key, value, updated_at) VALUES ('theme', 'dark', '2026-10-01T00:00:00.000Z')"
    );
    check(!db.isInTransactionSync(), 'app connection has an open transaction during ingestion');
    writesCompleted = true;
    if (scenario === 'manual cancel') cancelled = true;
    if (scenario === 'malformed final chunk') throw new Error('Malformed final chunk');
    // Force a real native SQLite constraint failure, rather than mocking rollback.
    yield [
      {
        ...food,
        id: 'second-food',
        name: scenario === 'staging database failure' ? null! : 'Second cereal',
      },
    ];
  }
  if (scenario === 'publication database failure') {
    db.execSync(`CREATE TRIGGER isolation_fail_metadata BEFORE UPDATE ON installed_food_databases
      BEGIN SELECT RAISE(ABORT, 'injected publication failure'); END`);
  }
  let failure: unknown;
  let completed = false;
  try {
    await repo.install({ ...metadata, version: 'new', foodCount: 2 }, incoming(), {
      throwIfCancelled: () => {
        check(!db.isInTransactionSync(), 'singleton enlisted in installation transaction');
        if (cancelled) throw new Error('Cancelled');
      },
      onCommitStarted: () => {
        if (scenario === 'cancel before commit') cancelled = true;
      },
      onCommitCompleted: () => {
        completed = true;
      },
    });
  } catch (error) {
    failure = error;
  }
  if (!writesCompleted && failure) throw failure;
  check(writesCompleted, 'concurrent diary or health mutation failed');
  check(
    scenario === 'success' ? !failure && completed : !!failure && !completed,
    'unexpected install outcome'
  );
  check(
    db.getFirstSync<{ quantity_g: number }>(
      "SELECT quantity_g FROM diary_entries WHERE id = 'edited'"
    )?.quantity_g === 75,
    'diary edit lost'
  );
  check(!!db.getFirstSync("SELECT id FROM diary_entries WHERE id = 'added'"), 'diary add lost');
  check(!db.getFirstSync("SELECT id FROM diary_entries WHERE id = 'deleted'"), 'diary delete lost');
  check(!!db.getFirstSync("SELECT id FROM burn_entries WHERE id = 'exercise'"), 'exercise lost');
  check(
    !!db.getFirstSync("SELECT id FROM burn_entries WHERE id = 'health-new'"),
    'health import lost'
  );
  check(
    !db.getFirstSync("SELECT id FROM burn_entries WHERE id = 'health-old'"),
    'health snapshot removal lost'
  );
  check(
    db.getFirstSync<{ value: string }>("SELECT value FROM app_preferences WHERE key = 'theme'")
      ?.value === 'dark',
    'preference lost'
  );
  check(
    repo.findInstalled()[0]?.version === (scenario === 'success' ? 'new' : 'old'),
    'metadata not atomic'
  );
  check(
    new FoodRepository(db).findById(food.id)?.caloriesPer100g ===
      (scenario === 'success' ? 400 : 380),
    'food replacement not atomic'
  );
  check(
    !!db.getFirstSync("SELECT rowid FROM foods_fts WHERE foods_fts MATCH 'cereal'"),
    'FTS lost'
  );
  check(!db.isInTransactionSync() && !staging.isInTransactionSync(), 'transaction leaked');
  check(
    !staging
      .getAllSync<{ name: string }>('PRAGMA database_list')
      .some((row) => row.name === 'app_install'),
    'attachment leaked'
  );
  if (scenario === 'publication database failure')
    db.execSync('DROP TRIGGER isolation_fail_metadata');
  // Verify cleanup and connection reuse after failures, without closing the native connections.
  await repo.install({ ...metadata, version: 'retry' }, initial());
  check(repo.findInstalled()[0]?.version === 'retry', 'retry failed');
}
