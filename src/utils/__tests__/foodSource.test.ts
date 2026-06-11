import { getFoodSourceDetailLabel, getFoodSourceLabel } from '../foodSource';
import type { Food } from '@/types';

function food(
  source: Food['source'],
  license: string | null = null
): Pick<Food, 'source' | 'license'> {
  return { source, license };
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
});
