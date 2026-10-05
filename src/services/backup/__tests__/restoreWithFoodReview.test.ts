import { restoreWithFoodReview } from '../restoreWithFoodReview';
import { MissingFoodSourcesError } from '@/services/import/ImportService';
const error = new MissingFoodSourcesError([
  {
    databaseId: 'seed',
    databaseName: 'Offline foods',
    sourceType: 'bundled_seed',
    countryCode: null,
    missingFoodIds: ['food'],
  },
]);

it('fails closed without a reviewer', async () => {
  const restore = jest.fn(() => {
    throw error;
  });
  await expect(restoreWithFoodReview(restore)).rejects.toBe(error);
  expect(restore).toHaveBeenCalledTimes(1);
});
it('aborting does not retry the restore', async () => {
  const restore = jest.fn(() => {
    throw error;
  });
  await expect(restoreWithFoodReview(restore, async () => 'abort')).rejects.toBe(error);
  expect(restore).toHaveBeenCalledTimes(1);
});
it.each(['skip', 'use_installed'] as const)(
  'waits for explicit %s acknowledgement before retrying',
  async (policy) => {
    const restore = jest
      .fn()
      .mockImplementationOnce(() => {
        throw error;
      })
      .mockReturnValue({ diaryEntriesImported: 1 });
    let acknowledge!: (value: typeof policy) => void;
    const review = jest.fn(
      () =>
        new Promise<typeof policy>((resolve) => {
          acknowledge = resolve;
        })
    );
    const pending = restoreWithFoodReview(restore, review);
    expect(restore).toHaveBeenCalledTimes(1);
    expect(review).toHaveBeenCalledWith(error.missingSources);
    acknowledge(policy);
    await expect(pending).resolves.toEqual({ diaryEntriesImported: 1 });
    expect(restore).toHaveBeenLastCalledWith(policy);
  }
);
it('does not bypass other validation errors', async () => {
  const restore = jest.fn(() => {
    throw new Error('Invalid macro');
  });
  const review = jest.fn();
  await expect(restoreWithFoodReview(restore, review)).rejects.toThrow('Invalid macro');
  expect(review).not.toHaveBeenCalled();
});
