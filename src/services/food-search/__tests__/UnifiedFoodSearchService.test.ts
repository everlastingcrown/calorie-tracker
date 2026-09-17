import { UnifiedFoodSearchService } from '../UnifiedFoodSearchService';
import type { Food } from '@/types';

function food(id: string, name: string, overrides: Partial<Food> = {}): Food {
  return {
    id,
    name,
    caloriesPer100g: 100,
    proteinPer100g: 0,
    carbsPer100g: 0,
    fatPer100g: 0,
    servingSizeG: 100,
    barcode: null,
    source: 'user',
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('UnifiedFoodSearchService', () => {
  it('searches personal and bundled foods without a network provider', () => {
    const service = new UnifiedFoodSearchService([food('seed-apple', 'Apple', { source: 'usda' })]);

    const sections = service.getLocalSections({
      query: 'apple',
      personalFoods: [food('my-apple', 'Apple slices')],
      usageStats: new Map(),
    });

    expect(sections.flatMap((section) => section.foods).map((item) => item.id)).toEqual([
      'seed-apple',
      'my-apple',
    ]);
  });

  it('groups installed branded foods separately from generic foods', () => {
    const service = new UnifiedFoodSearchService();

    const sections = service.getLocalSections({
      query: 'milk',
      personalFoods: [
        food('generic', 'Milk'),
        food('branded', 'Brand milk', { source: 'branded_database' }),
      ],
      usageStats: new Map(),
    });

    expect(sections.map((section) => section.sourceId)).toEqual(['generic-foods', 'branded-foods']);
  });

  it('looks up barcodes locally and returns null when no installed food matches', () => {
    const service = new UnifiedFoodSearchService([
      food('seed', 'Seed cereal', { barcode: '012345678905' }),
    ]);
    const findPersonalFoodByBarcode = jest.fn(() => null);

    expect(service.findByBarcode('012345678905', findPersonalFoodByBarcode)?.id).toBe('seed');
    expect(service.findByBarcode('999', findPersonalFoodByBarcode)).toBeNull();
  });

  it('matches the leading-zero EAN-13 representation returned for UPC-A on iOS', () => {
    const upcFood = food('upc', 'UPC cereal', { barcode: '123456789012' });
    const service = new UnifiedFoodSearchService([upcFood]);
    const findPersonalFoodByBarcode = jest.fn((barcode: string) =>
      barcode === upcFood.barcode ? upcFood : null
    );

    expect(service.findByBarcode('0123456789012', findPersonalFoodByBarcode)).toBe(upcFood);
    expect(findPersonalFoodByBarcode).toHaveBeenNthCalledWith(1, '0123456789012');
    expect(findPersonalFoodByBarcode).toHaveBeenNthCalledWith(2, '123456789012');
  });

  it('matches a zero-prefixed stored EAN-13 barcode from an Android UPC-A scan', () => {
    const service = new UnifiedFoodSearchService([
      food('ean', 'EAN cereal', { barcode: '0123456789012' }),
    ]);

    expect(service.findByBarcode('123456789012', () => null)?.id).toBe('ean');
  });
});
