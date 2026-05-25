import type { SQLiteDatabase } from 'expo-sqlite';
import * as SQLite from 'expo-sqlite';
import { getDatabase, _resetDatabaseForTesting } from '../database';
import { initialiseSchema } from '../schema';

jest.mock('expo-sqlite', () => ({
  openDatabaseSync: jest.fn(),
}));

jest.mock('../schema', () => ({
  initialiseSchema: jest.fn(),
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

  it('enables foreign key enforcement before initialising schema', () => {
    getDatabase();

    expect(SQLite.openDatabaseSync).toHaveBeenCalledWith('calorie_tracker.db');
    expect(mockDb.execSync).toHaveBeenCalledWith('PRAGMA foreign_keys = ON');
    expect(initialiseSchema).toHaveBeenCalledWith(mockDb);
    expect((mockDb.execSync as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(
      (initialiseSchema as jest.Mock).mock.invocationCallOrder[0]
    );
  });
});
