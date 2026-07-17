import * as SecureStore from 'expo-secure-store';
import { GarminHealthService } from '../GarminHealthService';

jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

describe('GarminHealthService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.restoreAllMocks();
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(null);
  });

  it('stores Garmin tokens in secure storage', async () => {
    const service = new GarminHealthService({ clientId: 'garmin-client' });
    await service.saveToken({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      expiresAt: '2026-05-31T00:00:00.000Z',
    });

    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(
      'garmin-health-token',
      JSON.stringify({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
        expiresAt: '2026-05-31T00:00:00.000Z',
      })
    );
  });

  it('maps daily Garmin summaries to calorie readings', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        dailies: [
          {
            calendarDate: '2026-05-30',
            activeKilocalories: 450,
            bmrKilocalories: 1600,
          },
        ],
      }),
    } as Response);

    const readings = await new GarminHealthService().getCaloriesBurned('token', '2026-05-30');

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/wellness-api/rest/dailies?'),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer token' }),
      })
    );
    expect(readings).toEqual([
      {
        type: 'total_calories',
        value: 2050,
        date: '2026-05-30',
        source: 'Garmin',
        endAt: '2026-05-31T00:00:00.000Z',
      },
    ]);
  });

  it('falls back to active Garmin calories when total calories are unavailable', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        dailies: [{ calendarDate: '2026-05-30', activeKilocalories: 450 }],
      }),
    } as Response);

    await expect(
      new GarminHealthService().getCaloriesBurned('token', '2026-05-30')
    ).resolves.toEqual([
      {
        type: 'active_calories',
        value: 450,
        date: '2026-05-30',
        source: 'Garmin',
        endAt: '2026-05-31T00:00:00.000Z',
      },
    ]);
  });

  it('maps Garmin activities to burn entries', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        activities: [
          {
            summaryId: 'run-1',
            activityName: 'Morning run',
            activityStartTimeInSeconds: Date.parse('2026-05-30T07:00:00.000Z') / 1000,
            durationInSeconds: 1800,
            activeKilocalories: 320.4,
          },
        ],
      }),
    } as Response);

    await expect(
      new GarminHealthService().getActivityBurnEntries('token', '2026-05-30')
    ).resolves.toEqual([
      {
        id: 'garmin-activity-run-1',
        name: 'Morning run',
        date: '2026-05-30',
        durationMinutes: 30,
        caloriesBurned: 320,
        createdAt: '2026-05-30T07:00:00.000Z',
        sourceType: 'synced_active_calories',
        sourceName: 'Garmin',
        syncedAt: expect.any(String),
      },
    ]);
  });

  it('throws when Garmin rejects a sync request', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 401 } as Response);

    await expect(
      new GarminHealthService().getCaloriesBurned('bad-token', '2026-05-30')
    ).rejects.toThrow('Garmin daily calorie sync failed (401)');
  });
});
