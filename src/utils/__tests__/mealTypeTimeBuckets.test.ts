import {
  DEFAULT_MEAL_TYPE_TIME_BUCKETS,
  mealTypeForTime,
  normalizeMealTypeTimeBuckets,
} from '../mealTypeTimeBuckets';

describe('mealTypeForTime', () => {
  it.each([
    ['2026-08-19T09:59:00', 'breakfast'],
    ['2026-08-19T10:00:00', 'lunch'],
    ['2026-08-19T13:59:00', 'lunch'],
    ['2026-08-19T14:00:00', 'snack'],
    ['2026-08-19T17:00:00', 'dinner'],
    ['2026-08-19T21:00:00', 'snack'],
  ] as const)('maps local time %s to %s', (timestamp, expected) => {
    expect(mealTypeForTime(new Date(timestamp), DEFAULT_MEAL_TYPE_TIME_BUCKETS)).toBe(expected);
  });

  it('uses user-defined bucket mappings', () => {
    expect(
      mealTypeForTime(new Date('2026-08-19T12:30:00'), [
        { startTime: '12:00', endTime: '13:00', mealType: 'dinner' },
      ])
    ).toBe('dinner');
  });
});

describe('normalizeMealTypeTimeBuckets', () => {
  it('falls back to defaults for malformed or empty bucket lists', () => {
    expect(normalizeMealTypeTimeBuckets([])).toEqual(DEFAULT_MEAL_TYPE_TIME_BUCKETS);
    expect(
      normalizeMealTypeTimeBuckets([{ startTime: '18:00', endTime: '17:00', mealType: 'dinner' }])
    ).toEqual(DEFAULT_MEAL_TYPE_TIME_BUCKETS);
  });
});
