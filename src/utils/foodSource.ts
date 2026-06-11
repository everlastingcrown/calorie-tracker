import type { Food } from '@/types';
import { foodSourceAttributions } from '@/data/foodAttribution';

const FOOD_SOURCE_LABELS: Record<Food['source'], string> = {
  user: 'My Foods',
  ausnut: 'Australian Food Composition Database',
  afcd: 'Australian Food Composition Database',
  usda: 'USDA FoodData Central',
  openfoodfacts: 'Open Food Facts',
  branded_database: 'Branded Foods',
  quick_add: 'Quick Add',
};

const ATTRIBUTION_SOURCE_ID_BY_FOOD_SOURCE: Partial<Record<Food['source'], string>> = {
  ausnut: 'ausnut',
  afcd: 'ausnut',
  usda: 'usda',
  openfoodfacts: 'openfoodfacts',
};

export function getFoodSourceLabel(food: Pick<Food, 'source'>): string {
  return FOOD_SOURCE_LABELS[food.source];
}

export function getFoodSourceDetailLabel(food: Pick<Food, 'source' | 'license'>): string {
  const sourceLabel = getFoodSourceLabel(food);
  const sourceAttributionId = ATTRIBUTION_SOURCE_ID_BY_FOOD_SOURCE[food.source];
  const sourceLicense = sourceAttributionId
    ? foodSourceAttributions.find((source) => source.id === sourceAttributionId)?.licenseType
    : null;
  const license = food.license || sourceLicense;

  return license ? `${sourceLabel} (${license})` : sourceLabel;
}
