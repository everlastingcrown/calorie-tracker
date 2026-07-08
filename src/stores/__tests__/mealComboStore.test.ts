import { installMockLocalStorage } from '../testUtils/webStorageTestUtils';
import { addWebMealCombo, clearWebMealCombosForTests } from '../webMealCombos';
import type { MealCombo, MealComboItem } from '@/types';

describe('mealComboStore web persistence', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    installMockLocalStorage();
    globalThis.localStorage.clear();
  });

  it('persists web meal combos and items across store module reloads', () => {
    const combo: MealCombo = {
      id: 'combo-1',
      name: 'Breakfast',
      createdAt: '2026-05-26T00:00:00.000Z',
      updatedAt: '2026-05-26T00:00:00.000Z',
    };
    const items: MealComboItem[] = [
      {
        id: 'item-1',
        comboId: combo.id,
        foodId: 'food-1',
        quantityG: 125,
        servingQuantity: 1,
        servingUnit: 'cup',
        sortOrder: 0,
      },
    ];

    clearWebMealCombosForTests();
    addWebMealCombo(combo, items);

    jest.resetModules();
    const reloaded = require('../webMealCombos') as typeof import('../webMealCombos');

    expect(reloaded.findAllWebMealCombos()).toEqual([combo]);
    expect(reloaded.findAllWebMealComboItems()).toEqual(items);
  });
});
