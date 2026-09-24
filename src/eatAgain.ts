import type { DiaryEntry, Food } from './types';
import {
  adjustableMealItemFromFood,
  adjustableMealItemToGrams,
  convertAdjustableMealItemUnit,
  toggleAdjustableMealItemIncluded,
  type AdjustableMealItem,
} from './adjustableMealItems';
import type { ServingUnitOption } from './foodServing';

export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export type MealType = (typeof MEAL_TYPES)[number];
export const EAT_AGAIN_GROUP_LIMIT = 3;
export const EAT_AGAIN_ITEM_LIMIT = 5;

export type EnrichedEntry = DiaryEntry & { food: Food; totalCalories: number };

export interface RecentMealGroup {
  date: string;
  mealType: MealType;
  entries: EnrichedEntry[];
  totalCalories: number;
}

export interface EatAgainItem extends AdjustableMealItem {
  entry: EnrichedEntry;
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
    const existing = group.entries.find((item) => item.foodId === entry.foodId);
    if (existing) {
      existing.quantityG += entry.quantityG;
      existing.totalCalories += totalCalories;
      if (
        existing.servingQuantity != null &&
        entry.servingQuantity != null &&
        existing.servingUnit === entry.servingUnit
      ) {
        existing.servingQuantity += entry.servingQuantity;
      } else {
        existing.servingQuantity = existing.quantityG;
        existing.servingUnit = 'g';
      }
    } else {
      group.entries.push(enriched);
    }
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
      ...adjustableMealItemFromFood(
        entry.food,
        entry.servingQuantity != null ? entry.quantityG : undefined,
        entry.servingUnit,
        entry.servingQuantity
      ),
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
  return validItems.map((item) => {
    const { entry, quantityStr, unit } = item;
    const servingQuantity = parseFloat(quantityStr);
    const quantityG = adjustableMealItemToGrams(item);
    return {
      id: generateId(),
      foodId: entry.foodId,
      date: selectedDate,
      mealType: targetMealType,
      quantityG: quantityG!,
      servingQuantity,
      servingUnit: unit,
      createdAt: now,
    };
  });
}

export function selectEatAgainServingOption(
  item: EatAgainItem,
  option: ServingUnitOption
): EatAgainItem {
  return convertAdjustableMealItemUnit(item, option);
}

export function toggleEatAgainItemIncluded(item: EatAgainItem): EatAgainItem {
  return toggleAdjustableMealItemIncluded(item);
}
