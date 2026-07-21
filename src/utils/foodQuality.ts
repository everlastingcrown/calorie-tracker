import type { FoodQuality } from '@/types';

const FOOD_QUALITIES = new Set<FoodQuality>(['high', 'medium', 'low']);

export function normalizeFoodQuality(value: unknown): FoodQuality | null {
  return typeof value === 'string' && FOOD_QUALITIES.has(value as FoodQuality)
    ? (value as FoodQuality)
    : null;
}

export function foodQualityLabel(quality: FoodQuality | null | undefined): string {
  if (!quality) return 'Not available';
  return quality[0].toUpperCase() + quality.slice(1);
}
