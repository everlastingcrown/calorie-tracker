import type { IFoodSearchService } from './FoodSearchService';
import { NetworkSearchError, RateLimitError } from './SearchErrors';
import { fetchWithTimeout } from './fetchWithTimeout';
import type { Food, ServingUnit } from '@/types';

const OPEN_FOOD_FACTS_BASE_URL = 'https://world.openfoodfacts.org';
const PAGE_SIZE = 12;

interface OpenFoodFactsNutriments {
  'energy-kcal_100g'?: number;
  energy_kcal_100g?: number;
  proteins_100g?: number;
  carbohydrates_100g?: number;
  fat_100g?: number;
}

interface OpenFoodFactsProduct {
  code?: string;
  product_name?: string;
  generic_name?: string;
  brands?: string;
  serving_quantity?: number;
  serving_size?: string;
  countries?: string;
  countries_tags?: string[];
  nutrition_grade?: string;
  nutrition_grades?: string;
  nutriments?: OpenFoodFactsNutriments;
}

interface OpenFoodFactsSearchResponse {
  products?: OpenFoodFactsProduct[];
}

interface OpenFoodFactsProductResponse {
  status?: number;
  code?: string;
  product?: OpenFoodFactsProduct;
}

function numberOrZero(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function productName(product: OpenFoodFactsProduct): string {
  const name = product.product_name?.trim() || product.generic_name?.trim();
  const brand = product.brands?.split(',')[0]?.trim();
  return [brand, name].filter(Boolean).join(' - ') || 'Open Food Facts product';
}

function parseServingUnit(text?: string): { quantity: number; unit: ServingUnit } | null {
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

function countryCodeFromOpenFoodFactsCountry(value: string): string | null {
  const normalized = value.trim().toLowerCase().replace(/^en:/, '').replace(/[_-]+/g, ' ');

  const countryCodesByName: Record<string, string> = {
    australia: 'AU',
    'hong kong': 'HK',
    'united states': 'US',
    'united states of america': 'US',
    usa: 'US',
  };

  return countryCodesByName[normalized] ?? null;
}

function productCountryCode(product: OpenFoodFactsProduct): string | null {
  for (const tag of product.countries_tags ?? []) {
    const countryCode = countryCodeFromOpenFoodFactsCountry(tag);
    if (countryCode) return countryCode;
  }

  for (const country of product.countries?.split(',') ?? []) {
    const countryCode = countryCodeFromOpenFoodFactsCountry(country);
    if (countryCode) return countryCode;
  }

  return null;
}

function servingDataQuality(product: OpenFoodFactsProduct): {
  quality: 'high' | 'medium' | 'low';
  confidence: number;
} {
  const nutriments = product.nutriments ?? {};
  const macroValues = [
    nutriments.proteins_100g,
    nutriments.carbohydrates_100g,
    nutriments.fat_100g,
  ];
  const populatedMacros = macroValues.filter(
    (value) => typeof value === 'number' && Number.isFinite(value)
  ).length;
  const nutritionGrade = product.nutrition_grade?.trim() || product.nutrition_grades?.trim();

  if (nutritionGrade || populatedMacros === macroValues.length) {
    return { quality: 'high', confidence: 0.9 };
  }
  if (populatedMacros >= 2) return { quality: 'medium', confidence: 0.7 };
  return { quality: 'low', confidence: 0.5 };
}

export function openFoodFactsProductToFood(product: OpenFoodFactsProduct): Food | null {
  const barcode = product.code?.trim();
  const nutriments = product.nutriments ?? {};
  const caloriesPer100g = numberOrZero(
    nutriments['energy-kcal_100g'] ?? nutriments.energy_kcal_100g
  );

  if (!barcode || caloriesPer100g <= 0) return null;

  const servingQuantity =
    typeof product.serving_quantity === 'number' && product.serving_quantity > 0
      ? product.serving_quantity
      : null;
  const servingUnit = parseServingUnit(product.serving_size);
  const hasSourceServing = !!product.serving_size?.trim() && servingQuantity != null;
  const normalizedServingUnit = servingUnit?.unit ?? (hasSourceServing ? 'serving' : 'g');
  const normalizedServingQuantity =
    servingUnit?.quantity ?? (hasSourceServing ? 1 : servingQuantity);
  const servingWeightsG =
    servingUnit && servingQuantity
      ? { [servingUnit.unit]: servingQuantity / servingUnit.quantity }
      : hasSourceServing
        ? { serving: servingQuantity }
        : null;
  const servingQuality = servingDataQuality(product);

  return {
    id: `openfoodfacts-${barcode}`,
    name: productName(product),
    caloriesPer100g,
    proteinPer100g: numberOrZero(nutriments.proteins_100g),
    carbsPer100g: numberOrZero(nutriments.carbohydrates_100g),
    fatPer100g: numberOrZero(nutriments.fat_100g),
    servingSizeG: servingQuantity,
    servingQuantity: normalizedServingQuantity,
    servingUnit: normalizedServingUnit,
    servingDescription: product.serving_size?.trim() || null,
    servingWeightsG,
    servingSizes: hasSourceServing
      ? [
          {
            grams: servingQuantity,
            quantity: servingUnit?.quantity ?? 1,
            unit: servingUnit?.unit ?? null,
            description: product.serving_size!.trim(),
            source: 'openfoodfacts',
            ...servingQuality,
          },
        ]
      : null,
    barcode,
    source: 'openfoodfacts',
    countryCode: productCountryCode(product),
    createdAt: new Date().toISOString(),
  };
}

export class OpenFoodFactsService implements IFoodSearchService {
  async search(query: string): Promise<Food[]> {
    const q = query.trim();
    if (!q) return [];

    const fields = [
      'code',
      'product_name',
      'generic_name',
      'brands',
      'serving_quantity',
      'serving_size',
      'countries',
      'countries_tags',
      'nutrition_grade',
      'nutrition_grades',
      'nutriments',
    ].join(',');
    const params = new URLSearchParams({
      search_terms: q,
      search_simple: '1',
      action: 'process',
      json: '1',
      page_size: String(PAGE_SIZE),
      fields,
    });

    const response = await this.fetchJson<OpenFoodFactsSearchResponse>(
      `${OPEN_FOOD_FACTS_BASE_URL}/cgi/search.pl?${params.toString()}`
    );

    return (response.products ?? [])
      .map(openFoodFactsProductToFood)
      .filter((food): food is Food => food !== null);
  }

  async findByBarcode(barcode: string): Promise<Food | null> {
    const code = barcode.replace(/\D/g, '');
    if (!code) return null;

    const fields = [
      'code',
      'product_name',
      'generic_name',
      'brands',
      'serving_quantity',
      'serving_size',
      'countries',
      'countries_tags',
      'nutrition_grade',
      'nutrition_grades',
      'nutriments',
    ].join(',');
    const response = await this.fetchJson<OpenFoodFactsProductResponse>(
      `${OPEN_FOOD_FACTS_BASE_URL}/api/v2/product/${encodeURIComponent(code)}.json?fields=${fields}`
    );

    if (response.status !== 1 || !response.product) return null;
    return openFoodFactsProductToFood({ ...response.product, code: response.code ?? code });
  }

  private async fetchJson<T>(url: string): Promise<T> {
    let response: Response;
    try {
      response = await fetchWithTimeout(url);
    } catch {
      throw new NetworkSearchError('Open Food Facts');
    }

    if (response.status === 429) {
      throw new RateLimitError('Open Food Facts');
    }

    if (!response.ok) {
      throw new NetworkSearchError('Open Food Facts');
    }

    try {
      return (await response.json()) as T;
    } catch {
      throw new NetworkSearchError('Open Food Facts');
    }
  }
}
