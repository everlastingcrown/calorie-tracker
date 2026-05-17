import { getCalorieTargetProgress, getWeeklyAverageCalories } from '../calorieTargets';

describe('calorie target utilities', () => {
  describe('getCalorieTargetProgress', () => {
    it('marks progress below 80% as on track', () => {
      expect(getCalorieTargetProgress(1200, 2000)).toMatchObject({
        status: 'on_track',
        remaining: 800,
        percent: 60,
      });
    });

    it('marks progress from 80% through target as approaching', () => {
      expect(getCalorieTargetProgress(1600, 2000)).toMatchObject({
        status: 'approaching',
        remaining: 400,
        percent: 80,
      });
      expect(getCalorieTargetProgress(2000, 2000)).toMatchObject({
        status: 'approaching',
        remaining: 0,
        percent: 100,
      });
    });

    it('marks progress above target as over', () => {
      expect(getCalorieTargetProgress(2100, 2000)).toMatchObject({
        status: 'over',
        remaining: -100,
        percent: 105,
      });
    });
  });

  describe('getWeeklyAverageCalories', () => {
    it('averages daily totals', () => {
      expect(getWeeklyAverageCalories([1200, 1400, 1600, 1800])).toBe(1500);
    });

    it('returns zero when there are no daily totals', () => {
      expect(getWeeklyAverageCalories([])).toBe(0);
    });
  });
});
