import { buildDiaryCsv } from '../DiaryCsvExportService';
import type { DiaryEntry, Food } from '@/types';

const food: Food = {
  id: 'food-1',
  name: 'Yogurt, "Greek"',
  caloriesPer100g: 123,
  proteinPer100g: 10.26,
  carbsPer100g: 4.84,
  fatPer100g: 5.05,
  servingSizeG: 100,
  barcode: null,
  source: 'user',
  createdAt: '2026-08-20T09:00:00.000Z',
};

const entry: DiaryEntry = {
  id: 'entry-1',
  foodId: food.id,
  date: '2026-08-20',
  mealType: 'breakfast',
  quantityG: 150,
  createdAt: '2026-08-20T09:30:00.000Z',
};

describe('buildDiaryCsv', () => {
  it('exports diary nutrition columns with escaped food names', () => {
    expect(buildDiaryCsv([entry], [food])).toBe(
      'Date,Meal Name,Food,Quantity,Calories,Protein,Carbs,Fat\r\n' +
        '2026-08-20,Breakfast,"Yogurt, ""Greek""",150,185,15.4,7.3,7.6'
    );
  });

  it('sorts entries and protects spreadsheet cells from formulas', () => {
    const unsafeFood = { ...food, id: 'food-2', name: '=2+2' };
    const laterEntry = {
      ...entry,
      id: 'entry-2',
      foodId: unsafeFood.id,
      date: '2026-08-21',
    };

    const csv = buildDiaryCsv([laterEntry, entry], [food, unsafeFood]);

    expect(csv.indexOf('2026-08-20')).toBeLessThan(csv.indexOf('2026-08-21'));
    expect(csv).toContain("2026-08-21,Breakfast,'=2+2,150");
  });

  it('still produces a usable header when the selected range is empty', () => {
    expect(buildDiaryCsv([], [])).toBe('Date,Meal Name,Food,Quantity,Calories,Protein,Carbs,Fat');
  });
});
