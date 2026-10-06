import type { SQLiteDatabase } from 'expo-sqlite';

jest.mock('expo-sqlite', () => ({ openDatabaseSync: jest.fn() }));

it('keeps one dedicated staging-file connection for the process lifetime', () => {
  jest.isolateModules(() => {
    const sqlite = require('expo-sqlite') as typeof import('expo-sqlite');
    const staging = { closeSync: jest.fn(), closeAsync: jest.fn() } as unknown as SQLiteDatabase;
    (sqlite.openDatabaseSync as jest.Mock).mockReturnValue(staging);
    const { getBrandedInstallDatabase } = require('../brandedInstallDatabase');
    expect(getBrandedInstallDatabase()).toBe(staging);
    expect(getBrandedInstallDatabase()).toBe(staging);
    expect(sqlite.openDatabaseSync).toHaveBeenCalledTimes(1);
    expect(sqlite.openDatabaseSync).toHaveBeenCalledWith('calorie_tracker_branded_install.db');
    expect(staging.closeSync).not.toHaveBeenCalled();
    expect(staging.closeAsync).not.toHaveBeenCalled();
  });
});
