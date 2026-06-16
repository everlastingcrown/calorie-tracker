import type { Food } from '@/types';

export function brandedFoodDisplayBrand(food: Food): string | null {
  if (food.source !== 'branded_database') return null;
  const brandName = food.brandName?.trim();
  return brandName || null;
}
