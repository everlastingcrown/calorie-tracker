import type { Food } from '@/types';

export interface FoodMergeOverride {
  foodIds: readonly [string, string];
  action: 'unmerge';
}

export interface FoodMergeCandidate {
  foods: [Food, Food];
  similarity: number;
  reason: 'barcode' | 'name-serving' | 'name-similarity';
}

export interface FoodDeduplicationOptions {
  overrides?: readonly FoodMergeOverride[];
}

const DUPLICATE_CALORIE_TOLERANCE_PER_100G = 5;
const NAME_SIMILARITY_THRESHOLD = 0.9;

export function findSavedFoodMatch(food: Food, savedFoods: Food[]): Food | null {
  const barcode = food.barcode?.trim();

  return (
    savedFoods.find((savedFood) => {
      if (savedFood.id === food.id) return true;
      return !!barcode && savedFood.barcode?.trim() === barcode;
    }) ?? null
  );
}

export function normaliseFoodName(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(raw|fresh|uncooked|cooked|ripe|whole)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function singulariseToken(token: string): string {
  if (token.length <= 3) return token;
  if (token.endsWith('ies')) return `${token.slice(0, -3)}y`;
  if (token.endsWith('es')) return token.slice(0, -2);
  if (token.endsWith('s')) return token.slice(0, -1);
  return token;
}

function canonicalName(name: string): string {
  return normaliseFoodName(name).split(' ').map(singulariseToken).join(' ');
}

export function foodNameSimilarity(a: string, b: string): number {
  const left = canonicalName(a);
  const right = canonicalName(b);
  if (!left || !right) return 0;
  if (left === right) return 1;

  const distance = levenshteinDistance(left, right);
  return 1 - distance / Math.max(left.length, right.length);
}

function levenshteinDistance(a: string, b: string): number {
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  const current = Array.from({ length: b.length + 1 }, () => 0);

  for (let i = 1; i <= a.length; i += 1) {
    current[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const substitutionCost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(
        previous[j] + 1,
        current[j - 1] + 1,
        previous[j - 1] + substitutionCost
      );
    }
    previous.splice(0, previous.length, ...current);
  }

  return previous[b.length];
}

function roundedServingSize(food: Food): string | null {
  if (typeof food.servingSizeG !== 'number' || !Number.isFinite(food.servingSizeG)) return null;
  return food.servingSizeG.toFixed(1);
}

function foodDeduplicationKeys(food: Food): string[] {
  const keys: string[] = [];
  const barcodes = new Set([food.barcode, ...(food.barcodes ?? [])]);
  for (const barcode of barcodes) {
    const code = barcode?.trim();
    if (code) keys.push(`barcode:${code}`);
  }

  const name = normaliseFoodName(food.name);
  const servingSize = roundedServingSize(food);
  if (name && servingSize) keys.push(`name-serving:${name}:${servingSize}`);

  return keys;
}

function similarityCandidateKeys(food: Food): string[] {
  const name = canonicalName(food.name);
  if (!name) return [];
  return [`name:${name}`];
}

function sourceFoods(food: Food): Food[] {
  return food.mergedSourceFoods ?? [food];
}

function foodCompletenessScore(food: Food): number {
  return [
    food.caloriesPer100g > 0,
    (food.proteinPer100g ?? 0) > 0,
    (food.carbsPer100g ?? 0) > 0,
    (food.fatPer100g ?? 0) > 0,
    typeof food.servingSizeG === 'number' && food.servingSizeG > 0,
    !!food.servingDescription,
    !!food.barcode,
    (food.barcodes?.length ?? 0) > 0,
    !!food.brandName,
    !!food.countryCode,
    !!food.imageUrl,
    !!food.license,
    !!food.sourceUpdatedAt,
  ].filter(Boolean).length;
}

function normaliseCountryCode(countryCode: string | null | undefined): string | null {
  const normalised = countryCode?.trim().toUpperCase();
  return normalised || null;
}

function countryCodesAreCompatible(a: Food, b: Food): boolean {
  const aCountry = normaliseCountryCode(a.countryCode);
  const bCountry = normaliseCountryCode(b.countryCode);
  return !aCountry || !bCountry || aCountry === bCountry;
}

function nutritionIsCompatible(a: Food, b: Food): boolean {
  return (
    Math.abs(Math.round(a.caloriesPer100g) - Math.round(b.caloriesPer100g)) <=
    DUPLICATE_CALORIE_TOLERANCE_PER_100G
  );
}

function foodPairKey(a: string, b: string): string {
  return [a, b].sort().join('\u0000');
}

function blockedFoodPairKeys(overrides: readonly FoodMergeOverride[] = []): Set<string> {
  return new Set(
    overrides
      .filter((override) => override.action === 'unmerge')
      .map((override) => foodPairKey(override.foodIds[0], override.foodIds[1]))
  );
}

function sourcePairIsBlocked(a: Food, b: Food, blockedPairs: Set<string>): boolean {
  for (const left of sourceFoods(a)) {
    for (const right of sourceFoods(b)) {
      if (blockedPairs.has(foodPairKey(left.id, right.id))) return true;
    }
  }
  return false;
}

function mergeReasonForFoods(
  a: Food,
  b: Food,
  matchingKey?: string
): FoodMergeCandidate['reason'] | null {
  if (matchingKey?.startsWith('barcode:')) return 'barcode';
  if (!countryCodesAreCompatible(a, b)) return null;
  if (matchingKey?.startsWith('name-serving:') && nutritionIsCompatible(a, b)) {
    return 'name-serving';
  }
  if (
    nutritionIsCompatible(a, b) &&
    foodNameSimilarity(a.name, b.name) > NAME_SIMILARITY_THRESHOLD
  ) {
    return 'name-similarity';
  }
  return null;
}

function mergeSourceFoods(primary: Food, duplicate: Food): Food {
  const candidates = [...sourceFoods(primary), ...sourceFoods(duplicate)];
  const uniqueCandidates = Array.from(new Map(candidates.map((food) => [food.id, food])).values());
  const bestFood = uniqueCandidates.reduce((best, food) =>
    foodCompletenessScore(food) > foodCompletenessScore(best) ? food : best
  );

  return {
    ...bestFood,
    mergedSourceFoods: uniqueCandidates,
  };
}

export function findFoodMergeCandidates(
  foods: Food[],
  options: FoodDeduplicationOptions = {}
): FoodMergeCandidate[] {
  const candidates: FoodMergeCandidate[] = [];
  const blockedPairs = blockedFoodPairKeys(options.overrides);

  for (let i = 0; i < foods.length; i += 1) {
    for (let j = i + 1; j < foods.length; j += 1) {
      const left = foods[i];
      const right = foods[j];
      if (sourcePairIsBlocked(left, right, blockedPairs)) continue;

      const leftKeys = new Set(foodDeduplicationKeys(left));
      const matchingKey = foodDeduplicationKeys(right).find((key) => leftKeys.has(key));
      const reason = mergeReasonForFoods(left, right, matchingKey);
      if (!reason) continue;

      candidates.push({
        foods: [left, right],
        similarity: foodNameSimilarity(left.name, right.name),
        reason,
      });
    }
  }

  return candidates;
}

export function mergeDuplicateFoods(
  foods: Food[],
  seenKeys: Set<string> = new Set<string>(),
  options: FoodDeduplicationOptions = {}
): Food[] {
  const uniqueFoods: Food[] = [];
  const resultIndicesByKey = new Map<string, number[]>();
  const resultIndicesBySimilarityKey = new Map<string, number[]>();
  const blockedPairs = blockedFoodPairKeys(options.overrides);

  function addIndexForFood(food: Food, index: number): void {
    foodDeduplicationKeys(food).forEach((key) => {
      seenKeys.add(key);
      const indexes = resultIndicesByKey.get(key) ?? [];
      if (!indexes.includes(index)) {
        indexes.push(index);
        resultIndicesByKey.set(key, indexes);
      }
    });

    similarityCandidateKeys(food).forEach((key) => {
      const indexes = resultIndicesBySimilarityKey.get(key) ?? [];
      if (!indexes.includes(index)) {
        indexes.push(index);
        resultIndicesBySimilarityKey.set(key, indexes);
      }
    });
  }

  for (const food of foods) {
    const keys = foodDeduplicationKeys(food);
    let duplicateIndex: number | undefined;

    keys.find((key) => {
      const matchingIndex = resultIndicesByKey.get(key)?.find((index) => {
        const existingFood = uniqueFoods[index];
        return (
          !sourcePairIsBlocked(existingFood, food, blockedPairs) &&
          mergeReasonForFoods(existingFood, food, key) !== null
        );
      });
      if (matchingIndex === undefined) return false;

      duplicateIndex = matchingIndex;
      return true;
    });

    if (duplicateIndex === undefined) {
      const candidateIndexes = new Set<number>();
      similarityCandidateKeys(food).forEach((key) => {
        resultIndicesBySimilarityKey.get(key)?.forEach((index) => candidateIndexes.add(index));
      });

      duplicateIndex = [...candidateIndexes].find((index) => {
        const existingFood = uniqueFoods[index];
        return (
          !sourcePairIsBlocked(existingFood, food, blockedPairs) &&
          mergeReasonForFoods(existingFood, food) !== null
        );
      });
    }

    if (duplicateIndex !== undefined) {
      const index = duplicateIndex;
      const mergedFood = mergeSourceFoods(uniqueFoods[index], food);
      uniqueFoods[index] = mergedFood;
      addIndexForFood(mergedFood, index);
      continue;
    }

    addIndexForFood(food, uniqueFoods.length);
    uniqueFoods.push(food);
  }

  return uniqueFoods;
}
