import { calorieOffset } from '../calorieOffset';

describe('calorieOffset', () => {
  it.each([
    [250, -250],
    [-250, -250],
  ])('converts %s calories burned to a %s calorie offset', (caloriesBurned, expected) => {
    expect(calorieOffset(caloriesBurned)).toBe(expected);
  });
});
