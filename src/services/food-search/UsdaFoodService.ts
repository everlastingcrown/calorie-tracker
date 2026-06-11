import type { IFoodSearchService } from './FoodSearchService';
import { NetworkSearchError, RateLimitError } from './SearchErrors';
import { getStoredUsdaApiKey } from './UsdaApiKeyStore';
import { fetchWithTimeout } from './fetchWithTimeout';
import type { Food, ServingUnit } from '@/types';

const USDA_BASE_URL = 'https://api.nal.usda.gov/fdc/v1';

// Falls back to DEMO_KEY (30 req/hr, 50 req/day) when no user key or env key exists.
const FALLBACK_API_KEY = 'DEMO_KEY';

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
  householdServingFullText?: string;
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

function servingSizeToGrams(servingSize?: number, servingSizeUnit?: string): number | null {
  if (typeof servingSize !== 'number' || servingSize <= 0) return null;
  const unit = servingSizeUnit?.trim().toLowerCase();
  if (unit === 'g' || unit === 'gram' || unit === 'grams') return servingSize;
  if (unit === 'ml' || unit === 'milliliter' || unit === 'milliliters') return servingSize;
  if (unit === 'oz' || unit === 'ounce' || unit === 'ounces') return servingSize * 28.3495;
  if (unit === 'fl oz' || unit === 'floz' || unit === 'fluid ounce' || unit === 'fluid ounces') {
    return servingSize * 29.5735;
  }
  return null;
}

function parseHouseholdServingUnit(text?: string): { quantity: number; unit: ServingUnit } | null {
  const normalized = text?.trim().toLowerCase();
  if (!normalized) return null;
  const quantity = Number(normalized.match(/^\d+(?:\.\d+)?/)?.[0] ?? 1);
  if (!Number.isFinite(quantity) || quantity <= 0) return null;

  if (/\bfl\.?\s*oz\b|\bfluid ounce/.test(normalized)) return { quantity, unit: 'fl_oz' };
  if (/\btbsp\b|\btablespoon/.test(normalized)) return { quantity, unit: 'tbsp' };
  if (/\btsp\b|\bteaspoon/.test(normalized)) return { quantity, unit: 'tsp' };
  if (/\bcup/.test(normalized)) return { quantity, unit: 'cup' };
  if (/\bsmall\b/.test(normalized)) return { quantity, unit: 'small' };
  if (/\bmedium\b/.test(normalized)) return { quantity, unit: 'medium' };
  if (/\blarge\b/.test(normalized)) return { quantity, unit: 'large' };
  return null;
}

export function usdaFoodToFood(food: UsdaSearchFood): Food {
  const servingSizeG = servingSizeToGrams(food.servingSize, food.servingSizeUnit);
  const householdServing = parseHouseholdServingUnit(food.householdServingFullText);
  const servingWeightsG =
    householdServing && servingSizeG
      ? { [householdServing.unit]: servingSizeG / householdServing.quantity }
      : null;

  return {
    id: `usda-${food.fdcId}`,
    name: toTitleCase(food.description),
    caloriesPer100g: getNutrient(food.foodNutrients, NUTRIENT_ENERGY_KCAL),
    proteinPer100g: getNutrient(food.foodNutrients, NUTRIENT_PROTEIN),
    carbsPer100g: getNutrient(food.foodNutrients, NUTRIENT_CARBS),
    fatPer100g: getNutrient(food.foodNutrients, NUTRIENT_FAT),
    servingSizeG,
    servingQuantity: householdServing?.quantity ?? servingSizeG,
    servingUnit: householdServing?.unit ?? 'g',
    servingDescription:
      food.householdServingFullText ?? (servingSizeG ? `${servingSizeG} g` : null),
    servingWeightsG,
    barcode: null,
    source: 'usda',
    createdAt: new Date().toISOString(),
  };
}

export class UsdaFoodService implements IFoodSearchService {
  private cache = new Map<string, { results: Food[]; ts: number }>();

  private async getApiKey(): Promise<string> {
    const storedKey = await getStoredUsdaApiKey();
    if (storedKey) return storedKey;
    if (typeof process !== 'undefined' && process.env.EXPO_PUBLIC_USDA_API_KEY) {
      return process.env.EXPO_PUBLIC_USDA_API_KEY;
    }
    return FALLBACK_API_KEY;
  }

  async search(query: string): Promise<Food[]> {
    const q = query.trim();
    if (!q) return [];

    const cached = this.cache.get(q);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      return cached.results;
    }

    const apiKey = await this.getApiKey();
    const url = `${USDA_BASE_URL}/foods/search?query=${encodeURIComponent(q)}&pageSize=${PAGE_SIZE}&api_key=${encodeURIComponent(apiKey)}`;

    let response: Response;
    try {
      response = await fetchWithTimeout(url);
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
