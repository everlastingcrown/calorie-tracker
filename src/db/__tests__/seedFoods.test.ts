import type { SQLiteDatabase } from 'expo-sqlite';
import { replaceBundledFoods, replaceBundledFoodsAsync, seedBundledFoods } from '../seedFoods';

jest.mock('@/data/foodSeed', () => ({
  bundledFoodSeed: [
    {
      id: 'usda-seed-oatmeal',
      name: 'Oatmeal, cooked',
      caloriesPer100g: 71,
      proteinPer100g: 2.5,
      carbsPer100g: 12,
      fatPer100g: 1.5,
      quality: 'high',
      servingSizeG: 240,
      servingQuantity: 1,
      servingUnit: 'cup',
      servingDescription: '1 cup cooked',
      servingWeightsG: { cup: 240 },
      servingSizes: null,
      barcode: null,
      source: 'usda',
      countryCode: 'US',
      brandName: null,
      imageUrl: null,
      license: 'CC0-1.0',
      sourceUpdatedAt: '2026-04-01T00:00:00.000Z',
      createdAt: '2026-05-28T00:00:00.000Z',
    },
    {
      id: 'afcd-seed-apple',
      name: 'Apple',
      caloriesPer100g: 52,
      proteinPer100g: 0.3,
      carbsPer100g: 13.8,
      fatPer100g: 0.2,
      servingSizeG: 182,
      barcode: null,
      source: 'afcd',
      createdAt: '2026-05-28T00:00:00.000Z',
    },
  ],
}));

function createMockDb(seedVersion: string | null = null): SQLiteDatabase {
  return {
    getFirstSync: jest.fn(() => (seedVersion ? { value: seedVersion } : null)),
    execSync: jest.fn(),
    runSync: jest.fn(),
    withTransactionSync: jest.fn((callback: () => void) => callback()),
  } as unknown as SQLiteDatabase;
}

describe('seedBundledFoods', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('skips seed insertion when the current schema version has already been seeded', () => {
    const db = createMockDb('4');

    seedBundledFoods(db, 4);

    expect(db.withTransactionSync).not.toHaveBeenCalled();
    expect(db.runSync).not.toHaveBeenCalled();
  });

  it('bulk upserts bundled seed foods and records the seeded schema version', () => {
    const db = createMockDb();

    seedBundledFoods(db, 4);

    expect(db.withTransactionSync).toHaveBeenCalledTimes(1);
    expect(db.runSync).toHaveBeenCalledTimes(6);
    expect(db.runSync).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('ON CONFLICT(id) DO UPDATE SET'),
      [
        'usda-seed-oatmeal',
        'Oatmeal, cooked',
        71,
        2.5,
        12,
        1.5,
        'high',
        240,
        1,
        'cup',
        '1 cup cooked',
        JSON.stringify({ cup: 240 }),
        null,
        null,
        'usda',
        'US',
        null,
        null,
        'CC0-1.0',
        '2026-04-01T00:00:00.000Z',
        '2026-05-28T00:00:00.000Z',
      ]
    );
    expect(db.runSync).toHaveBeenLastCalledWith(expect.stringContaining('app_preferences'), [
      'foods_seed_schema_version',
      '4',
      expect.any(String),
    ]);
  });

  it('replaces stale seed rows without deleting foods referenced by user history', () => {
    const db = createMockDb('2.0.0+old');
    const foods = [
      {
        id: 'usda-seed-new',
        name: 'New seed food',
        caloriesPer100g: 100,
        proteinPer100g: 1,
        carbsPer100g: 2,
        fatPer100g: 3,
        servingSizeG: 100,
        barcode: null,
        source: 'usda' as const,
        createdAt: '2026-07-20T00:00:00.000Z',
      },
    ];

    replaceBundledFoods(db, '2.0.0+new', foods);

    expect(db.execSync).toHaveBeenCalledWith(expect.stringContaining('next_bundled_food_ids'));
    expect(db.runSync).toHaveBeenCalledWith(
      expect.stringMatching(/DELETE FROM foods[\s\S]*diary_entries[\s\S]*meal_combo_items/)
    );
    expect(db.runSync).toHaveBeenLastCalledWith(expect.stringContaining('app_preferences'), [
      'foods_seed_schema_version',
      '2.0.0+new',
      expect.any(String),
    ]);
  });

  it('replaces downloaded seed foods through asynchronous SQLite operations', async () => {
    const executeId = jest.fn().mockResolvedValue(undefined);
    const executeFood = jest.fn().mockResolvedValue(undefined);
    const finalizeId = jest.fn().mockResolvedValue(undefined);
    const finalizeFood = jest.fn().mockResolvedValue(undefined);
    const transaction = {
      execAsync: jest.fn().mockResolvedValue(undefined),
      prepareAsync: jest
        .fn()
        .mockResolvedValueOnce({ executeAsync: executeId, finalizeAsync: finalizeId })
        .mockResolvedValueOnce({ executeAsync: executeFood, finalizeAsync: finalizeFood }),
      runAsync: jest.fn().mockResolvedValue(undefined),
    };
    const db = {
      getFirstAsync: jest.fn().mockResolvedValue({ value: '2.0.0+old' }),
      withExclusiveTransactionAsync: jest.fn(async (callback) => callback(transaction)),
    } as unknown as SQLiteDatabase;
    const foods = [
      {
        id: 'usda-seed-new',
        name: 'New seed food',
        caloriesPer100g: 100,
        proteinPer100g: 1,
        carbsPer100g: 2,
        fatPer100g: 3,
        servingSizeG: 100,
        barcode: null,
        source: 'usda' as const,
        createdAt: '2026-07-20T00:00:00.000Z',
      },
    ];

    await replaceBundledFoodsAsync(db, '2.0.0+new', foods);

    expect(db.withExclusiveTransactionAsync).toHaveBeenCalledTimes(1);
    expect(executeId).toHaveBeenCalledWith(['usda-seed-new']);
    expect(executeFood).toHaveBeenCalledWith(expect.arrayContaining(['usda-seed-new']));
    expect(transaction.runAsync).toHaveBeenCalledWith(
      expect.stringMatching(/DELETE FROM foods[\s\S]*diary_entries[\s\S]*meal_combo_items/)
    );
    expect(transaction.runAsync).toHaveBeenLastCalledWith(
      expect.stringContaining('app_preferences'),
      ['foods_seed_schema_version', '2.0.0+new', expect.any(String)]
    );
    expect(finalizeId).toHaveBeenCalledTimes(1);
    expect(finalizeFood).toHaveBeenCalledTimes(1);
  });
});
