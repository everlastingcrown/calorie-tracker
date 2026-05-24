import { GoogleHealthService } from '../GoogleHealthService';

const mockHealthConnect = {
  getSdkStatus: jest.fn(),
  initialize: jest.fn(),
  requestPermission: jest.fn(),
  aggregateRecord: jest.fn(),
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
    jest.clearAllMocks();
    mockHealthConnect.getSdkStatus.mockResolvedValue(3);
    mockHealthConnect.initialize.mockResolvedValue(true);
  });

  it('requests Health Connect active calorie permission', async () => {
    mockHealthConnect.requestPermission.mockResolvedValue([
      { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
    ]);

    await expect(service().requestPermissions()).resolves.toBe(true);
    expect(mockHealthConnect.requestPermission).toHaveBeenCalledWith([
      { accessType: 'read', recordType: 'ActiveCaloriesBurned' },
    ]);
  });

  it('reads active calories from Health Connect aggregates', async () => {
    mockHealthConnect.aggregateRecord.mockResolvedValue({
      ACTIVE_CALORIES_TOTAL: { inKilocalories: 345.6 },
    });

    await expect(service().getCaloriesBurned('2026-04-14')).resolves.toEqual([
      { type: 'active_calories', value: 345.6, date: '2026-04-14', source: 'Google Fit' },
    ]);
    expect(mockHealthConnect.aggregateRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        recordType: 'ActiveCaloriesBurned',
        timeRangeFilter: expect.objectContaining({ operator: 'between' }),
      })
    );
  });
});
