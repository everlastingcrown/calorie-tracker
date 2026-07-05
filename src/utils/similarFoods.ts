import type { Food } from '@/types';
import {
  computeCountryBoost,
  computeFoodScore,
  computeKeywordRelevance,
  type FoodUsageStat,
} from '@/utils/searchRanking';

function normalized(value: string | null | undefined): string {
  return value?.trim().toLowerCase() ?? '';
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

function similarFoodScore(
  food: Food,
  referenceFood: Food,
  usageStats: Map<string, FoodUsageStat>,
  userCountryCode?: string | null
): number {
  const selectedFoodBonus = food.id === referenceFood.id ? 500 : 0;
  return (
    selectedFoodBonus +
    brandSimilarityScore(food, referenceFood) +
    computeKeywordRelevance(food, referenceFood.name) +
    calorieSimilarityScore(food, referenceFood) +
    computeCountryBoost(food, userCountryCode) +
    computeFoodScore(usageStats.get(food.id))
  );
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
  const ranked: { food: Food; score: number }[] = [];

  const compareRanked = (
    a: { food: Food; score: number },
    b: { food: Food; score: number }
  ): number => {
    const scoreDifference = b.score - a.score;
    return scoreDifference !== 0 ? scoreDifference : a.food.name.localeCompare(b.food.name);
  };

  for (const food of foods) {
    const candidate = {
      food,
      score: similarFoodScore(food, referenceFood, usageStats, userCountryCode),
    };

    if (limit === null) {
      ranked.push(candidate);
      continue;
    }

    if (limit === 0) continue;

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
