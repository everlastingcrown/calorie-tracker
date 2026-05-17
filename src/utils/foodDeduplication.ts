import type { Food } from '@/types';

export function findSavedFoodMatch(food: Food, savedFoods: Food[]): Food | null {
  const barcode = food.barcode?.trim();

  return (
    savedFoods.find((savedFood) => {
      if (savedFood.id === food.id) return true;
      return !!barcode && savedFood.barcode?.trim() === barcode;
    }) ?? null
  );
}
