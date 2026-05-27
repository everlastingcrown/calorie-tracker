import type { Food } from './types';

export const DEFAULT_SERVING_SIZE_G = 100;

export function defaultServingQuantityG(food: Pick<Food, 'servingSizeG'>): number {
  return food.servingSizeG != null && food.servingSizeG > 0
    ? food.servingSizeG
    : DEFAULT_SERVING_SIZE_G;
}

export function defaultServingQuantityString(food: Pick<Food, 'servingSizeG'>): string {
  return String(defaultServingQuantityG(food));
}
