import { GoogleHealthService } from '../GoogleHealthService';

const mockHealthConnect = {
  getSdkStatus: jest.fn(),
  initialize: jest.fn(),
  requestPermission: jest.fn(),
  getGrantedPermissions: jest.fn(),
  revokeAllPermissions: jest.fn(),
  aggregateRecord: jest.fn(),
  readRecords: jest.fn(),
  SdkAvailabilityStatus: {
    SDK_UNAVAILABLE: 1,
    SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED: 2,
    SDK_AVAILABLE: 3,
  },
};

function service(): GoogleHealthService {
  return new GoogleHealthService(async () => mockHealthConnect as never);
}

describe('GoogleHealthService', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockHealthConnect.getSdkStatus.mockResolvedValue(3);
    mockHealthConnect.initialize.mockResolvedValue(true);
    mockHealthConnect.readRecords.mockResolvedValue({ records: [] });
    mockHealthConnect.aggregateRecord.mockResolvedValue({});
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('checks existing read permissions without prompting', async () => {
    mockHealthConnect.getGrantedPermissions.mockResolvedValue([
      { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
      { accessType: 'read', recordType: 'TotalCaloriesBurned' },
    ]);
    await expect(service().hasPermissions()).resolves.toBe(true);
    mockHealthConnect.getGrantedPermissions.mockResolvedValue([
      { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
    ]);
    await expect(service().hasPermissions()).resolves.toBe(false);
    expect(mockHealthConnect.requestPermission).not.toHaveBeenCalled();
  });

  it('requests Health Connect calorie permissions', async () => {
    mockHealthConnect.requestPermission.mockResolvedValue([
      { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
      { accessType: 'read', recordType: 'TotalCaloriesBurned' },
    ]);

    await expect(service().requestPermissions()).resolves.toBe(true);
    expect(mockHealthConnect.requestPermission).toHaveBeenCalledWith([
      { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
      { accessType: 'read', recordType: 'TotalCaloriesBurned' },
    ]);
  });

  it('requires both active and total calorie permissions', async () => {
    mockHealthConnect.requestPermission.mockResolvedValue([
      { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
    ]);

    await expect(service().requestPermissions()).resolves.toBe(false);
  });

  it('revokes all Health Connect permissions when disconnected', async () => {
    mockHealthConnect.revokeAllPermissions.mockResolvedValue(undefined);

    await expect(service().disconnect()).resolves.toBeUndefined();

    expect(mockHealthConnect.revokeAllPermissions).toHaveBeenCalledTimes(1);
  });

  it('reports only calorie origins returned by Health Connect', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-08-28T12:00:00.000Z'));
    mockHealthConnect.readRecords.mockImplementation(async (recordType, options) => {
      if (recordType === 'ActiveCaloriesBurned' && !options.pageToken) {
        return {
          records: [{ metadata: { dataOrigin: 'com.samsung.android.app.health' } }],
          pageToken: 'active-page-2',
        };
      }
      if (recordType === 'ActiveCaloriesBurned') {
        return {
          records: [{ metadata: { dataOrigin: 'com.garmin.android.apps.connectmobile' } }],
        };
      }
      return {
        records: [{ metadata: { dataOrigin: 'com.garmin.android.apps.connectmobile' } }],
      };
    });

    await expect(service().getDataOrigins()).resolves.toEqual([
      { id: 'com.garmin.android.apps.connectmobile', label: 'Garmin' },
      { id: 'com.samsung.android.app.health', label: 'Samsung Health' },
    ]);
    expect(mockHealthConnect.readRecords).toHaveBeenCalledTimes(3);
    expect(mockHealthConnect.readRecords).toHaveBeenCalledWith('ActiveCaloriesBurned', {
      pageSize: 1000,
      timeRangeFilter: {
        operator: 'between',
        startTime: '2025-08-28T12:00:00.000Z',
        endTime: '2026-08-28T12:00:00.000Z',
      },
    });
    expect(mockHealthConnect.readRecords).toHaveBeenCalledWith(
      'ActiveCaloriesBurned',
      expect.objectContaining({ pageToken: 'active-page-2' })
    );
  });

  it('reads total calories from Garmin Health Connect aggregates', async () => {
    mockHealthConnect.aggregateRecord
      .mockResolvedValueOnce({
        ACTIVE_CALORIES_TOTAL: { inKilocalories: 345.6 },
        dataOrigins: ['com.garmin.android.apps.connectmobile'],
      })
      .mockResolvedValueOnce({
        ENERGY_TOTAL: { inKilocalories: 2045.2 },
        dataOrigins: ['com.garmin.android.apps.connectmobile'],
      });

    await expect(service().getCaloriesBurned('2026-04-14')).resolves.toEqual([
      {
        type: 'total_calories',
        value: -2045.2,
        date: '2026-04-14',
        source: 'Garmin Health Connect',
        endAt: '2026-04-15T00:00:00.000Z',
        sourceSyncedAt: null,
      },
    ]);
    expect(mockHealthConnect.aggregateRecord).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        recordType: 'ActiveCaloriesBurned',
        timeRangeFilter: expect.objectContaining({ operator: 'between' }),
      })
    );
    expect(mockHealthConnect.aggregateRecord).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        recordType: 'TotalCaloriesBurned',
        timeRangeFilter: expect.objectContaining({ operator: 'between' }),
      })
    );
  });

  it('falls back to active calories when total calories are empty', async () => {
    mockHealthConnect.aggregateRecord
      .mockResolvedValueOnce({
        ACTIVE_CALORIES_TOTAL: { inKilocalories: 345.6 },
        dataOrigins: [],
      })
      .mockResolvedValueOnce({
        ENERGY_TOTAL: { inKilocalories: 0 },
        dataOrigins: [],
      });

    await expect(service().getCaloriesBurned('2026-04-14')).resolves.toEqual([
      {
        type: 'active_calories',
        value: -345.6,
        date: '2026-04-14',
        source: 'Health Connect',
        endAt: '2026-04-15T00:00:00.000Z',
        sourceSyncedAt: null,
      },
    ]);
  });

  it('uses Garmin record metadata for source sync time', async () => {
    mockHealthConnect.aggregateRecord
      .mockResolvedValueOnce({
        ACTIVE_CALORIES_TOTAL: { inKilocalories: 345.6 },
        dataOrigins: ['com.garmin.android.apps.connectmobile'],
      })
      .mockResolvedValueOnce({
        ENERGY_TOTAL: { inKilocalories: 2045.2 },
        dataOrigins: ['com.garmin.android.apps.connectmobile'],
      });
    mockHealthConnect.readRecords.mockResolvedValueOnce({ records: [] }).mockResolvedValueOnce({
      records: [
        {
          endTime: '2026-04-15T00:00:00.000Z',
          metadata: {
            dataOrigin: 'com.other.app',
            lastModifiedTime: '2026-04-14T23:30:00.000Z',
          },
        },
        {
          endTime: '2026-04-15T00:00:00.000Z',
          metadata: {
            dataOrigin: 'com.garmin.android.apps.connectmobile',
            lastModifiedTime: '2026-04-14T18:15:00.000Z',
          },
        },
      ],
    });

    await expect(service().getCaloriesBurned('2026-04-14')).resolves.toEqual([
      expect.objectContaining({
        type: 'total_calories',
        source: 'Garmin Health Connect',
        endAt: '2026-04-15T00:00:00.000Z',
        sourceSyncedAt: '2026-04-14T23:30:00.000Z',
      }),
    ]);
  });

  it('filters Health Connect aggregates to Garmin origins when Garmin sync is requested', async () => {
    mockHealthConnect.readRecords
      .mockResolvedValueOnce({
        records: [
          {
            endTime: '2026-04-15T00:00:00.000Z',
            metadata: {
              dataOrigin: 'com.other.app',
              lastModifiedTime: '2026-04-14T16:00:00.000Z',
            },
          },
        ],
      })
      .mockResolvedValueOnce({
        records: [
          {
            endTime: '2026-04-15T00:00:00.000Z',
            metadata: {
              dataOrigin: 'com.other.app',
              lastModifiedTime: '2026-04-14T16:00:00.000Z',
            },
          },
          {
            endTime: '2026-04-15T00:00:00.000Z',
            metadata: {
              dataOrigin: 'com.garmin.android.apps.connectmobile',
              lastModifiedTime: '2026-04-14T22:10:00.000Z',
            },
          },
        ],
      });
    mockHealthConnect.aggregateRecord
      .mockResolvedValueOnce({
        ACTIVE_CALORIES_TOTAL: { inKilocalories: 620 },
        dataOrigins: ['com.garmin.android.apps.connectmobile'],
      })
      .mockResolvedValueOnce({
        ENERGY_TOTAL: { inKilocalories: 2182 },
        dataOrigins: ['com.garmin.android.apps.connectmobile'],
      });

    await expect(
      service().getCaloriesBurned('2026-04-14', {
        dataOrigin: 'com.garmin.android.apps.connectmobile',
      })
    ).resolves.toEqual([
      expect.objectContaining({
        type: 'total_calories',
        value: -2182,
        date: '2026-04-14',
        source: 'Garmin via Health Connect',
        endAt: '2026-04-15T00:00:00.000Z',
        sourceSyncedAt: '2026-04-14T22:10:00.000Z',
      }),
    ]);
    expect(mockHealthConnect.aggregateRecord).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        recordType: 'ActiveCaloriesBurned',
        dataOriginFilter: ['com.garmin.android.apps.connectmobile'],
      })
    );
    expect(mockHealthConnect.aggregateRecord).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        recordType: 'TotalCaloriesBurned',
        dataOriginFilter: ['com.garmin.android.apps.connectmobile'],
      })
    );
  });

  it('shows a clear retryable error when Garmin Health Connect records cannot be read', async () => {
    mockHealthConnect.readRecords.mockRejectedValueOnce(new Error('native read failed'));

    await expect(
      service().getCaloriesBurned('2026-04-14', {
        dataOrigin: 'com.garmin.android.apps.connectmobile',
      })
    ).rejects.toThrow(
      'Garmin via Health Connect calorie sync failed: unable to read calorie records. Check Health Connect permissions, then retry.'
    );
    expect(mockHealthConnect.aggregateRecord).not.toHaveBeenCalled();
  });

  it('shows a clear retryable error when Garmin Health Connect totals cannot be calculated', async () => {
    mockHealthConnect.readRecords
      .mockResolvedValueOnce({
        records: [
          {
            metadata: {
              dataOrigin: 'com.garmin.android.apps.connectmobile',
              lastModifiedTime: '2026-04-14T16:00:00.000Z',
            },
          },
        ],
      })
      .mockResolvedValueOnce({ records: [] });
    mockHealthConnect.aggregateRecord.mockRejectedValueOnce(new Error('native aggregate failed'));

    await expect(
      service().getCaloriesBurned('2026-04-14', {
        dataOrigin: 'com.garmin.android.apps.connectmobile',
      })
    ).rejects.toThrow(
      'Garmin via Health Connect calorie sync failed: unable to calculate calorie totals. Check Health Connect permissions, then retry.'
    );
  });

  it('uses the latest overlapping Garmin total calorie record for Garmin sync', async () => {
    mockHealthConnect.readRecords.mockResolvedValueOnce({ records: [] }).mockResolvedValueOnce({
      records: [
        {
          startTime: '2026-04-14T00:00:00.000Z',
          endTime: '2026-04-15T00:00:00.000Z',
          energy: { inKilocalories: 2011 },
          metadata: {
            dataOrigin: 'com.garmin.android.apps.connectmobile',
            lastModifiedTime: '2026-04-14T18:15:00.000Z',
          },
        },
        {
          startTime: '2026-04-14T00:00:00.000Z',
          endTime: '2026-04-15T00:00:00.000Z',
          energy: { inKilocalories: 2182 },
          metadata: {
            dataOrigin: 'com.garmin.android.apps.connectmobile',
            lastModifiedTime: '2026-04-14T22:10:00.000Z',
          },
        },
        {
          startTime: '2026-04-14T00:00:00.000Z',
          endTime: '2026-04-15T00:00:00.000Z',
          energy: { inKilocalories: 2400 },
          metadata: {
            dataOrigin: 'com.other.app',
            lastModifiedTime: '2026-04-14T23:00:00.000Z',
          },
        },
      ],
    });
    mockHealthConnect.aggregateRecord
      .mockResolvedValueOnce({
        ACTIVE_CALORIES_TOTAL: { inKilocalories: 620 },
        dataOrigins: ['com.garmin.android.apps.connectmobile'],
      })
      .mockResolvedValueOnce({
        ENERGY_TOTAL: { inKilocalories: 4193 },
        dataOrigins: ['com.garmin.android.apps.connectmobile'],
      });

    await expect(
      service().getCaloriesBurned('2026-04-14', {
        dataOrigin: 'com.garmin.android.apps.connectmobile',
      })
    ).resolves.toEqual([
      {
        type: 'total_calories',
        value: -2182,
        date: '2026-04-14',
        source: 'Garmin via Health Connect',
        endAt: '2026-04-15T00:00:00.000Z',
        sourceSyncedAt: '2026-04-14T22:10:00.000Z',
        syncDetails: [
          {
            recordType: 'TotalCaloriesBurned',
            startTime: '2026-04-14T00:00:00.000Z',
            endTime: '2026-04-15T00:00:00.000Z',
            calories: 2011,
            source: 'com.garmin.android.apps.connectmobile',
            modifiedAt: '2026-04-14T18:15:00.000Z',
            usedInImport: false,
          },
          {
            recordType: 'TotalCaloriesBurned',
            startTime: '2026-04-14T00:00:00.000Z',
            endTime: '2026-04-15T00:00:00.000Z',
            calories: 2182,
            source: 'com.garmin.android.apps.connectmobile',
            modifiedAt: '2026-04-14T22:10:00.000Z',
            usedInImport: true,
          },
        ],
      },
    ]);
  });

  it('does not import non-Garmin Health Connect calories for Garmin sync', async () => {
    mockHealthConnect.readRecords
      .mockResolvedValueOnce({
        records: [
          {
            metadata: {
              dataOrigin: 'com.other.app',
              lastModifiedTime: '2026-04-14T16:00:00.000Z',
            },
          },
        ],
      })
      .mockResolvedValueOnce({
        records: [
          {
            metadata: {
              dataOrigin: 'com.other.app',
              lastModifiedTime: '2026-04-14T16:00:00.000Z',
            },
          },
        ],
      });

    await expect(
      service().getCaloriesBurned('2026-04-14', {
        dataOrigin: 'com.garmin.android.apps.connectmobile',
      })
    ).resolves.toEqual([]);
    expect(mockHealthConnect.aggregateRecord).not.toHaveBeenCalled();
  });
  const origin = 'com.garmin.android.apps.connectmobile';
  const totalRecord = (calories: number, minute: number, source = origin) => ({
    startTime: new Date(Date.UTC(2026, 3, 14, 0, minute)).toISOString(),
    endTime: new Date(Date.UTC(2026, 3, 14, 0, minute + 1)).toISOString(),
    energy: { inKilocalories: calories },
    metadata: { dataOrigin: source },
  });

  it('imports all 501 records and filters every provider page by selected origin', async () => {
    mockHealthConnect.readRecords.mockImplementation(async (type, options) => {
      if (type !== 'TotalCaloriesBurned') return { records: [] };
      return options.pageToken
        ? { records: [totalRecord(800, 500)] }
        : {
            records: Array.from({ length: 500 }, (_, i) => totalRecord(0.4, i)),
            pageToken: 'next',
          };
    });
    mockHealthConnect.aggregateRecord.mockResolvedValue({ ENERGY_TOTAL: { inKilocalories: 1000 } });
    const readings = await service().getCaloriesBurned('2026-04-14', { dataOrigin: origin });
    expect(readings[0].value).toBeCloseTo(-1000);
    expect(readings[0].syncDetails).toHaveLength(501);
    expect(mockHealthConnect.readRecords).toHaveBeenCalledWith(
      'TotalCaloriesBurned',
      expect.objectContaining({ pageToken: 'next', pageSize: 500, dataOriginFilter: [origin] })
    );
    for (const [, options] of mockHealthConnect.readRecords.mock.calls) {
      expect(options.dataOriginFilter).toEqual([origin]);
    }
  });

  it('finds the selected origin on page two even when a provider returns other sources', async () => {
    mockHealthConnect.readRecords.mockImplementation(async (type, options) => {
      if (type !== 'TotalCaloriesBurned') return { records: [] };
      return options.pageToken
        ? { records: [totalRecord(800, 1)] }
        : { records: [totalRecord(200, 0, 'com.other.app')], pageToken: 'next' };
    });
    mockHealthConnect.aggregateRecord.mockResolvedValue({ ENERGY_TOTAL: { inKilocalories: 800 } });
    const readings = await service().getCaloriesBurned('2026-04-14', { dataOrigin: origin });
    expect(readings[0].value).toBe(-800);
    expect(readings[0].syncDetails).toHaveLength(1);
  });

  it('reconciles overlapping records across pages and warns against complete aggregates', async () => {
    const warning = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      mockHealthConnect.readRecords.mockImplementation(async (type, options) => {
        if (type !== 'TotalCaloriesBurned') return { records: [] };
        return options.pageToken
          ? { records: [totalRecord(300, 0), totalRecord(800, 1)] }
          : { records: [totalRecord(200, 0)], pageToken: 'next' };
      });
      mockHealthConnect.aggregateRecord.mockImplementation(async (options) => ({
        ENERGY_TOTAL: { inKilocalories: options.dataOriginFilter ? 1300 : 1600 },
      }));
      const readings = await service().getCaloriesBurned('2026-04-14', { dataOrigin: origin });
      expect(readings[0].value).toBe(-1100);
      expect(readings[0].syncDetails?.map((detail) => detail.usedInImport)).toEqual([
        false,
        true,
        true,
      ]);
      expect(mockHealthConnect.aggregateRecord).toHaveBeenLastCalledWith({
        recordType: 'TotalCaloriesBurned',
        timeRangeFilter: expect.any(Object),
      });
      expect(warning).toHaveBeenCalledWith(
        'Health Connect calorie totals differ from selected records',
        { selectedRecordCalories: 1100, sourceAggregateCalories: 1300, fullAggregateCalories: 1600 }
      );
    } finally {
      warning.mockRestore();
    }
  });

  it('continues past an empty page and uses active calories when selected totals are zero', async () => {
    mockHealthConnect.readRecords.mockImplementation(async (type, options) => {
      if (type === 'ActiveCaloriesBurned') return { records: [totalRecord(80, 0)] };
      return options.pageToken
        ? { records: [totalRecord(0, 0)] }
        : { records: [], pageToken: 'next' };
    });
    mockHealthConnect.aggregateRecord.mockResolvedValue({
      ACTIVE_CALORIES_TOTAL: { inKilocalories: 80 },
      ENERGY_TOTAL: { inKilocalories: 0 },
    });
    await expect(
      service().getCaloriesBurned('2026-04-14', { dataOrigin: origin })
    ).resolves.toEqual([expect.objectContaining({ type: 'active_calories', value: -80 })]);
  });

  it('returns empty for an exhausted empty source without importing another source aggregate', async () => {
    await expect(
      service().getCaloriesBurned('2026-04-14', { dataOrigin: origin })
    ).resolves.toEqual([]);
    expect(mockHealthConnect.aggregateRecord).not.toHaveBeenCalled();
  });

  it('rejects a later-page permission failure instead of importing partial calories', async () => {
    mockHealthConnect.readRecords.mockImplementation(async (type, options) => {
      if (type !== 'TotalCaloriesBurned') return { records: [] };
      if (options.pageToken) throw new Error('source disallowed');
      return { records: [totalRecord(200, 0)], pageToken: 'next' };
    });
    await expect(service().getCaloriesBurned('2026-04-14', { dataOrigin: origin })).rejects.toThrow(
      'unable to read calorie records'
    );
    expect(mockHealthConnect.aggregateRecord).not.toHaveBeenCalled();
  });

  it('bounds endless pagination by page count', async () => {
    let page = 0;
    mockHealthConnect.readRecords.mockImplementation(async (type) =>
      type === 'TotalCaloriesBurned'
        ? { records: [totalRecord(200, 0)], pageToken: String(++page) }
        : { records: [] }
    );
    await expect(service().getCaloriesBurned('2026-04-14', { dataOrigin: origin })).rejects.toThrow(
      'unable to read calorie records'
    );
    expect(page).toBe(100);
    expect(mockHealthConnect.aggregateRecord).not.toHaveBeenCalled();
  });

  it('rejects repeated page tokens', async () => {
    mockHealthConnect.readRecords.mockResolvedValue({ records: [], pageToken: 'same' });
    await expect(service().getCaloriesBurned('2026-04-14')).rejects.toThrow(
      'unable to read calorie records'
    );
    expect(mockHealthConnect.readRecords).toHaveBeenCalledTimes(4);
  });

  it('bounds a hung native read by wall time', async () => {
    jest.useFakeTimers();
    mockHealthConnect.readRecords.mockImplementation(() => new Promise(() => {}));
    const result = expect(
      service().getCaloriesBurned('2026-04-14', { dataOrigin: origin })
    ).rejects.toThrow('unable to read calorie records');
    await jest.advanceTimersByTimeAsync(15_000);
    await result;
    expect(jest.getTimerCount()).toBe(0);
    expect(mockHealthConnect.aggregateRecord).not.toHaveBeenCalled();
  });
  it('does not warn for small aggregate rounding differences', async () => {
    const warning = jest.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      mockHealthConnect.readRecords.mockImplementation(async (type) => ({
        records: type === 'TotalCaloriesBurned' ? [totalRecord(1000, 0)] : [],
      }));
      mockHealthConnect.aggregateRecord.mockResolvedValue({
        ENERGY_TOTAL: { inKilocalories: 1001 },
      });
      await service().getCaloriesBurned('2026-04-14', { dataOrigin: origin });
      expect(warning).not.toHaveBeenCalled();
    } finally {
      warning.mockRestore();
    }
  });

  it('shares the wall-time budget across pages', async () => {
    jest.useFakeTimers();
    mockHealthConnect.readRecords.mockImplementation((type, options) => {
      if (type !== 'TotalCaloriesBurned') return Promise.resolve({ records: [] });
      return new Promise((resolve) => {
        setTimeout(
          () =>
            resolve({
              records: [totalRecord(200, 0)],
              pageToken: options.pageToken ? undefined : 'next',
            }),
          10_000
        );
      });
    });
    const result = expect(
      service().getCaloriesBurned('2026-04-14', { dataOrigin: origin })
    ).rejects.toThrow('unable to read calorie records');
    await jest.advanceTimersByTimeAsync(15_000);
    await result;
    expect(mockHealthConnect.aggregateRecord).not.toHaveBeenCalled();
    // The native promise cannot be cancelled; its eventual completion is ignored.
    await jest.advanceTimersByTimeAsync(5_000);
    expect(mockHealthConnect.aggregateRecord).not.toHaveBeenCalled();
  });
});
