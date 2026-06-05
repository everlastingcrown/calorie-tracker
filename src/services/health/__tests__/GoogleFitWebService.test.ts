import { GoogleFitWebService } from '../GoogleFitWebService';

describe('GoogleFitWebService', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it('aggregates Google Fit calorie buckets into a health reading', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        bucket: [
          {
            dataset: [
              {
                point: [{ value: [{ fpVal: 83.5 }] }, { value: [{ fpVal: 16.5 }] }],
              },
            ],
          },
        ],
      }),
    } as Response);

    const readings = await new GoogleFitWebService().getCaloriesBurned('token', '2026-04-14');

    expect(fetchMock).toHaveBeenCalledWith(
      'https://www.googleapis.com/fitness/v1/users/me/dataset:aggregate',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer token' }),
      })
    );
    expect(readings).toEqual([
      {
        type: 'total_calories',
        value: 100,
        date: '2026-04-14',
        source: 'Google Fit',
        endAt: '2026-04-15T00:00:00.000Z',
      },
    ]);
  });

  it('throws when Google Fit rejects the request', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 401 } as Response);

    await expect(
      new GoogleFitWebService().getCaloriesBurned('bad-token', '2026-04-14')
    ).rejects.toThrow('Google Fit calorie sync failed (401)');
  });
});
