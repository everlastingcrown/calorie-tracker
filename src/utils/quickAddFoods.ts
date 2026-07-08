import type { Food } from '@/types';
import type { FoodUsageStat } from '@/utils/searchRanking';

const QUICK_ADD_RECENT_DAYS = 7;
const QUICK_ADD_MAX_ITEMS = 10;

function lastUsedTime(stat: FoodUsageStat | undefined): number {
  const value = stat?.lastUsed ? Date.parse(stat.lastUsed) : NaN;
  return Number.isFinite(value) ? value : 0;
}

export function buildQuickAddFoods({
  foods,
  usageStats,
  favoriteFoodIds,
  now = new Date(),
  maxItems = QUICK_ADD_MAX_ITEMS,
}: {
  foods: Food[];
  usageStats: Map<string, FoodUsageStat>;
  favoriteFoodIds: string[];
  now?: Date;
  maxItems?: number;
}): Food[] {
  const foodsById = new Map(
    foods.filter((food) => food.source !== 'quick_add').map((food) => [food.id, food])
  );
  const selected = new Set<string>();
  const result: Food[] = [];

  for (const foodId of favoriteFoodIds) {
    const food = foodsById.get(foodId);
    if (!food || selected.has(food.id)) continue;
    selected.add(food.id);
    result.push(food);
    if (result.length >= maxItems) return result;
  }

  const cutoff = now.getTime() - QUICK_ADD_RECENT_DAYS * 24 * 60 * 60 * 1000;
  const recentFoods = [...usageStats.entries()]
    .flatMap(([foodId, stat]) => {
      const food = foodsById.get(foodId);
      const usedAt = lastUsedTime(stat);
      return food && usedAt >= cutoff ? [{ food, usedAt }] : [];
    })
    .sort((a, b) => b.usedAt - a.usedAt || a.food.name.localeCompare(b.food.name));

  for (const { food } of recentFoods) {
    if (selected.has(food.id)) continue;
    selected.add(food.id);
    result.push(food);
    if (result.length >= maxItems) return result;
  }

  return result;
}
