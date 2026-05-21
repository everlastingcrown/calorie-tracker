import { estimateExerciseCalories } from '../exerciseBurn';

describe('estimateExerciseCalories', () => {
  it('calculates duration-based burn from an hourly rate', () => {
    expect(estimateExerciseCalories(480, 30)).toBe(240);
    expect(estimateExerciseCalories(590, 45)).toBe(443);
  });

  it('returns zero for invalid inputs', () => {
    expect(estimateExerciseCalories(0, 30)).toBe(0);
    expect(estimateExerciseCalories(480, 0)).toBe(0);
    expect(estimateExerciseCalories(Number.NaN, 30)).toBe(0);
  });
});
