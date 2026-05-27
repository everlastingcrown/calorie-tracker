import { defaultServingQuantityG, defaultServingQuantityString } from './foodServing';

describe('defaultServingQuantityG', () => {
  it('uses the food serving size when present', () => {
    expect(defaultServingQuantityG({ servingSizeG: 30 })).toBe(30);
    expect(defaultServingQuantityString({ servingSizeG: 85.5 })).toBe('85.5');
  });

  it('falls back to 100g when serving size is missing or invalid', () => {
    expect(defaultServingQuantityG({ servingSizeG: null })).toBe(100);
    expect(defaultServingQuantityG({ servingSizeG: 0 })).toBe(100);
  });
});
