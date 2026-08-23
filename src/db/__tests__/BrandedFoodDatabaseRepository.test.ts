import type { SQLiteDatabase } from 'expo-sqlite';
import { BrandedFoodDatabaseRepository } from '../repositories/BrandedFoodDatabaseRepository';
import type { Food, InstalledFoodDatabase } from '@/types';

const transaction = {
  execAsync: jest.fn().mockResolvedValue(undefined),
  runAsync: jest.fn().mockResolvedValue(undefined),
};
const foodUpsertStatement = {
  executeAsync: jest.fn().mockResolvedValue(undefined),
  finalizeAsync: jest.fn().mockResolvedValue(undefined),
};
const db = {
  getAllSync: jest.fn(),
  getFirstAsync: jest.fn(),
  runAsync: transaction.runAsync,
  runSync: jest.fn(),
  prepareAsync: jest.fn().mockResolvedValue(foodUpsertStatement),
  withTransactionSync: jest.fn((callback: () => void) => callback()),
  withTransactionAsync: jest.fn(async (callback: () => Promise<void>) => callback()),
  withExclusiveTransactionAsync: jest.fn(),
} as unknown as SQLiteDatabase;

const database: InstalledFoodDatabase = {
  id: 'off-us',
  countryCode: 'US',
  countryName: 'United States',
  version: '2026-06',
  foodCount: 1,
  source: 'Open Food Facts',
  license: 'ODbL 1.0',
  sha256: 'a'.repeat(64),
  sizeBytes: 1024,
  installedAt: '2026-06-10T00:00:00.000Z',
  updatedAt: '2026-06-10T00:00:00.000Z',
};

const food: Food = {
  id: 'off-us-1',
  name: 'Sample Cereal',
  caloriesPer100g: 380,
  proteinPer100g: 8,
  carbsPer100g: 74,
  fatPer100g: 4,
  quality: 'medium',
  servingSizeG: 40,
  barcode: '123',
  source: 'branded_database',
  countryCode: 'US',
  brandName: 'Sample Brand',
  imageUrl: null,
  license: null,
  sourceUpdatedAt: null,
  createdAt: '2026-06-10T00:00:00.000Z',
};

async function* chunks(foods: Food[], chunkSize = foods.length || 1): AsyncGenerator<Food[]> {
  for (let index = 0; index < foods.length; index += chunkSize) {
    yield foods.slice(index, index + chunkSize);
  }
}

describe('BrandedFoodDatabaseRepository', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    transaction.execAsync.mockResolvedValue(undefined);
    transaction.runAsync.mockResolvedValue(undefined);
    foodUpsertStatement.executeAsync.mockResolvedValue(undefined);
    foodUpsertStatement.finalizeAsync.mockResolvedValue(undefined);
    (db.prepareAsync as jest.Mock).mockResolvedValue(foodUpsertStatement);
    (db.withTransactionAsync as jest.Mock).mockImplementation(
      async (callback: () => Promise<void>) => callback()
    );
    (db.getFirstAsync as jest.Mock).mockImplementation(async (sql: string) => {
      if (sql === 'PRAGMA page_count') return { page_count: 2 };
      if (sql === 'PRAGMA page_size') return { page_size: 4096 };
      if (sql.includes('foods_fts MATCH')) return { id: food.id };
      return null;
    });
  });

  it('bulk upserts foods on the long-lived connection and avoids the crashing exclusive connection close', async () => {
    await new BrandedFoodDatabaseRepository(db).install(database, chunks([food]));

    expect(db.withTransactionAsync).toHaveBeenCalledTimes(1);
    expect(db.withExclusiveTransactionAsync).not.toHaveBeenCalled();
    expect(transaction.execAsync).not.toHaveBeenCalled();
    expect(transaction.runAsync).toHaveBeenCalledWith(
      expect.stringContaining('NOT EXISTS (SELECT 1 FROM diary_entries'),
      [database.countryCode, database.id]
    );
    expect(db.prepareAsync).toHaveBeenCalledTimes(1);
    expect(db.prepareAsync).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO foods'));
    expect(foodUpsertStatement.executeAsync).toHaveBeenCalledWith(
      expect.arrayContaining([
        food.id,
        food.name,
        food.caloriesPer100g,
        food.proteinPer100g,
        food.carbsPer100g,
        food.fatPer100g,
        food.quality,
        food.servingSizeG,
        food.servingSizeG,
        'g',
        null,
        null,
        null,
        food.barcode,
        food.source,
        food.countryCode,
        food.brandName,
        food.imageUrl,
        database.license,
        food.sourceUpdatedAt,
        food.createdAt,
      ])
    );
    expect(foodUpsertStatement.finalizeAsync).toHaveBeenCalledTimes(1);
    expect(transaction.runAsync).toHaveBeenCalledWith(
      expect.stringContaining('installed_food_databases'),
      [
        database.id,
        database.countryCode,
        database.countryName,
        database.version,
        database.foodCount,
        database.source,
        database.license,
        database.sha256,
        database.sizeBytes,
        database.installedAt,
        database.updatedAt,
      ]
    );
  });

  it('reduces native calls by inserting up to 120 foods per statement', async () => {
    const foods = Array.from({ length: 121 }, (_, index) => ({
      ...food,
      id: `${food.id}-${index}`,
    }));
    const executedParams: unknown[][] = [];
    foodUpsertStatement.executeAsync.mockImplementation(async (params: unknown[]) => {
      executedParams.push([...params]);
    });

    await new BrandedFoodDatabaseRepository(db).install(database, chunks(foods));

    expect(db.prepareAsync).toHaveBeenCalledTimes(1);
    expect(foodUpsertStatement.executeAsync).toHaveBeenCalledTimes(2);
    expect(foodUpsertStatement.executeAsync.mock.calls[0][0]).toHaveLength(120 * 21);
    expect(foodUpsertStatement.executeAsync.mock.calls[1][0]).toHaveLength(120 * 21);
    expect(foodUpsertStatement.executeAsync.mock.calls[0][0]).toBe(
      foodUpsertStatement.executeAsync.mock.calls[1][0]
    );
    expect(executedParams[0][0]).toBe(`${food.id}-0`);
    expect(executedParams[0][119 * 21]).toBe(`${food.id}-119`);
    expect(executedParams[1][0]).toBe(`${food.id}-120`);
    expect(executedParams[1][119 * 21]).toBe(`${food.id}-120`);
    expect(foodUpsertStatement.finalizeAsync).toHaveBeenCalledTimes(1);
  });

  it('reports processed and total rows through the install callback', async () => {
    const onRowsProcessed = jest.fn();

    await new BrandedFoodDatabaseRepository(db).install(database, chunks([food]), {
      totalItems: 1,
      onRowsProcessed,
    });

    expect(onRowsProcessed).toHaveBeenCalledWith(1, 1);
  });

  it('reports only SQLite execution time, excluding async chunk production', async () => {
    const diagnostics = jest.fn();
    const onCommitCompleted = jest.fn();
    let elapsedMs = 0;
    transaction.runAsync.mockImplementation(async () => {
      elapsedMs += 2;
    });
    (db.prepareAsync as jest.Mock).mockImplementation(async () => {
      elapsedMs += 2;
      return foodUpsertStatement;
    });
    foodUpsertStatement.executeAsync.mockImplementation(async () => {
      elapsedMs += 2;
    });
    foodUpsertStatement.finalizeAsync.mockImplementation(async () => {
      elapsedMs += 2;
    });
    (db.withTransactionAsync as jest.Mock).mockImplementation(
      async (callback: () => Promise<void>) => {
        elapsedMs += 1;
        await callback();
        elapsedMs += 3;
      }
    );
    async function* delayedChunks(): AsyncGenerator<Food[]> {
      elapsedMs += 100;
      yield [food];
    }

    await new BrandedFoodDatabaseRepository(db).install(database, delayedChunks(), {
      nowMs: () => elapsedMs,
      onDiagnostics: diagnostics,
      onCommitCompleted,
    });

    expect(db.getFirstAsync).toHaveBeenCalledWith('PRAGMA page_count');
    expect(db.getFirstAsync).toHaveBeenCalledWith('PRAGMA page_size');
    expect(db.getFirstAsync).toHaveBeenCalledWith(expect.stringContaining('foods_fts MATCH'), [
      '"Sample Cereal"',
      food.id,
    ]);
    expect(onCommitCompleted).toHaveBeenCalledTimes(1);
    expect(diagnostics).toHaveBeenCalledWith({
      sqliteWritesMs: 14,
      sqliteBatchSize: 120,
      sqliteBatchCount: 1,
      sqliteRowCount: 1,
      databaseSizeBeforeBytes: 8192,
      databaseSizeAfterBytes: 8192,
      firstValidFtsSearchMs: 0,
      firstValidFtsSearchSucceeded: true,
    });
  });

  it('rolls back chunked ingestion when cancellation is requested between batches', async () => {
    const foods = Array.from({ length: 121 }, (_, index) => ({
      ...food,
      id: `${food.id}-${index}`,
    }));
    const cancelled = new Error('cancelled');
    const throwIfCancelled = jest
      .fn()
      .mockImplementationOnce(() => undefined)
      .mockImplementationOnce(() => {
        throw cancelled;
      });

    await expect(
      new BrandedFoodDatabaseRepository(db).install(database, chunks(foods), {
        throwIfCancelled,
      })
    ).rejects.toThrow('Could not install branded food database');

    expect(transaction.runAsync).not.toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO installed_food_databases'),
      expect.anything()
    );
    expect(foodUpsertStatement.finalizeAsync).toHaveBeenCalledTimes(1);
  });

  it('keeps cancellation active until the final transaction write completes', async () => {
    const events: string[] = [];

    await new BrandedFoodDatabaseRepository(db).install(database, chunks([food]), {
      throwIfCancelled: () => events.push('cancel-check'),
      onCommitStarted: () => events.push('commit-started'),
    });

    expect(events.slice(-3)).toEqual(['cancel-check', 'commit-started', 'cancel-check']);
  });

  it('removes orphaned metadata left without branded foods on launch', () => {
    new BrandedFoodDatabaseRepository(db).recoverInterruptedInstallations();

    expect(db.runSync).toHaveBeenCalledWith(expect.stringContaining('NOT EXISTS'));
    expect(db.runSync).toHaveBeenCalledWith(
      expect.stringContaining("foods.source = 'branded_database'")
    );
  });

  it('rolls back a committed install without deleting foods referenced by user history', () => {
    new BrandedFoodDatabaseRepository(db).rollbackInstall(database);

    expect(db.runSync).toHaveBeenCalledWith(
      expect.stringContaining('NOT EXISTS (SELECT 1 FROM diary_entries'),
      [database.countryCode]
    );
    expect(db.runSync).toHaveBeenCalledWith(expect.stringContaining('meal_combo_items'), [
      database.countryCode,
    ]);
    expect(db.runSync).toHaveBeenCalledWith('DELETE FROM installed_food_databases WHERE id = ?', [
      database.id,
    ]);
  });

  it('does not write installed metadata when a later ingestion chunk is invalid', async () => {
    async function* failingChunks(): AsyncGenerator<Food[]> {
      yield [food];
      throw new Error('invalid row');
    }

    await expect(
      new BrandedFoodDatabaseRepository(db).install(database, failingChunks())
    ).rejects.toThrow('Could not install branded food database');

    expect(transaction.runAsync).not.toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO installed_food_databases'),
      expect.anything()
    );
  });

  it('rolls back without metadata when device storage fills during ingestion', async () => {
    foodUpsertStatement.executeAsync.mockRejectedValue(
      new Error('SQLITE_FULL: database or disk is full')
    );

    await expect(
      new BrandedFoodDatabaseRepository(db).install(database, chunks([food]))
    ).rejects.toThrow('Please check device storage space and try again.');
    expect(transaction.runAsync).not.toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO installed_food_databases'),
      expect.anything()
    );
    expect(foodUpsertStatement.finalizeAsync).toHaveBeenCalledTimes(1);
  });

  it('reads installed database metadata', () => {
    (db.getAllSync as jest.Mock).mockReturnValue([
      {
        id: database.id,
        country_code: database.countryCode,
        country_name: database.countryName,
        version: database.version,
        food_count: database.foodCount,
        source: database.source,
        license: database.license,
        sha256: database.sha256,
        size_bytes: database.sizeBytes,
        installed_at: database.installedAt,
        updated_at: database.updatedAt,
      },
    ]);

    expect(new BrandedFoodDatabaseRepository(db).findInstalled()).toEqual([database]);
  });

  it('removes unreferenced branded foods while keeping diary and saved-meal foods', async () => {
    await new BrandedFoodDatabaseRepository(db).remove(database);

    expect(db.withTransactionAsync).toHaveBeenCalledTimes(1);
    expect(db.runAsync).toHaveBeenCalledWith(
      expect.stringContaining('NOT EXISTS (SELECT 1 FROM diary_entries'),
      [database.countryCode]
    );
    expect(db.runAsync).toHaveBeenCalledWith(expect.stringContaining('meal_combo_items'), [
      database.countryCode,
    ]);
    expect(db.runAsync).toHaveBeenCalledWith('DELETE FROM installed_food_databases WHERE id = ?', [
      database.id,
    ]);
  });
});
