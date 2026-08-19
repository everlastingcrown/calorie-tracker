import type { MealType } from '@/eatAgain';

export interface MealTypeTimeBucket {
  startTime: string;
  endTime: string;
  mealType: MealType;
}

export const DEFAULT_MEAL_TYPE_TIME_BUCKETS: MealTypeTimeBucket[] = [
  { startTime: '00:00', endTime: '10:00', mealType: 'breakfast' },
  { startTime: '10:00', endTime: '14:00', mealType: 'lunch' },
  { startTime: '17:00', endTime: '21:00', mealType: 'dinner' },
];

const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const MEAL_TYPES = new Set<MealType>(['breakfast', 'lunch', 'dinner', 'snack']);

export function isValidMealTypeTimeBucket(value: unknown): value is MealTypeTimeBucket {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const bucket = value as Partial<MealTypeTimeBucket>;
  return (
    typeof bucket.startTime === 'string' &&
    TIME_PATTERN.test(bucket.startTime) &&
    typeof bucket.endTime === 'string' &&
    TIME_PATTERN.test(bucket.endTime) &&
    bucket.startTime < bucket.endTime &&
    typeof bucket.mealType === 'string' &&
    MEAL_TYPES.has(bucket.mealType as MealType)
  );
}

export function normalizeMealTypeTimeBuckets(value: unknown): MealTypeTimeBucket[] {
  if (!Array.isArray(value) || value.length === 0 || !value.every(isValidMealTypeTimeBucket)) {
    return DEFAULT_MEAL_TYPE_TIME_BUCKETS.map((bucket) => ({ ...bucket }));
  }
  return value.map((bucket) => ({ ...bucket }));
}

export function mealTypeForTime(
  date: Date,
  buckets: readonly MealTypeTimeBucket[],
  fallback: MealType = 'snack'
): MealType {
  const localTime = `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  return (
    buckets.find((bucket) => localTime >= bucket.startTime && localTime < bucket.endTime)
      ?.mealType ?? fallback
  );
}
