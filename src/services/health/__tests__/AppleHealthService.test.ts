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
};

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
});
