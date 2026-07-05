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
  userCountryCode?: string | null
): Food[] {
  return [...foods].sort((a, b) => {
    const scoreDifference =
      similarFoodScore(b, referenceFood, usageStats, userCountryCode) -
      similarFoodScore(a, referenceFood, usageStats, userCountryCode);
    return scoreDifference !== 0 ? scoreDifference : a.name.localeCompare(b.name);
  });
}
