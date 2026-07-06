import type { Food } from '@/types';

export function promotedRecentAndFrequentFoods(recentFoods: Food[], frequentFoods: Food[]): Food[] {
  const promotedFoods: Food[] = [];
  const seenFoodIds = new Set<string>();

  for (const food of [...recentFoods, ...frequentFoods]) {
    if (food.source === 'quick_add') continue;
    if (seenFoodIds.has(food.id)) continue;
    seenFoodIds.add(food.id);
    promotedFoods.push(food);
  }

  return promotedFoods;
}
