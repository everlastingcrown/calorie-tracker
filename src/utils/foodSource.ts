import type { Food } from '@/types';

const FOOD_SOURCE_LABELS: Record<Food['source'], string> = {
  user: 'My Foods',
  ausnut: 'Bundled Foods',
  afcd: 'Bundled Foods',
  usda: 'USDA',
  openfoodfacts: 'Open Food Facts',
  branded_database: 'Branded Foods',
  quick_add: 'Quick Add',
};

export function getFoodSourceLabel(food: Pick<Food, 'source'>): string {
  return FOOD_SOURCE_LABELS[food.source];
}
