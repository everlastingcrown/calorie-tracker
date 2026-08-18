import {
  adjustableMealItemFromFood,
  adjustableMealItemToGrams,
  convertAdjustableMealItemUnit,
  toggleAdjustableMealItemIncluded,
} from './adjustableMealItems';
import { availableServingUnitOptions } from './foodServing';
import type { Food } from './types';

const food: Food = {
  id: 'oats',
  name: 'Oats',
  caloriesPer100g: 380,
  proteinPer100g: 13,
  carbsPer100g: 68,
  fatPer100g: 7,
  servingSizeG: 240,
  servingQuantity: 1,
  servingUnit: 'cup',
  servingWeightsG: { cup: 240 },
  barcode: null,
  source: 'user',
  createdAt: '2026-08-18T00:00:00.000Z',
};

describe('toggleAdjustableMealItemIncluded', () => {
  it('restores the quantity and unit saved on the meal item', () => {
    const savedItem = adjustableMealItemFromFood(food, 120, 'g', 120);
    const cupOption = availableServingUnitOptions(food).find((option) => option.unit === 'cup');
    expect(cupOption).toBeDefined();

    const editedItem = convertAdjustableMealItemUnit(savedItem, cupOption!);
    const removedItem = toggleAdjustableMealItemIncluded(editedItem);
    const restoredItem = toggleAdjustableMealItemIncluded(removedItem);

    expect(restoredItem).toMatchObject({
      quantityStr: '120',
      unit: 'g',
      servingOptionKey: 'g',
    });
    expect(adjustableMealItemToGrams(restoredItem)).toBe(120);
  });

  it('uses the food default when the item has no saved serving', () => {
    const newItem = adjustableMealItemFromFood(food);
    const restoredItem = toggleAdjustableMealItemIncluded(
      toggleAdjustableMealItemIncluded(newItem)
    );

    expect(restoredItem).toMatchObject({
      quantityStr: '1',
      unit: 'cup',
      servingOptionKey: 'cup',
    });
    expect(adjustableMealItemToGrams(restoredItem)).toBe(240);
  });
});

describe('convertAdjustableMealItemUnit', () => {
  it('preserves the entered serving quantity and uses the selected serving weight', () => {
    const portionFood: Food = {
      ...food,
      source: 'branded_database',
      servingSizeG: 40,
      servingUnit: 'serving',
      servingWeightsG: { serving: 40 },
      servingSizes: [
        { description: '1 slice', grams: 40, quantity: 1, unit: 'serving' },
        { description: '2 slices', grams: 80, quantity: 1, unit: 'serving' },
      ],
    };
    const item = adjustableMealItemFromFood(portionFood, 40, 'serving', 1);
    const twoSlices = availableServingUnitOptions(portionFood).find(
      (option) => option.gramsPerUnit === 80
    );

    expect(twoSlices).toBeDefined();
    const changed = convertAdjustableMealItemUnit({ ...item, quantityStr: '1.5' }, twoSlices!);

    expect(changed).toMatchObject({
      quantityStr: '1.5',
      unit: 'serving',
      servingOptionKey: twoSlices!.key,
      gramsPerUnit: 80,
    });
    expect(adjustableMealItemToGrams(changed)).toBe(120);
  });
});
