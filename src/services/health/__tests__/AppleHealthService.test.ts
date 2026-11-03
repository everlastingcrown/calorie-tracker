import {
  AppleHealthEntitlementError,
  AppleHealthUnavailableError,
  AppleHealthService,
} from '../AppleHealthService';

const appleWatch = { name: 'Alex’s Apple Watch', bundleIdentifier: 'com.apple.health.watch' };
const fitnessApp = { name: 'Fitness App', bundleIdentifier: 'com.example.fitness' };
const mockHealthKit = {
  isHealthDataAvailable: jest.fn(),
  requestAuthorization: jest.fn(),
  querySources: jest.fn(),
  queryQuantitySamples: jest.fn(),
  queryStatisticsCollectionForQuantity: jest.fn(),
};

function statistics(quantity: number, date = '2026-04-14') {
  return [{ startDate: new Date(`${date}T00:00:00`), sumQuantity: { quantity, unit: 'kcal' } }];
}

function service(): AppleHealthService {
  return new AppleHealthService(async () => mockHealthKit as never);
}

function sample(
  quantity: number,
  source = appleWatch,
  startDate = '2026-04-14T10:00:00.000Z',
  endDate = '2026-04-14T11:00:00.000Z'
) {
  return {
    quantity,
    startDate: new Date(startDate),
    endDate: new Date(endDate),
    sourceRevision: { source },
  };
}

describe('AppleHealthService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers().setSystemTime(new Date('2026-04-14T12:00:00.000Z'));
    mockHealthKit.isHealthDataAvailable.mockReturnValue(true);
    mockHealthKit.requestAuthorization.mockResolvedValue(true);
    mockHealthKit.querySources.mockResolvedValue([]);
    mockHealthKit.queryQuantitySamples.mockResolvedValue([]);
    mockHealthKit.queryStatisticsCollectionForQuantity.mockResolvedValue([]);
  });

  afterEach(() => jest.useRealTimers());

  it('requests read-only active and basal energy permissions', async () => {
    await expect(service().requestPermissions()).resolves.toBe(true);

    expect(mockHealthKit.requestAuthorization).toHaveBeenCalledWith({
      toRead: [
        'HKQuantityTypeIdentifierActiveEnergyBurned',
        'HKQuantityTypeIdentifierBasalEnergyBurned',
      ],
    });
  });

  it('preserves unavailable and rejected authorization errors', async () => {
    mockHealthKit.isHealthDataAvailable.mockReturnValue(false);
    await expect(service().requestPermissions()).rejects.toBeInstanceOf(
      AppleHealthUnavailableError
    );
    expect(mockHealthKit.requestAuthorization).not.toHaveBeenCalled();

    mockHealthKit.isHealthDataAvailable.mockReturnValue(true);
    mockHealthKit.requestAuthorization.mockRejectedValue(new Error('restricted'));
    await expect(service().requestPermissions()).rejects.toThrow('restricted');
  });

  it('preserves bridge loading failures rather than treating them as unavailable', async () => {
    const error = new Error('HealthKit native module is not registered');
    const brokenService = new AppleHealthService(async () => {
      throw error;
    });
    await expect(brokenService.requestPermissions()).rejects.toBe(error);
  });

  it('preserves an incomplete authorization result', async () => {
    mockHealthKit.requestAuthorization.mockResolvedValue(false);
    await expect(service().requestPermissions()).resolves.toBe(false);
  });

  it('recognizes alternate HealthKit entitlement errors', async () => {
    mockHealthKit.requestAuthorization.mockRejectedValue(
      new Error('HealthKit capability is missing')
    );
    await expect(service().requestPermissions()).rejects.toBeInstanceOf(
      AppleHealthEntitlementError
    );
  });

  it('surfaces a missing HealthKit entitlement as a specific actionable error', async () => {
    mockHealthKit.requestAuthorization.mockRejectedValue(
      new Error('Missing com.apple.developer.healthkit entitlement.')
    );

    const permissionRequest = service().requestPermissions();
    await expect(permissionRequest).rejects.toEqual(
      expect.objectContaining({
        name: 'AppleHealthEntitlementError',
        message: expect.stringMatching(/Apple Health entitlement is missing/i),
      })
    );
    await expect(service().requestPermissions()).rejects.toBeInstanceOf(
      AppleHealthEntitlementError
    );
  });

  it('returns deduplicated source metadata from both calorie types', async () => {
    mockHealthKit.querySources
      .mockResolvedValueOnce([fitnessApp, appleWatch])
      .mockResolvedValueOnce([appleWatch]);

    await expect(service().getDataOrigins()).resolves.toEqual([
      { id: 'com.apple.health.watch', label: 'Alex’s Apple Watch' },
      { id: 'com.example.fitness', label: 'Fitness App' },
    ]);
  });

  it('imports active plus basal energy as total calories with source details', async () => {
    mockHealthKit.queryStatisticsCollectionForQuantity
      .mockResolvedValueOnce(statistics(125))
      .mockResolvedValueOnce(statistics(900));
    mockHealthKit.queryQuantitySamples
      .mockResolvedValueOnce([
        sample(100),
        sample(25, appleWatch, '2026-04-14T11:00:00.000Z', '2026-04-14T11:30:00.000Z'),
      ])
      .mockResolvedValueOnce([sample(900, appleWatch, '2026-04-14T00:00:00.000Z')]);

    await expect(service().getCaloriesBurned('2026-04-14')).resolves.toEqual([
      expect.objectContaining({
        type: 'total_calories',
        value: -1025,
        date: '2026-04-14',
        source: 'Apple Health',
        endAt: '2026-04-14T12:00:00.000Z',
        sourceSyncedAt: '2026-04-14T11:30:00.000Z',
        syncDetails: expect.arrayContaining([
          expect.objectContaining({
            recordType: 'ActiveEnergyBurned',
            calories: 100,
            source: 'Alex’s Apple Watch',
          }),
          expect.objectContaining({
            recordType: 'BasalEnergyBurned',
            calories: 900,
            source: 'Alex’s Apple Watch',
          }),
        ]),
      }),
    ]);
  });

  it('filters calories to the selected HealthKit source', async () => {
    mockHealthKit.queryStatisticsCollectionForQuantity
      .mockResolvedValueOnce(statistics(250))
      .mockResolvedValueOnce([]);
    mockHealthKit.querySources.mockResolvedValue([appleWatch, fitnessApp]);
    mockHealthKit.queryQuantitySamples
      .mockResolvedValueOnce([sample(250, fitnessApp)])
      .mockResolvedValueOnce([]);

    await expect(
      service().getCaloriesBurned('2026-04-14', { dataOrigin: fitnessApp.bundleIdentifier })
    ).resolves.toEqual([
      expect.objectContaining({
        type: 'active_calories',
        value: -250,
        source: 'Fitness App via Apple Health',
      }),
    ]);
    expect(mockHealthKit.queryStatisticsCollectionForQuantity).toHaveBeenCalledWith(
      'HKQuantityTypeIdentifierActiveEnergyBurned',
      ['cumulativeSum'],
      new Date('2026-04-14T00:00:00'),
      { day: 1 },
      expect.objectContaining({
        filter: expect.objectContaining({ sources: [fitnessApp] }),
        unit: 'kcal',
      })
    );
    expect(mockHealthKit.queryQuantitySamples).toHaveBeenCalledWith(
      'HKQuantityTypeIdentifierActiveEnergyBurned',
      expect.objectContaining({
        filter: expect.objectContaining({ sources: [fitnessApp] }),
        limit: 0,
        unit: 'kcal',
      })
    );
  });

  it('returns no readings when a previously selected source is absent', async () => {
    mockHealthKit.querySources.mockResolvedValue([appleWatch]);

    await expect(
      service().getCaloriesBurned('2026-04-14', { dataOrigin: 'com.example.missing' })
    ).resolves.toEqual([]);
    expect(mockHealthKit.queryQuantitySamples).not.toHaveBeenCalled();
  });
  it('uses the merged daily aggregate for mirrored same-interval samples', async () => {
    mockHealthKit.queryQuantitySamples.mockResolvedValueOnce([
      sample(300, appleWatch),
      sample(300, fitnessApp),
    ]);
    mockHealthKit.queryStatisticsCollectionForQuantity.mockResolvedValueOnce(statistics(300));

    const readings = await service().getCaloriesBurned('2026-04-14');
    expect(readings[0]).toMatchObject({ type: 'active_calories', value: -300 });
    expect(readings[0].syncDetails).toEqual([
      expect.objectContaining({
        calories: 300,
        usedInImport: true,
        recordType: 'ActiveEnergyBurned (HealthKit daily aggregate)',
      }),
      expect.objectContaining({ calories: 300, source: appleWatch.name, usedInImport: false }),
      expect.objectContaining({ calories: 300, source: fitnessApp.name, usedInImport: false }),
    ]);
    expect(mockHealthKit.queryStatisticsCollectionForQuantity).toHaveBeenCalledWith(
      'HKQuantityTypeIdentifierActiveEnergyBurned',
      ['cumulativeSum'],
      new Date('2026-04-14T00:00:00'),
      { day: 1 },
      {
        filter: {
          date: {
            startDate: new Date('2026-04-14T00:00:00'),
            endDate: new Date('2026-04-14T12:00:00.000Z'),
            strictStartDate: false,
            strictEndDate: false,
          },
        },
        unit: 'kcal',
      }
    );
  });

  it('uses only the requested daily bucket for overlapping cross-midnight samples', async () => {
    jest.setSystemTime(new Date('2026-04-16T12:00:00.000Z'));
    const crossingSamples = [
      sample(600, appleWatch, '2026-04-13T23:00:00.000Z', '2026-04-14T01:00:00.000Z'),
      sample(600, fitnessApp, '2026-04-13T23:00:00.000Z', '2026-04-14T01:00:00.000Z'),
      sample(400, fitnessApp, '2026-04-14T23:00:00.000Z', '2026-04-15T01:00:00.000Z'),
    ];
    mockHealthKit.queryQuantitySamples.mockResolvedValue(crossingSamples);
    mockHealthKit.queryStatisticsCollectionForQuantity
      .mockResolvedValueOnce([
        ...statistics(300, '2026-04-13'),
        ...statistics(500),
        ...statistics(200, '2026-04-15'),
      ])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([...statistics(300, '2026-04-13'), ...statistics(500)])
      .mockResolvedValueOnce([]);

    await expect(service().getCaloriesBurned('2026-04-14')).resolves.toEqual([
      expect.objectContaining({
        value: -500,
        endAt: new Date('2026-04-15T00:00:00').toISOString(),
        sourceSyncedAt: new Date('2026-04-15T00:00:00').toISOString(),
      }),
    ]);
    await expect(service().getCaloriesBurned('2026-04-13')).resolves.toEqual([
      expect.objectContaining({ value: -300 }),
    ]);
    expect(mockHealthKit.queryQuantitySamples).toHaveBeenCalledWith(
      'HKQuantityTypeIdentifierActiveEnergyBurned',
      expect.objectContaining({
        filter: {
          date: {
            startDate: new Date('2026-04-14T00:00:00'),
            endDate: new Date('2026-04-15T00:00:00'),
            strictStartDate: false,
            strictEndDate: false,
          },
        },
      })
    );
  });

  it.each([
    [[], [], []],
    [statistics(200), [], [expect.objectContaining({ type: 'active_calories', value: -200 })]],
    [[], statistics(900), [expect.objectContaining({ type: 'total_calories', value: -900 })]],
    [[{ startDate: new Date('2026-04-14T00:00:00') }], [], []],
    [statistics(NaN), [], []],
  ])(
    'handles empty or partially permitted statistics without summing raw samples (%#)',
    async (active, basal, expected) => {
      mockHealthKit.queryQuantitySamples.mockResolvedValue([sample(300)]);
      mockHealthKit.queryStatisticsCollectionForQuantity
        .mockResolvedValueOnce(active)
        .mockResolvedValueOnce(basal);
      await expect(service().getCaloriesBurned('2026-04-14')).resolves.toEqual(expected);
    }
  );

  it('merges basal energy independently from active energy', async () => {
    mockHealthKit.queryQuantitySamples
      .mockResolvedValueOnce([sample(300), sample(300, fitnessApp)])
      .mockResolvedValueOnce([sample(900), sample(900, fitnessApp)]);
    mockHealthKit.queryStatisticsCollectionForQuantity
      .mockResolvedValueOnce(statistics(300))
      .mockResolvedValueOnce(statistics(900));
    await expect(service().getCaloriesBurned('2026-04-14')).resolves.toEqual([
      expect.objectContaining({ type: 'total_calories', value: -1200 }),
    ]);
  });

  it('propagates statistics failures instead of falling back to inflated raw totals', async () => {
    mockHealthKit.queryQuantitySamples.mockResolvedValue([sample(300), sample(300, fitnessApp)]);
    mockHealthKit.queryStatisticsCollectionForQuantity.mockRejectedValue(new Error('locked'));
    await expect(service().getCaloriesBurned('2026-04-14')).rejects.toThrow('locked');
  });

  it('does not query a future day or an empty current-day window', async () => {
    jest.setSystemTime(new Date('2026-04-14T00:00:00'));
    await expect(service().getCaloriesBurned('2026-04-14')).resolves.toEqual([]);
    await expect(service().getCaloriesBurned('2026-04-15')).resolves.toEqual([]);
    expect(mockHealthKit.queryStatisticsCollectionForQuantity).not.toHaveBeenCalled();
  });
});
