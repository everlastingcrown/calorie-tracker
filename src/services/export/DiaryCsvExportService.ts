import type { DiaryEntry, Food } from '@/types';

const CSV_HEADERS = [
  'Date',
  'Meal Name',
  'Food',
  'Quantity',
  'Calories',
  'Protein',
  'Carbs',
  'Fat',
] as const;

const MEAL_NAMES: Record<DiaryEntry['mealType'], string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snacks',
};

function roundMacro(value: number): number {
  return Math.round(value * 10) / 10;
}

function csvCell(value: string | number): string {
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@]/.test(text)) {
    text = `'${text}`;
  }
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function buildDiaryCsv(entries: DiaryEntry[], foods: Food[]): string {
  const foodsById = new Map(foods.map((food) => [food.id, food]));
  const rows = [...entries]
    .sort(
      (left, right) =>
        left.date.localeCompare(right.date) || left.createdAt.localeCompare(right.createdAt)
    )
    .map((entry) => {
      const food = foodsById.get(entry.foodId);
      const factor = entry.quantityG / 100;
      return [
        entry.date,
        MEAL_NAMES[entry.mealType],
        food?.name ?? 'Unknown food',
        entry.quantityG,
        Math.round((food?.caloriesPer100g ?? 0) * factor),
        roundMacro((food?.proteinPer100g ?? 0) * factor),
        roundMacro((food?.carbsPer100g ?? 0) * factor),
        roundMacro((food?.fatPer100g ?? 0) * factor),
      ]
        .map(csvCell)
        .join(',');
    });

  return [CSV_HEADERS.join(','), ...rows].join('\r\n');
}
