import type { Food } from '@/types';
import { computeCountryBoost, computeFoodScore, type FoodUsageStat } from '@/utils/searchRanking';
import { foodNameSimilarity, normaliseFoodName } from '@/utils/foodDeduplication';

function normalized(value: string | null | undefined): string {
  return value?.trim().toLowerCase() ?? '';
}

function nameTokens(value: string): string[] {
  return normalized(value)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3);
}

function brandSimilarityScore(food: Food, referenceFood: Food): number {
  const foodBrand = normalized(food.brandName);
  const referenceBrand = normalized(referenceFood.brandName);
  if (!foodBrand || !referenceBrand) return 0;
  if (foodBrand === referenceBrand) return 260;
  if (foodBrand.includes(referenceBrand) || referenceBrand.includes(foodBrand)) return 90;
  return 0;
}

function calorieSimilarityScore(food: Food, referenceFood: Food): number {
  const referenceCalories = referenceFood.caloriesPer100g;
  if (referenceCalories <= 0) return 0;

  const differenceRatio = Math.abs(food.caloriesPer100g - referenceCalories) / referenceCalories;
  return Math.max(0, 60 - differenceRatio * 120);
}

function nameSimilarityScore(food: Food, referenceFood: Food): number {
  const foodTokens = new Set(nameTokens(normaliseFoodName(food.name)));
  const referenceTokens = new Set(nameTokens(normaliseFoodName(referenceFood.name)));
  const sharedTokenCount = [...foodTokens].filter((token) => referenceTokens.has(token)).length;
  const tokenCount = new Set([...foodTokens, ...referenceTokens]).size;
  const tokenSimilarity = tokenCount === 0 ? 0 : sharedTokenCount / tokenCount;

  return Math.max(tokenSimilarity, foodNameSimilarity(food.name, referenceFood.name));
}

interface SimilarFoodRank {
  food: Food;
  selected: boolean;
  nameSimilarity: number;
  nutritionSimilarity: number;
  brandSimilarity: number;
  countryBoost: number;
  usageScore: number;
}

const MIN_LIMITED_NAME_SIMILARITY = 0.25;

function similarFoodRank(
  food: Food,
  referenceFood: Food,
  usageStats: Map<string, FoodUsageStat>,
  userCountryCode?: string | null
): SimilarFoodRank {
  return {
    food,
    selected: food.id === referenceFood.id,
    nameSimilarity: nameSimilarityScore(food, referenceFood),
    nutritionSimilarity: calorieSimilarityScore(food, referenceFood),
    brandSimilarity: brandSimilarityScore(food, referenceFood),
    countryBoost: computeCountryBoost(food, userCountryCode),
    usageScore: computeFoodScore(usageStats.get(food.id)),
  };
}

export function rankSimilarFoods(
  foods: Food[],
  referenceFood: Food,
  usageStats: Map<string, FoodUsageStat>,
  userCountryCode?: string | null,
  options: { limit?: number } = {}
): Food[] {
  const limit =
    typeof options.limit === 'number' && Number.isFinite(options.limit)
      ? Math.max(0, Math.floor(options.limit))
      : null;
  const ranked: SimilarFoodRank[] = [];

  const compareRanked = (a: SimilarFoodRank, b: SimilarFoodRank): number => {
    if (a.selected !== b.selected) return a.selected ? -1 : 1;

    for (const difference of [
      b.nameSimilarity - a.nameSimilarity,
      b.nutritionSimilarity - a.nutritionSimilarity,
      b.brandSimilarity - a.brandSimilarity,
      b.countryBoost - a.countryBoost,
      b.usageScore - a.usageScore,
    ]) {
      if (difference !== 0) return difference;
    }

    return a.food.name.localeCompare(b.food.name);
  };

  for (const food of foods) {
    const candidate = similarFoodRank(food, referenceFood, usageStats, userCountryCode);

    if (limit === null) {
      ranked.push(candidate);
      continue;
    }

    if (limit === 0) continue;
    if (
      !candidate.selected &&
      candidate.nameSimilarity < MIN_LIMITED_NAME_SIMILARITY &&
      candidate.nutritionSimilarity <= 0 &&
      candidate.brandSimilarity <= 0 &&
      candidate.countryBoost <= 0 &&
      candidate.usageScore <= 0
    ) {
      continue;
    }

    const insertAt = ranked.findIndex((current) => compareRanked(candidate, current) < 0);
    if (insertAt === -1) {
      if (ranked.length < limit) ranked.push(candidate);
    } else {
      ranked.splice(insertAt, 0, candidate);
      if (ranked.length > limit) ranked.pop();
    }
  }

  if (limit === null) ranked.sort(compareRanked);
  return ranked.map(({ food }) => food);
}
