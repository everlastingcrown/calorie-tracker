import type { Food, FoodQuality, FoodServingSize, ServingUnit } from '@/types';
import { normalizeFoodQuality } from '@/utils/foodQuality';

const FOOD_SOURCES = new Set([
  'user',
  'openfoodfacts',
  'usda',
  'ausnut',
  'afcd',
  'branded_database',
  'quick_add',
]);
const FOOD_QUALITIES = new Set<FoodQuality>(['high', 'medium', 'low']);
const SERVING_UNITS = new Set<ServingUnit>([
  'g',
  'serving',
  'cup',
  'tbsp',
  'tsp',
  'fl_oz',
  'small',
  'medium',
  'large',
]);

export interface BrandedFoodDefaults {
  countryCode: string;
  license?: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function hasOwn(record: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

function assertOptionalNullableString(record: Record<string, unknown>, key: string): void {
  if (hasOwn(record, key) && record[key] !== undefined && !isNullableString(record[key])) {
    throw new Error('Invalid optional string.');
  }
}

function normalizeServingSizes(value: unknown): Food['servingSizes'] {
  if (value === undefined || value === null) return value;
  if (!Array.isArray(value)) throw new Error('Invalid serving sizes.');

  const sizes: FoodServingSize[] = [];
  for (const rawSize of value) {
    if (!isRecord(rawSize)) throw new Error('Invalid serving size.');
    const { grams, quantity, unit, description, source, quality, confidence } = rawSize;
    if (!isNumber(grams) || grams <= 0) throw new Error('Invalid serving grams.');
    if (quantity !== null && (!isNumber(quantity) || quantity <= 0)) {
      throw new Error('Invalid serving quantity.');
    }
    if (!isNullableString(unit)) throw new Error('Invalid serving unit.');
    if (!isNonEmptyString(description)) throw new Error('Invalid serving description.');
    if (source !== undefined && typeof source !== 'string') {
      throw new Error('Invalid serving source.');
    }
    if (quality !== undefined && !FOOD_QUALITIES.has(quality as FoodQuality)) {
      throw new Error('Invalid serving quality.');
    }
    if (confidence !== undefined && (!isNumber(confidence) || confidence < 0 || confidence > 1)) {
      throw new Error('Invalid serving confidence.');
    }

    // Null-quantity observations are valid producer records but are not selectable servings.
    if (quantity === null) continue;
    const size: FoodServingSize = { grams, quantity, unit, description };
    if (source !== undefined) size.source = source;
    if (quality !== undefined) size.quality = quality as FoodQuality;
    if (confidence !== undefined) size.confidence = confidence;
    sizes.push(size);
  }
  return sizes;
}

function normalizeServingWeights(value: unknown): Food['servingWeightsG'] {
  if (value === undefined || value === null) return {};
  if (!isRecord(value)) throw new Error('Invalid serving weights.');

  const weights: Partial<Record<ServingUnit, number>> = {};
  for (const [unit, weight] of Object.entries(value)) {
    if (!unit || !isNumber(weight)) throw new Error('Invalid serving weight.');
    if (SERVING_UNITS.has(unit as ServingUnit)) weights[unit as ServingUnit] = weight;
  }
  return weights;
}

function normalizeServingUnit(value: unknown): ServingUnit | undefined {
  if (value === undefined || value === null) return undefined;
  if (!isNonEmptyString(value)) throw new Error('Invalid serving unit.');
  return SERVING_UNITS.has(value as ServingUnit) ? (value as ServingUnit) : undefined;
}

/** Validates one untrusted release record while producing its final storage shape. */
export function normalizeBrandedFood(raw: unknown, defaults: BrandedFoodDefaults): Food {
  if (!isRecord(raw)) throw new Error('Invalid food.');

  const {
    id,
    name,
    caloriesPer100g,
    proteinPer100g,
    carbsPer100g,
    fatPer100g,
    quality,
    servingSizeG,
    servingQuantity,
    servingUnit,
    servingDescription,
    servingWeightsG,
    servingSizes,
    barcode,
    barcodes,
    source,
    countryCode,
    brandName,
    imageUrl,
    license,
    sourceUpdatedAt,
    createdAt,
  } = raw;

  if (!isNonEmptyString(id) || !isNonEmptyString(name)) throw new Error('Invalid food identity.');
  if (!isNumber(caloriesPer100g) || caloriesPer100g < 0) throw new Error('Invalid calories.');
  if (!isNumber(proteinPer100g) || proteinPer100g < 0) throw new Error('Invalid protein.');
  if (!isNumber(carbsPer100g) || carbsPer100g < 0) throw new Error('Invalid carbs.');
  if (!isNumber(fatPer100g) || fatPer100g < 0) throw new Error('Invalid fat.');
  if (quality !== undefined && quality !== null && !FOOD_QUALITIES.has(quality as FoodQuality)) {
    throw new Error('Invalid food quality.');
  }
  if (servingSizeG !== null && (!isNumber(servingSizeG) || servingSizeG <= 0)) {
    throw new Error('Invalid serving size.');
  }
  if (
    servingQuantity !== undefined &&
    servingQuantity !== null &&
    (!isNumber(servingQuantity) || servingQuantity <= 0)
  ) {
    throw new Error('Invalid serving quantity.');
  }
  if (servingDescription !== undefined && !isNullableString(servingDescription)) {
    throw new Error('Invalid serving description.');
  }
  if (!isNullableString(barcode)) throw new Error('Invalid barcode.');
  if (
    barcodes !== undefined &&
    barcodes !== null &&
    (!Array.isArray(barcodes) || barcodes.some((value) => typeof value !== 'string'))
  ) {
    throw new Error('Invalid barcodes.');
  }
  if (source !== undefined && !FOOD_SOURCES.has(source as string)) {
    throw new Error('Invalid food source.');
  }
  assertOptionalNullableString(raw, 'countryCode');
  assertOptionalNullableString(raw, 'brandName');
  assertOptionalNullableString(raw, 'imageUrl');
  assertOptionalNullableString(raw, 'license');
  assertOptionalNullableString(raw, 'sourceUpdatedAt');
  if (typeof createdAt !== 'string') throw new Error('Invalid creation time.');

  const normalizedServingUnit = normalizeServingUnit(servingUnit);
  const hasSourceServing = !!servingDescription?.trim() && servingSizeG !== null;
  const finalServingUnit = normalizedServingUnit ?? (hasSourceServing ? 'serving' : undefined);
  const finalServingQuantity = normalizedServingUnit
    ? (servingQuantity as number | null | undefined)
    : hasSourceServing
      ? 1
      : undefined;
  const finalServingWeights = normalizeServingWeights(servingWeightsG) ?? {};
  if (finalServingUnit === 'serving' && servingSizeG !== null && !finalServingWeights.serving) {
    finalServingWeights.serving = servingSizeG;
  }

  const food: Food = {
    id,
    name,
    caloriesPer100g,
    proteinPer100g,
    carbsPer100g,
    fatPer100g,
    quality: normalizeFoodQuality(quality),
    servingSizeG,
    servingQuantity: finalServingQuantity,
    servingUnit: finalServingUnit,
    servingWeightsG: finalServingWeights,
    servingSizes: normalizeServingSizes(servingSizes),
    barcode,
    source: 'branded_database',
    countryCode: (countryCode as string | null | undefined) ?? defaults.countryCode,
    license: (license as string | null | undefined) ?? defaults.license ?? null,
    createdAt,
  };
  if (servingDescription !== undefined) food.servingDescription = servingDescription;
  if (barcodes !== undefined) food.barcodes = barcodes as string[] | null;
  if (brandName !== undefined) food.brandName = brandName as string | null;
  if (imageUrl !== undefined) food.imageUrl = imageUrl as string | null;
  if (sourceUpdatedAt !== undefined) food.sourceUpdatedAt = sourceUpdatedAt as string | null;
  return food;
}
