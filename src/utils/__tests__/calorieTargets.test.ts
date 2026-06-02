import {
  calculateBmr,
  calculateTargetCalories,
  getCalorieTargetProgress,
  getWeeklyAverageCalories,
  inchesToCm,
  poundsToKg,
} from '../calorieTargets';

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

  describe('target calorie calculator', () => {
    it('calculates BMR with the Mifflin-St Jeor formula', () => {
      expect(Math.round(calculateBmr({ weightKg: 80, heightCm: 180, age: 35, sex: 'male' }))).toBe(
        1755
      );
      expect(
        Math.round(calculateBmr({ weightKg: 65, heightCm: 165, age: 35, sex: 'female' }))
      ).toBe(1345);
    });

    it('subtracts a daily deficit when the target weight is lower', () => {
      expect(
        calculateTargetCalories({
          weightKg: 80,
          heightCm: 180,
          age: 35,
          sex: 'male',
          activity: 'moderate',
          targetWeightKg: 75,
          rateKgPerWeek: 0.5,
        })
      ).toEqual({
        bmr: 1755,
        tdee: 2720,
        dailyAdjustment: -550,
        targetCalories: 2170,
        direction: 'lose',
      });
    });

    it('adds a daily surplus when the target weight is higher', () => {
      expect(
        calculateTargetCalories({
          weightKg: 60,
          heightCm: 170,
          age: 28,
          sex: 'female',
          activity: 'light',
          targetWeightKg: 65,
          rateKgPerWeek: 0.25,
        }).dailyAdjustment
      ).toBe(275);
    });

    it('supports imperial input conversions', () => {
      expect(Math.round(poundsToKg(180))).toBe(82);
      expect(inchesToCm(70)).toBe(177.8);
    });
  });
});
