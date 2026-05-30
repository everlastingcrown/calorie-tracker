import type { IFoodSearchService } from './FoodSearchService';
import { NetworkSearchError, RateLimitError } from './SearchErrors';
import type { Food } from '@/types';

const USDA_BASE_URL = 'https://api.nal.usda.gov/fdc/v1';

// Falls back to DEMO_KEY (30 req/hr, 50 req/day). Set EXPO_PUBLIC_USDA_API_KEY for production use.
const API_KEY =
  typeof process !== 'undefined' && process.env.EXPO_PUBLIC_USDA_API_KEY
    ? process.env.EXPO_PUBLIC_USDA_API_KEY
    : 'DEMO_KEY';

const NUTRIENT_ENERGY_KCAL = 1008;
const NUTRIENT_PROTEIN = 1003;
const NUTRIENT_CARBS = 1005;
const NUTRIENT_FAT = 1004;

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const PAGE_SIZE = 25;

interface UsdaNutrient {
  nutrientId: number;
  value: number;
}

interface UsdaSearchFood {
  fdcId: number;
  description: string;
  servingSize?: number;
  servingSizeUnit?: string;
  foodNutrients: UsdaNutrient[];
}

interface UsdaSearchResponse {
  foods?: UsdaSearchFood[];
}

function getNutrient(nutrients: UsdaNutrient[], id: number): number {
  return nutrients.find((n) => n.nutrientId === id)?.value ?? 0;
}

function toTitleCase(str: string): string {
  return str.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

export function usdaFoodToFood(food: UsdaSearchFood): Food {
  const servingSizeG =
    typeof food.servingSize === 'number' &&
    food.servingSize > 0 &&
    food.servingSizeUnit?.toLowerCase() === 'g'
      ? food.servingSize
      : null;

  return {
    id: `usda-${food.fdcId}`,
    name: toTitleCase(food.description),
    caloriesPer100g: getNutrient(food.foodNutrients, NUTRIENT_ENERGY_KCAL),
    proteinPer100g: getNutrient(food.foodNutrients, NUTRIENT_PROTEIN),
    carbsPer100g: getNutrient(food.foodNutrients, NUTRIENT_CARBS),
    fatPer100g: getNutrient(food.foodNutrients, NUTRIENT_FAT),
    servingSizeG,
    servingQuantity: servingSizeG,
    servingUnit: 'g',
    servingDescription: servingSizeG ? `${servingSizeG} g` : null,
    barcode: null,
    source: 'usda',
    createdAt: new Date().toISOString(),
  };
}

export class UsdaFoodService implements IFoodSearchService {
  private cache = new Map<string, { results: Food[]; ts: number }>();

  async search(query: string): Promise<Food[]> {
    const q = query.trim();
    if (!q) return [];

    const cached = this.cache.get(q);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      return cached.results;
    }

    const url = `${USDA_BASE_URL}/foods/search?query=${encodeURIComponent(q)}&pageSize=${PAGE_SIZE}&api_key=${API_KEY}`;

    let response: Response;
    try {
      response = await fetch(url);
    } catch {
      throw new NetworkSearchError('USDA database');
    }

    if (response.status === 429) {
      throw new RateLimitError('USDA database');
    }

    if (!response.ok) {
      return [];
    }

    let data: UsdaSearchResponse;
    try {
      data = (await response.json()) as UsdaSearchResponse;
    } catch {
      return [];
    }

    const results = (data.foods ?? []).map(usdaFoodToFood);
    this.cache.set(q, { results, ts: Date.now() });
    return results;
  }

  async findByBarcode(_barcode: string): Promise<Food | null> {
    return null;
  }
}
