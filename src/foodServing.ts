import type { Food, FoodServingSize, ServingUnit } from './types';
import { foodQualityLabel } from './utils/foodQuality';
import { getLocales } from 'expo-localization';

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

export type ServingQuality = 'weighed' | 'source' | 'estimated' | 'fallback';

export interface ServingUnitOption {
  key: string;
  unit: ServingUnit;
  label: string;
  quality: ServingQuality;
  qualityLabel: string;
  gramsPerUnit?: number;
}

export interface FoodSearchServing {
  description: string;
  servingQuantity: number;
  servingUnit: ServingUnit;
  quantityG: number;
  qualityLabel: string;
  isListed: boolean;
}

function sourceServingQuality(serving: FoodServingSize): ServingQuality {
  return serving.quality === 'low' ? 'estimated' : 'source';
}

function sourceServingQualityLabel(serving: FoodServingSize): string {
  return foodQualityLabel(serving.quality);
}

export function foodDataQualityLabel(food: Pick<Food, 'quality'>): string {
  return foodQualityLabel(food.quality);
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

export function servingReferenceGramsForUnit(foodName: string, unit: ServingUnit): number | null {
  if (unit === 'g') return 1;
  const normalizedName = foodName.toLowerCase();
  for (const reference of SERVING_CONVERSION_REFERENCES) {
    if (reference.patterns.some((pattern) => pattern.test(normalizedName))) {
      const grams = reference.grams[unit];
      if (grams != null && grams > 0) return grams;
    }
  }
  return null;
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
  return servingReferenceGramsForUnit(foodName, unit) ?? DEFAULT_SERVING_SIZE_G;
}

export function servingGramsPerUnit({
  foodName,
  unit,
  servingSizeG,
  servingUnit,
  servingWeightsG,
}: {
  foodName: string;
  unit: ServingUnit;
  servingSizeG?: number | null;
  servingUnit?: ServingUnit | null;
  servingWeightsG?: Partial<Record<ServingUnit, number>> | null;
}): number {
  if (unit === 'g') return 1;
  const sourceUnitGrams = servingWeightsG?.[unit];
  if (sourceUnitGrams != null && sourceUnitGrams > 0) return sourceUnitGrams;
  if (servingUnit === unit && servingSizeG != null && servingSizeG > 0) return servingSizeG;
  return servingGramsForUnit(foodName, unit);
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
  return (
    quantity *
    servingGramsPerUnit({
      foodName,
      unit,
      servingSizeG,
      servingUnit,
      servingWeightsG,
    })
  );
}

export function servingQuantityFromGrams({
  foodName,
  quantityG,
  unit,
  servingSizeG,
  servingUnit,
  servingWeightsG,
}: {
  foodName: string;
  quantityG: number;
  unit: ServingUnit;
  servingSizeG?: number | null;
  servingUnit?: ServingUnit | null;
  servingWeightsG?: Partial<Record<ServingUnit, number>> | null;
}): number {
  if (unit === 'g') return quantityG;
  return (
    quantityG /
    servingGramsPerUnit({
      foodName,
      unit,
      servingSizeG,
      servingUnit,
      servingWeightsG,
    })
  );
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

export function convertServingQuantityInputForUnit({
  food,
  quantity,
  unit,
  nextUnit,
}: {
  food:
    | Pick<Food, 'name' | 'servingQuantity' | 'servingSizeG' | 'servingUnit' | 'servingWeightsG'>
    | null
    | undefined;
  quantity: string;
  unit: ServingUnit;
  nextUnit: ServingUnit;
}): string {
  if (unit === nextUnit) return quantity;
  const servingQuantity = parseFloat(quantity);
  if (isNaN(servingQuantity) || servingQuantity <= 0) {
    return formatServingQuantity(defaultServingQuantityForUnit(food, nextUnit));
  }

  const quantityG = servingQuantityToGrams({
    foodName: food?.name ?? '',
    quantity: servingQuantity,
    unit,
    servingSizeG: food?.servingSizeG,
    servingUnit: food?.servingUnit,
    servingWeightsG: food?.servingWeightsG,
  });

  return formatServingQuantity(
    servingQuantityFromGrams({
      foodName: food?.name ?? '',
      quantityG,
      unit: nextUnit,
      servingSizeG: food?.servingSizeG,
      servingUnit: food?.servingUnit,
      servingWeightsG: food?.servingWeightsG,
    })
  );
}

export function availableServingUnitOptions(
  food:
    | (Pick<Food, 'source'> &
        Partial<
          Pick<
            Food,
            | 'name'
            | 'servingUnit'
            | 'servingSizeG'
            | 'servingDescription'
            | 'servingWeightsG'
            | 'servingSizes'
          >
        >)
    | null
    | undefined
): ServingUnitOption[] {
  if (!food || food.source === 'user') {
    return SERVING_UNIT_OPTIONS.map((option) => ({
      ...option,
      key: option.unit,
      quality: servingQualityForUnit(food, option.unit),
      qualityLabel: servingQualityLabelForUnit(food, option.unit),
    }));
  }

  const sourceOptions = validSourceServings(food).map(
    (serving, index): ServingUnitOption => ({
      key: `source-${index}-${serving.description}-${serving.grams}`,
      unit: serving.unit === 'g' ? 'g' : 'serving',
      label: serving.description,
      quality: sourceServingQuality(serving),
      qualityLabel: sourceServingQualityLabel(serving),
      gramsPerUnit: serving.grams / serving.quantity,
    })
  );

  if (sourceOptions.length) {
    return [
      ...sourceOptions,
      { key: 'g', unit: 'g', label: 'g', quality: 'weighed', qualityLabel: 'By weight' },
    ];
  }

  const availableUnits = new Set<ServingUnit>(['g']);
  for (const option of SERVING_UNIT_OPTIONS) {
    const grams = food.servingWeightsG?.[option.unit];
    if (grams != null && grams > 0) availableUnits.add(option.unit);
  }

  if (food.servingUnit && food.servingUnit !== 'g') availableUnits.add(food.servingUnit);

  const options = SERVING_UNIT_OPTIONS.filter((option) => availableUnits.has(option.unit)).map(
    (option) => ({
      ...option,
      key: option.unit,
      label: servingUnitDisplayLabel(food, option.unit),
      quality: servingQualityForUnit(food, option.unit),
      qualityLabel: servingQualityLabelForUnit(food, option.unit),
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

function validSourceServings(
  food: Pick<Food, 'servingSizes'> | null | undefined
): FoodServingSize[] {
  return (food?.servingSizes ?? [])
    .filter(
      (serving) =>
        Number.isFinite(serving.grams) &&
        serving.grams > 0 &&
        Number.isFinite(serving.quantity) &&
        serving.quantity > 0 &&
        serving.description.trim().length > 0
    )
    .sort((a, b) => {
      const rank = { high: 0, medium: 1, low: 2 };
      return (rank[a.quality ?? 'low'] ?? 2) - (rank[b.quality ?? 'low'] ?? 2);
    });
}

export function foodSearchServing(food: Food): FoodSearchServing {
  const sourceServings = validSourceServings(food);
  if (sourceServings.length > 0) {
    const sourceServing = sourceServings[0];

    return {
      description: sourceServing.description,
      servingQuantity: sourceServing.quantity,
      servingUnit: sourceServing.unit === 'g' ? 'g' : 'serving',
      quantityG: sourceServing.grams,
      qualityLabel: sourceServingQualityLabel(sourceServing),
      isListed: true,
    };
  }

  const servingOptions = availableServingUnitOptions(food);
  const servingUnit = defaultServingUnit(food);
  const servingOption =
    servingOptions.find((option) => option.unit === servingUnit) ?? servingOptions[0];
  const servingQuantity = defaultServingQuantityForUnit(food, servingOption.unit);
  const quantityG =
    servingOption.gramsPerUnit != null
      ? servingQuantity * servingOption.gramsPerUnit
      : servingQuantityToGrams({
          foodName: food.name,
          quantity: servingQuantity,
          unit: servingOption.unit,
          servingSizeG: food.servingSizeG,
          servingUnit: food.servingUnit,
          servingWeightsG: food.servingWeightsG,
        });
  const description =
    servingOption.unit === servingUnit && food.servingDescription?.trim()
      ? food.servingDescription.trim()
      : `${formatServingQuantity(servingQuantity)} ${servingOption.label}`;

  return {
    description,
    servingQuantity,
    servingUnit: servingOption.unit,
    quantityG,
    qualityLabel: servingOption.qualityLabel,
    isListed:
      (food.servingSizeG != null && food.servingSizeG > 0) ||
      (food.servingQuantity != null && food.servingQuantity > 0) ||
      Boolean(food.servingDescription?.trim()),
  };
}

export function servingQualityForUnit(
  food:
    | Partial<Pick<Food, 'name' | 'servingUnit' | 'servingSizeG' | 'servingWeightsG'>>
    | null
    | undefined,
  unit: ServingUnit
): ServingQuality {
  if (unit === 'g') return 'weighed';
  const sourceUnitGrams = food?.servingWeightsG?.[unit];
  if (sourceUnitGrams != null && sourceUnitGrams > 0) return 'source';
  if (food?.servingUnit === unit && food.servingSizeG != null && food.servingSizeG > 0) {
    return 'source';
  }
  if (food?.name && servingReferenceGramsForUnit(food.name, unit) != null) return 'estimated';
  return 'fallback';
}

export function servingQualityLabel(quality: ServingQuality): string {
  switch (quality) {
    case 'weighed':
      return 'By weight';
    case 'source':
      return 'High';
    case 'estimated':
      return 'Medium';
    case 'fallback':
      return 'Low';
  }
}

export function servingQualityLabelForUnit(
  food:
    | Partial<Pick<Food, 'name' | 'servingUnit' | 'servingSizeG' | 'servingWeightsG'>>
    | null
    | undefined,
  unit: ServingUnit
): string {
  return servingQualityLabel(servingQualityForUnit(food, unit));
}

export function servingDescriptionQualityLabel(
  food: Pick<Food, 'name' | 'servingUnit' | 'servingSizeG' | 'servingWeightsG'>
): string {
  return servingQualityLabelForUnit(food, defaultServingUnit(food));
}

export function formatServingQuantity(quantity: number): string {
  return Number.isInteger(quantity) ? String(quantity) : Number(quantity.toFixed(2)).toString();
}

const diaryUnitNames = {
  en: {
    cup: ['cup', 'cups'],
    slice: ['slice', 'slices'],
    tablespoon: ['tablespoon', 'tablespoons'],
    teaspoon: ['teaspoon', 'teaspoons'],
    gram: ['gram', 'grams'],
    piece: ['piece', 'pieces'],
    serving: ['serving', 'servings'],
  },
  fr: {
    cup: ['tasse', 'tasses'],
    slice: ['tranche', 'tranches'],
    tablespoon: ['cuillère à soupe', 'cuillères à soupe'],
    teaspoon: ['cuillère à café', 'cuillères à café'],
    gram: ['gramme', 'grammes'],
    piece: ['pièce', 'pièces'],
    serving: ['portion', 'portions'],
  },
} as const;

type DiaryUnitName = keyof typeof diaryUnitNames.en;
const diaryUnitAliases: Record<string, DiaryUnitName> = {
  cup: 'cup',
  cups: 'cup',
  slice: 'slice',
  slices: 'slice',
  tablespoon: 'tablespoon',
  tablespoons: 'tablespoon',
  tbsp: 'tablespoon',
  teaspoon: 'teaspoon',
  teaspoons: 'teaspoon',
  tsp: 'teaspoon',
  gram: 'gram',
  grams: 'gram',
  g: 'gram',
  piece: 'piece',
  pieces: 'piece',
  serving: 'serving',
  servings: 'serving',
};

function diaryLocale(locale?: string): string {
  if (locale) return locale;
  try {
    return getLocales()[0]?.languageTag ?? 'en';
  } catch {
    return 'en';
  }
}

function diaryUnitLabel(unit: DiaryUnitName, quantity: number, locale: string): string {
  const names = locale.toLowerCase().startsWith('fr') ? diaryUnitNames.fr : diaryUnitNames.en;
  // Hermes does not expose Intl.PluralRules on native builds.
  const singular = names === diaryUnitNames.fr ? quantity >= 0 && quantity < 2 : quantity === 1;
  return names[unit][singular ? 0 : 1];
}

export function formatServingAmount({
  servingQuantity,
  servingUnit,
  quantityG,
  food,
  locale,
}: {
  servingQuantity?: number | null;
  servingUnit?: ServingUnit | null;
  quantityG: number;
  food?: Pick<Food, 'servingDescription'> | null;
  locale?: string;
}): string {
  if (servingQuantity != null && servingQuantity > 0 && servingUnit != null) {
    const currentLocale = diaryLocale(locale);
    if (servingUnit === 'serving' && food?.servingDescription?.trim()) {
      const description = food.servingDescription.trim();
      const match = description.match(/^\d+(?:[.,]\d+)?\s+(.+?)(\s*\([^)]*\))?$/);
      if (match) {
        const words = match[1].split(' ');
        const unitIndex = diaryUnitAliases[words[0].toLowerCase()] ? 0 : words.length - 1;
        const unit = words[unitIndex].toLowerCase();
        const canonical = diaryUnitAliases[unit];
        words[unitIndex] = canonical
          ? diaryUnitLabel(canonical, servingQuantity, currentLocale)
          : servingQuantity === 1 || unit.endsWith('s')
            ? unit
            : `${unit}s`;
        const detail = /^\s*\(\s*\d+(?:[.,]\d+)?\s*g\s*\)$/i.test(match[2] ?? '')
          ? ` (${formatServingQuantity(quantityG)} g)`
          : (match[2] ?? '');
        return `${formatServingQuantity(servingQuantity)} ${words.join(' ')}${detail}`;
      }
      return `${formatServingQuantity(servingQuantity)} × ${description}`;
    }
    const unit =
      servingUnit === 'tbsp' ? 'tablespoon' : servingUnit === 'tsp' ? 'teaspoon' : servingUnit;
    const canonical = diaryUnitAliases[unit];
    return `${formatServingQuantity(servingQuantity)} ${canonical ? diaryUnitLabel(canonical, servingQuantity, currentLocale) : servingUnitLabel(servingUnit)}`;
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
