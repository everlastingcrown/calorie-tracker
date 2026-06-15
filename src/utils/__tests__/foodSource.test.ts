import {
  getFoodSourceDetailLabel,
  getFoodSourceLabel,
  getOpenFoodFactsProductUrl,
} from '../foodSource';
import type { Food } from '@/types';

function food(
  source: Food['source'],
  license: string | null = null,
  countryCode: string | null = null
): Pick<Food, 'source' | 'license' | 'countryCode'> {
  return { source, license, countryCode };
}

describe('getFoodSourceLabel', () => {
  it('formats food source labels for search result reveal text', () => {
    expect(getFoodSourceLabel(food('user'))).toBe('My Foods');
    expect(getFoodSourceLabel(food('ausnut'))).toBe('Australian Food Composition Database');
    expect(getFoodSourceLabel(food('afcd'))).toBe('Australian Food Composition Database');
    expect(getFoodSourceLabel(food('usda'))).toBe('USDA FoodData Central');
    expect(getFoodSourceLabel(food('openfoodfacts'))).toBe('Open Food Facts');
  });

  it('includes source license details when revealing item sources', () => {
    expect(getFoodSourceDetailLabel(food('usda'))).toBe(
      'USDA FoodData Central (CC0 1.0 Universal (public domain))'
    );
    expect(getFoodSourceDetailLabel(food('openfoodfacts', 'ODbL'))).toBe('Open Food Facts (ODbL)');
  });

  it('includes country codes when revealing item sources', () => {
    expect(getFoodSourceDetailLabel(food('branded_database', null, 'au'))).toBe(
      'Branded Foods (AU)'
    );
    expect(getFoodSourceDetailLabel(food('afcd', 'CC BY 4.0', 'AU'))).toBe(
      'Australian Food Composition Database (AU, CC BY 4.0)'
    );
  });
});

describe('getOpenFoodFactsProductUrl', () => {
  it('builds product URLs for Open Food Facts-backed foods with barcodes', () => {
    expect(getOpenFoodFactsProductUrl({ source: 'openfoodfacts', barcode: ' 737628064502 ' })).toBe(
      'https://world.openfoodfacts.org/product/737628064502'
    );
    expect(getOpenFoodFactsProductUrl({ source: 'branded_database', barcode: '123' })).toBe(
      'https://world.openfoodfacts.org/product/123'
    );
  });

  it('does not build product URLs for non-Open Food Facts foods or missing barcodes', () => {
    expect(getOpenFoodFactsProductUrl({ source: 'usda', barcode: '123' })).toBeNull();
    expect(getOpenFoodFactsProductUrl({ source: 'openfoodfacts', barcode: null })).toBeNull();
  });
});
