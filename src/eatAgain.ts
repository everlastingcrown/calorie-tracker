import type { DiaryEntry, Food, ServingUnit } from './types';
import {
  defaultServingQuantity,
  defaultServingUnit,
  formatServingQuantity,
  servingQuantityToGrams,
} from './foodServing';

export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export type EnrichedEntry = DiaryEntry & { food: Food; totalCalories: number };

export interface RecentMealGroup {
  date: string;
  mealType: MealType;
  entries: EnrichedEntry[];
  totalCalories: number;
}

export interface EatAgainItem {
  entry: EnrichedEntry;
  quantityStr: string;
  unit: ServingUnit;
}

function servingQuantityStringForEntry(entry: EnrichedEntry): string {
  if (entry.servingQuantity != null && entry.servingQuantity > 0) {
    return formatServingQuantity(entry.servingQuantity);
  }
  return formatServingQuantity(defaultServingQuantity(entry.food));
}

function servingUnitForEntry(entry: EnrichedEntry): ServingUnit {
  return entry.servingUnit ?? defaultServingUnit(entry.food);
}

export function recentMealGroups(
  weeklyEntries: DiaryEntry[],
  foodMap: Map<string, Food>,
  selectedDate: string
): RecentMealGroup[] {
  const groupMap = new Map<string, RecentMealGroup>();
  for (const entry of weeklyEntries) {
    if (entry.date === selectedDate) continue;
    const food = foodMap.get(entry.foodId);
    if (!food) continue;
    const totalCalories = Math.round((food.caloriesPer100g * entry.quantityG) / 100);
    const enriched: EnrichedEntry = { ...entry, food, totalCalories };
    const key = `${entry.date}|${entry.mealType}`;
    if (!groupMap.has(key)) {
      groupMap.set(key, {
        date: entry.date,
        mealType: entry.mealType,
        entries: [],
        totalCalories: 0,
      });
    }
    const group = groupMap.get(key)!;
    group.entries.push(enriched);
    group.totalCalories += totalCalories;
  }
  return Array.from(groupMap.values()).sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      MEAL_TYPES.indexOf(a.mealType) - MEAL_TYPES.indexOf(b.mealType)
  );
}

export function selectGroupToRepeat(group: RecentMealGroup): {
  items: EatAgainItem[];
  targetMealType: MealType;
  step: 'confirm';
} {
  return {
    items: group.entries.map((entry) => ({
      entry,
      quantityStr: servingQuantityStringForEntry(entry),
      unit: servingUnitForEntry(entry),
    })),
    targetMealType: group.mealType,
    step: 'confirm',
  };
}

export function handleConfirmEatAgain({
  items,
  selectedDate,
  targetMealType,
  now,
  generateId,
}: {
  items: EatAgainItem[];
  selectedDate: string;
  targetMealType: MealType;
  now: string;
  generateId: () => string;
}): DiaryEntry[] {
  const validItems = items.filter(({ quantityStr }) => {
    const servingQuantity = parseFloat(quantityStr);
    return !isNaN(servingQuantity) && servingQuantity > 0;
  });
  return validItems.map(({ entry, quantityStr, unit }) => {
    const servingQuantity = parseFloat(quantityStr);
    const servingUnit = unit ?? defaultServingUnit(entry.food);
    return {
      id: generateId(),
      foodId: entry.foodId,
      date: selectedDate,
      mealType: targetMealType,
      quantityG: servingQuantityToGrams({
        foodName: entry.food.name,
        quantity: servingQuantity,
        unit: servingUnit,
        servingSizeG: entry.food.servingSizeG,
        servingUnit: entry.food.servingUnit,
        servingWeightsG: entry.food.servingWeightsG,
      }),
      servingQuantity,
      servingUnit,
      createdAt: now,
    };
  });
}
