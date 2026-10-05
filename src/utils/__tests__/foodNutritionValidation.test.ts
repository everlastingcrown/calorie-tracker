import type { Food } from '@/types';
import { parseMacroInput, validateFoodNutrition } from '../foodNutritionValidation';

it.each(['-1', 'NaN', 'Infinity', '-Infinity', '1e999', '12abc', 'abc', '0x10', '1,2'])(
  'rejects %s',
  (value) => {
    expect(parseMacroInput(value)).toBeUndefined();
  }
);
it.each([
  ['0', 0],
  [' 12.5 ', 12.5],
  ['.5', 0.5],
  ['1e2', 100],
  ['', 0],
  ['  ', 0],
])('parses %s', (value, expected) => {
  expect(parseMacroInput(String(value))).toBe(expected);
});
it('preserves unknown blank quick-add macros', () => {
  expect(parseMacroInput(' ', null)).toBeNull();
});

it('allows unknown quick-add macros but rejects invalid supplied nutrition', () => {
  const food = {
    source: 'quick_add',
    caloriesPer100g: 100,
    proteinPer100g: null,
    carbsPer100g: null,
    fatPer100g: null,
  } as Food;
  expect(() => validateFoodNutrition(food)).not.toThrow();
  expect(() => validateFoodNutrition({ ...food, proteinPer100g: -1 })).toThrow();
  expect(() => validateFoodNutrition({ ...food, source: 'user' })).toThrow();
});
