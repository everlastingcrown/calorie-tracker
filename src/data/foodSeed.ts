import type { Food } from '@/types';

import seedFoods from '../../generated/food-seed/foods.seed.json';

function countryCodeForSeedFood(food: Food): string | null {
  if (food.countryCode) return food.countryCode;
  if (food.source === 'usda') return 'US';
  if (food.source === 'afcd' || food.source === 'ausnut') return 'AU';
  return null;
}

export const bundledFoodSeed: Food[] = (seedFoods as Food[]).map((food) => ({
  ...food,
  countryCode: countryCodeForSeedFood(food),
  servingSizes: food.servingSizes?.map((serving) => ({
    ...serving,
    quality: serving.quality ?? 'high',
    confidence: serving.confidence ?? 0.95,
  })),
}));
