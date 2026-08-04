import type { SQLiteDatabase } from 'expo-sqlite';
import * as SQLite from 'expo-sqlite';
import { getDatabase, _resetDatabaseForTesting } from '../database';
import { seedBundledFoods } from '../seedFoods';
import { CURRENT_SCHEMA_VERSION, initialiseSchema } from '../schema';
import { BrandedFoodDatabaseRepository } from '../repositories/BrandedFoodDatabaseRepository';

jest.mock('expo-sqlite', () => ({
  openDatabaseSync: jest.fn(),
}));

jest.mock('../schema', () => ({
  CURRENT_SCHEMA_VERSION: 5,
  initialiseSchema: jest.fn(),
}));

jest.mock('../seedFoods', () => ({
  seedBundledFoods: jest.fn(),
}));

jest.mock('../repositories/BrandedFoodDatabaseRepository', () => ({
  BrandedFoodDatabaseRepository: jest.fn(() => ({
    recoverInterruptedInstallations: jest.fn(),
  })),
}));

describe('getDatabase', () => {
  const mockDb = {
    execSync: jest.fn(),
  } as unknown as SQLiteDatabase;

  beforeEach(() => {
    jest.clearAllMocks();
    _resetDatabaseForTesting();
    (SQLite.openDatabaseSync as jest.Mock).mockReturnValue(mockDb);
  });

  it('enables foreign keys, initialises schema, then seeds bundled foods', () => {
    getDatabase();

    expect(SQLite.openDatabaseSync).toHaveBeenCalledWith('calorie_tracker.db');
    expect(mockDb.execSync).toHaveBeenCalledWith('PRAGMA foreign_keys = ON');
    expect(initialiseSchema).toHaveBeenCalledWith(mockDb);
    expect(BrandedFoodDatabaseRepository).toHaveBeenCalledWith(mockDb);
    expect(seedBundledFoods).toHaveBeenCalledWith(mockDb, CURRENT_SCHEMA_VERSION);
    expect((mockDb.execSync as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(
      (initialiseSchema as jest.Mock).mock.invocationCallOrder[0]
    );
    expect((initialiseSchema as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(
      (seedBundledFoods as jest.Mock).mock.invocationCallOrder[0]
    );
  });
});
