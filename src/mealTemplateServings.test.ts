import {
  hasValidMealTemplateItemQuantities,
  isValidMealTemplateServingCount,
  scaleMealTemplateItems,
} from './mealTemplateServings';

describe('scaleMealTemplateItems', () => {
  it('scales each template item by the requested serving count', () => {
    expect(
      scaleMealTemplateItems(
        [
          { foodId: 'oats', quantityG: 80 },
          { foodId: 'milk', quantityG: 250 },
        ],
        0.5
      )
    ).toEqual([
      { foodId: 'oats', quantityG: 40 },
      { foodId: 'milk', quantityG: 125 },
    ]);
  });

  it('preserves item metadata while scaling quantity', () => {
    expect(
      scaleMealTemplateItems([{ id: 'item-1', foodId: 'bar', quantityG: 45, sortOrder: 0 }], 2)
    ).toEqual([{ id: 'item-1', foodId: 'bar', quantityG: 90, sortOrder: 0 }]);
  });

  it('validates positive serving counts', () => {
    expect(isValidMealTemplateServingCount('1.5')).toBe(true);
    expect(isValidMealTemplateServingCount('0')).toBe(false);
    expect(isValidMealTemplateServingCount('')).toBe(false);
  });

  it('validates every adjusted item quantity before logging', () => {
    expect(hasValidMealTemplateItemQuantities([{ quantityStr: '1' }, { quantityStr: '0.5' }])).toBe(
      true
    );
    expect(hasValidMealTemplateItemQuantities([{ quantityStr: '1' }, { quantityStr: '0' }])).toBe(
      true
    );
    expect(hasValidMealTemplateItemQuantities([{ quantityStr: '0' }, { quantityStr: '0' }])).toBe(
      false
    );
    expect(hasValidMealTemplateItemQuantities([])).toBe(false);
  });
});
