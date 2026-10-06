import { Platform } from 'react-native';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { BurnEntry } from '@/types';
import { GoogleHealthService } from '@/services/health/GoogleHealthService';
import { AppleHealthService } from '@/services/health/AppleHealthService';
import { ExportService } from '@/services/export/ExportService';
import { ImportService } from '@/services/import/ImportService';
import { GoogleDriveSyncService } from '@/services/sync/GoogleDriveSyncService';
import { GoogleDriveStorageProvider } from '@/services/sync/GoogleDriveStorageProvider';

let mockEntries: BurnEntry[] = [];
const mockBurnRepository = {
  findAll: jest.fn(() => mockEntries),
  findAllDeletedHealthEntries: jest.fn(() => []),
  create: jest.fn((entry: BurnEntry) => mockEntries.push(entry)),
  delete: jest.fn(),
  deleteDailyHealthEntriesByDateExcept: jest.fn(() => false),
  isHealthEntryDeleted: jest.fn(() => false),
  clearDeletedHealthEntry: jest.fn(),
};
jest.mock('@/db/repositories/BurnRepository', () => ({
  BurnRepository: jest.fn(() => mockBurnRepository),
}));
jest.mock('@/stores/storageRepositories', () => ({
  createBurnEntryStorage: () => mockBurnRepository,
}));
jest.mock('@/stores/refreshAfterRestore', () => ({ refreshStoresAfterRestore: jest.fn() }));
jest.mock('@/services/widget/CalorieWidget', () => ({ refreshAndroidCalorieWidget: jest.fn() }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
  deleteItemAsync: jest.fn(async () => {}),
}));

const { useBurnStore }: typeof import('@/stores/burnStore') = require('@/stores/burnStore');

const date = '2026-04-14';
const origin = 'com.example.fitness';
const source = { name: 'Fitness App', bundleIdentifier: origin };
const start = `${date}T10:00:00.000Z`;

// Shared provider fixtures: keep interval and provenance data through both transports.
// Overlap and pagination fixes can extend these cases without mocking the backup codec.
async function readings(platform: 'android' | 'ios', mode: string) {
  const end =
    mode === 'zero-interval'
      ? start
      : mode === 'short-interval'
        ? `${date}T10:00:10.000Z`
        : `${date}T11:00:00.000Z`;
  const activeOnly = mode === 'active-only';
  const options =
    ['all-source', 'mirrored', 'cross-midnight'].includes(mode) || activeOnly
      ? {}
      : { dataOrigin: origin };
  if (platform === 'android') {
    const record = {
      startTime: start,
      endTime: end,
      energy: { inKilocalories: 2400 },
      metadata: { dataOrigin: origin, lastModifiedTime: end },
    };
    const native = {
      getSdkStatus: async () => 3,
      initialize: async () => true,
      SdkAvailabilityStatus: { SDK_AVAILABLE: 3 },
      readRecords: async (type: string) => ({
        records: type === 'TotalCaloriesBurned' && activeOnly ? [] : [record],
      }),
      aggregateRecord: async ({ recordType }: { recordType: string }) =>
        recordType === 'ActiveCaloriesBurned'
          ? { ACTIVE_CALORIES_TOTAL: { inKilocalories: 300 }, dataOrigins: [origin] }
          : { ENERGY_TOTAL: { inKilocalories: activeOnly ? 0 : 2400 }, dataOrigins: [origin] },
    };
    return new GoogleHealthService(async () => native as never).getCaloriesBurned(date, options);
  }
  const native = {
    isHealthDataAvailable: () => true,
    querySources: async () => [source],
    queryStatisticsCollectionForQuantity: async (type: string) =>
      type.includes('Basal') && activeOnly
        ? []
        : [
            ...(mode === 'cross-midnight'
              ? [
                  {
                    startDate: new Date('2026-04-13T00:00:00'),
                    sumQuantity: { quantity: 150, unit: 'kcal' },
                  },
                ]
              : []),
            {
              startDate: new Date(`${date}T00:00:00`),
              sumQuantity: { quantity: type.includes('Basal') ? 2100 : 300, unit: 'kcal' },
            },
          ],
    queryQuantitySamples: async (type: string) =>
      type.includes('Basal') && activeOnly
        ? []
        : [
            {
              quantity: type.includes('Basal') ? 2100 : 300,
              startDate: new Date(start),
              endDate: new Date(end),
              sourceRevision: { source },
            },
            ...(['mirrored', 'cross-midnight'].includes(mode)
              ? [
                  {
                    quantity: mode === 'cross-midnight' ? 600 : type.includes('Basal') ? 2100 : 300,
                    startDate: new Date(
                      mode === 'cross-midnight' ? '2026-04-13T23:00:00.000Z' : start
                    ),
                    endDate: new Date(mode === 'cross-midnight' ? '2026-04-14T01:00:00.000Z' : end),
                    sourceRevision: {
                      source: { name: 'Mirroring App', bundleIdentifier: 'com.example.mirror' },
                    },
                  },
                ]
              : []),
          ],
  };
  return new AppleHealthService(async () => native as never).getCaloriesBurned(date, options);
}

const cases = (['android', 'ios'] as const).flatMap((platform) =>
  [
    'all-source',
    'selected-source',
    'active-only',
    'short-interval',
    'zero-interval',
    ...(platform === 'ios' ? ['mirrored', 'cross-midnight'] : []),
  ].map((mode) => ({
    platform,
    mode,
  }))
);

describe('health backup round-trips', () => {
  const originalPlatform = Platform.OS;
  beforeEach(() => {
    jest.clearAllMocks();
    mockEntries = [];
    useBurnStore.setState({ entries: [], weeklyEntries: [], historyEntries: [] });
  });
  afterEach(() => {
    Platform.OS = originalPlatform;
    jest.restoreAllMocks();
  });

  it.each(cases)('restores $platform $mode through JSON and Drive', async ({ platform, mode }) => {
    Platform.OS = platform;
    const db = {
      getAllSync: jest.fn(() => []),
      getFirstSync: jest.fn(() => null),
      runSync: jest.fn(),
      withTransactionSync: (fn: () => void) => fn(),
    } as unknown as SQLiteDatabase;
    const entry = useBurnStore
      .getState()
      .importHealthReadings(date, await readings(platform, mode));
    expect(entry).not.toBeNull();
    const expectedDuration =
      platform === 'ios' ||
      mode === 'short-interval' ||
      mode === 'zero-interval' ||
      (platform === 'android' && mode !== 'selected-source')
        ? 0
        : 60;
    expect(entry!.durationMinutes).toBe(expectedDuration);
    expect(entry!.sourceType).toBe(
      mode === 'active-only' ? 'synced_active_calories' : 'synced_total_calories'
    );

    if (platform === 'ios') {
      expect(entry!.caloriesBurned).toBe(mode === 'active-only' ? -300 : -2400);
      expect(entry!.syncDetails).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            recordType: 'ActiveEnergyBurned (HealthKit daily aggregate)',
            calories: 300,
            usedInImport: true,
          }),
          expect.objectContaining({ source: source.name, usedInImport: false }),
        ])
      );
      if (['mirrored', 'cross-midnight'].includes(mode)) {
        expect(entry!.syncDetails).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ source: 'Mirroring App', usedInImport: false }),
          ])
        );
      }
    }

    const json = new ExportService(db).exportAsJson();
    // Export is read-only, including for existing zero-duration database records.
    expect(mockEntries).toEqual([entry]);
    mockEntries = [];
    const importer = new ImportService(db);
    expect(importer.importData(importer.parse(json), 'overwrite').burnEntriesImported).toBe(1);
    expect(mockEntries).toEqual([entry]);

    let remoteJson: string | null = null;
    jest
      .spyOn(GoogleDriveStorageProvider.prototype, 'findBackup')
      .mockImplementation(async () => (remoteJson ? { id: 'backup' } : null));
    jest
      .spyOn(GoogleDriveStorageProvider.prototype, 'uploadBackup')
      .mockImplementation(async (_token, json) => {
        remoteJson = json;
      });
    jest
      .spyOn(GoogleDriveStorageProvider.prototype, 'downloadBackup')
      .mockImplementation(async () => remoteJson!);
    const service = () =>
      new GoogleDriveSyncService(db, {
        clock: () => new Date(`${date}T12:00:00.000Z`),
        deviceModel: () => platform,
        generateDeviceId: () => 'test-device',
        currentAppState: () => 'active',
        subscribeToAppState: () => ({ remove: jest.fn() }),
      });
    expect((await service().syncNow('test-token')).state).toBe('synced');
    expect(remoteJson).not.toBeNull();
    mockEntries = [];
    const restored = await service().syncNow('test-token');
    expect(restored).toMatchObject({ state: 'synced', authoritativeSide: 'remote' });
    expect(mockEntries).toEqual([entry]);
  });
});
