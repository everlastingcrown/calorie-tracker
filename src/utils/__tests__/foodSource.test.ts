import { getFoodSourceLabel } from '../foodSource';
import type { Food } from '@/types';

function food(source: Food['source']): Pick<Food, 'source'> {
  return { source };
}

describe('getFoodSourceLabel', () => {
  it('formats food source labels for search result reveal text', () => {
    expect(getFoodSourceLabel(food('user'))).toBe('My Foods');
    expect(getFoodSourceLabel(food('ausnut'))).toBe('Bundled Foods');
    expect(getFoodSourceLabel(food('afcd'))).toBe('Bundled Foods');
    expect(getFoodSourceLabel(food('usda'))).toBe('USDA');
    expect(getFoodSourceLabel(food('openfoodfacts'))).toBe('Open Food Facts');
  });
});
