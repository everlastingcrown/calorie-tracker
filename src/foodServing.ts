import type { Food, ServingUnit } from './types';

export const DEFAULT_SERVING_SIZE_G = 100;
export const DEFAULT_SERVING_UNIT: ServingUnit = 'g';

export const SERVING_UNIT_OPTIONS: Array<{ unit: ServingUnit; label: string }> = [
  { unit: 'g', label: 'g' },
  { unit: 'serving', label: 'serving' },
  { unit: 'cup', label: 'cup' },
  { unit: 'tbsp', label: 'tbsp' },
  { unit: 'tsp', label: 'tsp' },
  { unit: 'fl_oz', label: 'fl oz' },
  { unit: 'small', label: 'small' },
  { unit: 'medium', label: 'medium' },
  { unit: 'large', label: 'large' },
];

interface ServingReference {
  patterns: RegExp[];
  grams: Partial<Record<ServingUnit, number>>;
}

export const SERVING_CONVERSION_REFERENCES: ServingReference[] = [
  { patterns: [/flour/], grams: { cup: 120, tbsp: 7.5, tsp: 2.5 } },
  { patterns: [/sugar/], grams: { cup: 200, tbsp: 12.5, tsp: 4.2 } },
  { patterns: [/rice|oat|pasta|cereal/], grams: { cup: 180, tbsp: 11, tsp: 3.7 } },
  {
    patterns: [/milk|yogurt|water|juice|oil|soup|broth/],
    grams: { cup: 240, tbsp: 15, tsp: 5, fl_oz: 30 },
  },
  { patterns: [/butter/], grams: { cup: 227, tbsp: 14, tsp: 4.7 } },
  { patterns: [/cheese/], grams: { cup: 113, tbsp: 7, tsp: 2.3 } },
  {
    patterns: [/chicken|beef|pork|salmon|fish|steak|turkey|meat/],
    grams: { small: 85, medium: 140, large: 225 },
  },
  {
    patterns: [/apple|orange|pear|banana|potato|tomato|onion|egg/],
    grams: { small: 100, medium: 150, large: 200 },
  },
];

export function defaultServingQuantityG(food: Pick<Food, 'servingSizeG'>): number {
  return food.servingSizeG != null && food.servingSizeG > 0
    ? food.servingSizeG
    : DEFAULT_SERVING_SIZE_G;
}

export function defaultServingQuantityString(food: Pick<Food, 'servingSizeG'>): string {
  return String(defaultServingQuantityG(food));
}

export function servingUnitLabel(unit: ServingUnit | null | undefined): string {
  return SERVING_UNIT_OPTIONS.find((option) => option.unit === unit)?.label ?? 'g';
}

export function servingUnitDisplayLabel(
  food: Pick<Food, 'servingDescription'> | null | undefined,
  unit: ServingUnit | null | undefined
): string {
  if (unit === 'serving') return food?.servingDescription?.trim() || 'serving';
  return servingUnitLabel(unit);
}

export function defaultServingUnit(
  food: Pick<Food, 'servingUnit'> | null | undefined
): ServingUnit {
  return food?.servingUnit ?? DEFAULT_SERVING_UNIT;
}

export function defaultServingQuantity(
  food: Pick<Food, 'servingQuantity' | 'servingSizeG'> | null | undefined
): number {
  return food?.servingQuantity != null && food.servingQuantity > 0
    ? food.servingQuantity
    : defaultServingQuantityG({ servingSizeG: food?.servingSizeG ?? null });
}

export function defaultServingQuantityForUnit(
  food: Pick<Food, 'servingQuantity' | 'servingSizeG' | 'servingUnit'> | null | undefined,
  unit: ServingUnit
): number {
  if (unit === (food?.servingUnit ?? DEFAULT_SERVING_UNIT)) return defaultServingQuantity(food);
  return unit === 'g' ? defaultServingQuantityG({ servingSizeG: food?.servingSizeG ?? null }) : 1;
}

export function defaultServingInputString(
  food: Pick<Food, 'servingQuantity' | 'servingSizeG' | 'servingUnit'> | null | undefined
): string {
  return String(defaultServingQuantity(food));
}

export function servingGramsForUnit(foodName: string, unit: ServingUnit): number {
  if (unit === 'g') return 1;
  const normalizedName = foodName.toLowerCase();
  for (const reference of SERVING_CONVERSION_REFERENCES) {
    if (reference.patterns.some((pattern) => pattern.test(normalizedName))) {
      const grams = reference.grams[unit];
      if (grams != null && grams > 0) return grams;
    }
  }
  return DEFAULT_SERVING_SIZE_G;
}

export function servingQuantityToGrams({
  foodName,
  quantity,
  unit,
  servingSizeG,
  servingUnit,
  servingWeightsG,
}: {
  foodName: string;
  quantity: number;
  unit: ServingUnit;
  servingSizeG?: number | null;
  servingUnit?: ServingUnit | null;
  servingWeightsG?: Partial<Record<ServingUnit, number>> | null;
}): number {
  if (unit === 'g') return quantity;
  const sourceUnitGrams = servingWeightsG?.[unit];
  if (sourceUnitGrams != null && sourceUnitGrams > 0) return quantity * sourceUnitGrams;
  const gramsPerUnit =
    servingUnit === unit && servingSizeG != null && servingSizeG > 0
      ? servingSizeG
      : servingGramsForUnit(foodName, unit);
  return quantity * gramsPerUnit;
}

export function servingCalories(
  food: Pick<Food, 'name' | 'caloriesPer100g' | 'servingSizeG' | 'servingUnit' | 'servingWeightsG'>,
  quantity: number,
  unit: ServingUnit
): number {
  const quantityG = servingQuantityToGrams({
    foodName: food.name,
    quantity,
    unit,
    servingSizeG: food.servingSizeG,
    servingUnit: food.servingUnit,
    servingWeightsG: food.servingWeightsG,
  });
  return Math.round((food.caloriesPer100g * quantityG) / 100);
}

export function availableServingUnitOptions(
  food:
    | Pick<Food, 'source' | 'servingUnit' | 'servingDescription' | 'servingWeightsG'>
    | null
    | undefined
): Array<{ unit: ServingUnit; label: string }> {
  if (!food || food.source === 'user') return SERVING_UNIT_OPTIONS;

  const availableUnits = new Set<ServingUnit>(['g']);
  for (const option of SERVING_UNIT_OPTIONS) {
    const grams = food.servingWeightsG?.[option.unit];
    if (grams != null && grams > 0) availableUnits.add(option.unit);
  }

  if (food.servingUnit && food.servingUnit !== 'g') availableUnits.add(food.servingUnit);

  const options = SERVING_UNIT_OPTIONS.filter((option) => availableUnits.has(option.unit)).map(
    (option) => ({
      ...option,
      label: servingUnitDisplayLabel(food, option.unit),
    })
  );
  if (!food.servingUnit || food.servingUnit === 'g') return options;

  return options.sort((a, b) => {
    if (a.unit === food.servingUnit) return -1;
    if (b.unit === food.servingUnit) return 1;
    if (a.unit === 'g') return -1;
    if (b.unit === 'g') return 1;
    return 0;
  });
}

export function formatServingQuantity(quantity: number): string {
  return Number.isInteger(quantity) ? String(quantity) : Number(quantity.toFixed(2)).toString();
}

export function formatServingAmount({
  servingQuantity,
  servingUnit,
  quantityG,
}: {
  servingQuantity?: number | null;
  servingUnit?: ServingUnit | null;
  quantityG: number;
}): string {
  if (servingQuantity != null && servingQuantity > 0 && servingUnit != null) {
    return `${formatServingQuantity(servingQuantity)} ${servingUnitLabel(servingUnit)}`;
  }
  return `${formatServingQuantity(quantityG)}g`;
}

export function servingDescription(
  food: Pick<Food, 'servingDescription' | 'servingQuantity' | 'servingUnit' | 'servingSizeG'>
): string {
  if (food.servingDescription) return food.servingDescription;
  const quantity = defaultServingQuantity(food);
  const unit = defaultServingUnit(food);
  return `${formatServingQuantity(quantity)} ${servingUnitLabel(unit)}`;
}
