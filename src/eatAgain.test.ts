import type { DiaryEntry, Food } from './types';
import {
  EAT_AGAIN_GROUP_LIMIT,
  EAT_AGAIN_ITEM_LIMIT,
  handleConfirmEatAgain,
  recentMealGroups,
  selectEatAgainServingOption,
  selectGroupToRepeat,
  toggleEatAgainItemIncluded,
} from './eatAgain';
import { availableServingUnitOptions } from './foodServing';
import { applyAdjustableMealItemQuantityDrafts } from './adjustableMealItems';

function food(
  id: string,
  caloriesPer100g: number,
  name = id,
  servingSizeG: number | null = null,
  servingUnit: Food['servingUnit'] = undefined
): Food {
  return {
    id,
    name,
    caloriesPer100g,
    proteinPer100g: 0,
    carbsPer100g: 0,
    fatPer100g: 0,
    servingSizeG,
    servingQuantity: servingUnit && servingUnit !== 'g' ? 1 : servingSizeG,
    servingUnit,
    barcode: null,
    source: 'user',
    createdAt: '2026-05-01T00:00:00.000Z',
  };
}

function entry(
  id: string,
  date: string,
  mealType: DiaryEntry['mealType'],
  foodId: string,
  quantityG: number
): DiaryEntry {
  return {
    id,
    date,
    mealType,
    foodId,
    quantityG,
    createdAt: `2026-05-01T00:00:0${id.length}.000Z`,
  };
}

describe('recentMealGroups', () => {
  it('collapses repeated foods while preserving the full meal calories and quantities', () => {
    const [group] = recentMealGroups(
      [
        {
          ...entry('first', '2026-05-09', 'breakfast', 'eggs', 50),
          servingQuantity: 1,
          servingUnit: 'serving',
        },
        {
          ...entry('second', '2026-05-09', 'breakfast', 'eggs', 75),
          servingQuantity: 1.5,
          servingUnit: 'serving',
        },
        entry('third', '2026-05-09', 'breakfast', 'rice', 100),
      ],
      new Map([
        ['eggs', food('eggs', 150)],
        ['rice', food('rice', 200)],
      ]),
      '2026-05-10'
    );

    expect(group.entries).toHaveLength(2);
    expect(group.entries[0]).toMatchObject({
      foodId: 'eggs',
      quantityG: 125,
      servingQuantity: 2.5,
      servingUnit: 'serving',
      totalCalories: 188,
    });
    expect(group.totalCalories).toBe(388);
    expect(selectGroupToRepeat(group).items).toHaveLength(2);
  });

  it('uses one shared limit for meal previews', () => {
    expect(EAT_AGAIN_GROUP_LIMIT).toBe(3);
    expect(EAT_AGAIN_ITEM_LIMIT).toBe(5);
  });

  it('excludes the selected date, groups by date and meal type, totals calories, and sorts recent meals', () => {
    const foods = new Map([
      ['eggs', food('eggs', 150)],
      ['rice', food('rice', 200)],
      ['yogurt', food('yogurt', 60)],
    ]);
    const groups = recentMealGroups(
      [
        entry('today', '2026-05-10', 'breakfast', 'eggs', 100),
        entry('dinner', '2026-05-09', 'dinner', 'rice', 50),
        entry('breakfast-a', '2026-05-09', 'breakfast', 'eggs', 100),
        entry('breakfast-b', '2026-05-09', 'breakfast', 'yogurt', 200),
        entry('missing-food', '2026-05-09', 'lunch', 'missing', 100),
        entry('snack', '2026-05-08', 'snack', 'yogurt', 50),
      ],
      foods,
      '2026-05-10'
    );

    expect(groups.map((group) => `${group.date}|${group.mealType}`)).toEqual([
      '2026-05-09|breakfast',
      '2026-05-09|dinner',
      '2026-05-08|snack',
    ]);
    expect(groups[0].entries.map((groupEntry) => groupEntry.id)).toEqual([
      'breakfast-a',
      'breakfast-b',
    ]);
    expect(groups[0].totalCalories).toBe(270);
    expect(groups[0].entries[0].totalCalories).toBe(150);
  });

  it('returns no groups when there is no usable weekly data', () => {
    expect(recentMealGroups([], new Map(), '2026-05-10')).toEqual([]);
    expect(
      recentMealGroups(
        [entry('today', '2026-05-10', 'breakfast', 'eggs', 100)],
        new Map([['eggs', food('eggs', 150)]]),
        '2026-05-10'
      )
    ).toEqual([]);
  });

  it('handles a single previous meal entry', () => {
    const groups = recentMealGroups(
      [entry('one', '2026-05-09', 'lunch', 'rice', 75)],
      new Map([['rice', food('rice', 200)]]),
      '2026-05-10'
    );

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({
      date: '2026-05-09',
      mealType: 'lunch',
      totalCalories: 150,
    });
  });
});

describe('selectGroupToRepeat', () => {
  it('seeds editable items with fallback servings and advances to confirm', () => {
    const [group] = recentMealGroups(
      [
        entry('eggs-entry', '2026-05-09', 'breakfast', 'eggs', 125),
        entry('rice-entry', '2026-05-09', 'breakfast', 'rice', 80),
      ],
      new Map([
        ['eggs', food('eggs', 150)],
        ['rice', food('rice', 200)],
      ]),
      '2026-05-10'
    );

    expect(selectGroupToRepeat(group)).toMatchObject({
      items: [
        { entry: group.entries[0], quantityStr: '100', unit: 'g', servingOptionKey: 'g' },
        { entry: group.entries[1], quantityStr: '100', unit: 'g', servingOptionKey: 'g' },
      ],
      targetMealType: 'breakfast',
      step: 'confirm',
    });
  });

  it('seeds editable items from each food serving size', () => {
    const [group] = recentMealGroups(
      [
        entry('cereal-entry', '2026-05-09', 'breakfast', 'cereal', 100),
        entry('milk-entry', '2026-05-09', 'breakfast', 'milk', 100),
        entry('unknown-entry', '2026-05-09', 'breakfast', 'unknown', 250),
      ],
      new Map([
        ['cereal', food('cereal', 380, 'Cereal', 30)],
        ['milk', food('milk', 60, 'Milk', 244)],
        ['unknown', food('unknown', 100)],
      ]),
      '2026-05-10'
    );

    expect(selectGroupToRepeat(group).items.map((item) => item.quantityStr)).toEqual([
      '30',
      '244',
      '100',
    ]);
  });

  it('seeds editable items from the previous entry serving when present', () => {
    const [group] = recentMealGroups(
      [
        {
          ...entry('bar-entry', '2026-05-09', 'snack', 'bar', 67.5),
          servingQuantity: 1.5,
          servingUnit: 'serving',
        },
      ],
      new Map([['bar', food('bar', 400, 'Protein Bar', 45, 'serving')]]),
      '2026-05-10'
    );

    expect(selectGroupToRepeat(group).items).toMatchObject([
      {
        entry: group.entries[0],
        quantityStr: '1.5',
        unit: 'serving',
        servingOptionKey: 'serving',
      },
    ]);
  });

  it.each([
    [6.06, '6.06'],
    [0.060606, '0.06'],
    [6.060606, '6.06'],
  ])('formats a previous decimal serving of %s as %s', (servingQuantity, expected) => {
    const [group] = recentMealGroups(
      [
        {
          ...entry('tablespoon-entry', '2026-05-09', 'breakfast', 'spread', 85),
          servingQuantity,
          servingUnit: 'tbsp',
        },
      ],
      new Map([['spread', food('spread', 500, 'Spread')]]),
      '2026-05-10'
    );

    expect(selectGroupToRepeat(group).items[0].quantityStr).toBe(expected);
  });

  it('selects exactly one named non-gram serving option', () => {
    const portionFood: Food = {
      ...food('portions', 200, 'Portions'),
      source: 'branded_database',
      servingSizes: [
        { description: '1 small bowl', grams: 30, quantity: 1, unit: 'serving' },
        { description: '1 large bowl', grams: 60, quantity: 1, unit: 'serving' },
      ],
    };
    const [group] = recentMealGroups(
      [
        {
          ...entry('portion-entry', '2026-05-09', 'breakfast', 'portions', 30),
          servingQuantity: 1,
          servingUnit: 'serving',
        },
      ],
      new Map([['portions', portionFood]]),
      '2026-05-10'
    );
    const item = selectGroupToRepeat(group).items[0];
    const options = availableServingUnitOptions(portionFood);

    expect(options.filter((option) => option.key === item.servingOptionKey)).toHaveLength(1);
    expect(options.find((option) => option.key === item.servingOptionKey)?.label).toBe(
      '1 small bowl'
    );

    const changed = selectEatAgainServingOption(item, options[1]);
    expect(changed.servingOptionKey).toBe(options[1].key);
    expect(options.filter((option) => option.key === changed.servingOptionKey)).toHaveLength(1);
    expect(changed.quantityStr).toBe('1');
    expect(changed.gramsPerUnit).toBe(60);
  });

  it('keeps a zero-amount item available to include again', () => {
    const [group] = recentMealGroups(
      [entry('eggs-entry', '2026-05-09', 'breakfast', 'eggs', 100)],
      new Map([['eggs', food('eggs', 150)]]),
      '2026-05-10'
    );
    const item = selectGroupToRepeat(group).items[0];

    const excluded = toggleEatAgainItemIncluded(item);
    expect(excluded).toMatchObject({ entry: item.entry, quantityStr: '0' });
    expect(toggleEatAgainItemIncluded(excluded)).toMatchObject({
      entry: item.entry,
      quantityStr: '100',
    });
  });
});

describe('handleConfirmEatAgain', () => {
  const [group] = recentMealGroups(
    [
      entry('eggs-entry', '2026-05-09', 'breakfast', 'eggs', 125),
      entry('rice-entry', '2026-05-09', 'breakfast', 'rice', 80),
    ],
    new Map([
      ['eggs', food('eggs', 150)],
      ['rice', food('rice', 200)],
    ]),
    '2026-05-10'
  );

  it('applies an in-progress quantity draft before building diary entries', () => {
    const items = selectGroupToRepeat(group).items;
    const draftedItems = applyAdjustableMealItemQuantityDrafts(items, { 0: '42.5' });

    expect(draftedItems.map((item) => item.quantityStr)).toEqual(['42.5', '100']);
    expect(items.map((item) => item.quantityStr)).toEqual(['100', '100']);
  });

  it('creates new diary entries for valid repeated items', () => {
    let nextId = 1;
    const entries = handleConfirmEatAgain({
      items: selectGroupToRepeat(group).items.map((item, index) => ({
        ...item,
        quantityStr: index === 0 ? '130.5' : '80',
      })),
      selectedDate: '2026-05-10',
      targetMealType: 'lunch',
      now: '2026-05-10T12:00:00.000Z',
      generateId: () => `new-${nextId++}`,
    });

    expect(entries).toEqual([
      {
        id: 'new-1',
        foodId: 'eggs',
        date: '2026-05-10',
        mealType: 'lunch',
        quantityG: 130.5,
        servingQuantity: 130.5,
        servingUnit: 'g',
        createdAt: '2026-05-10T12:00:00.000Z',
      },
      {
        id: 'new-2',
        foodId: 'rice',
        date: '2026-05-10',
        mealType: 'lunch',
        quantityG: 80,
        servingQuantity: 80,
        servingUnit: 'g',
        createdAt: '2026-05-10T12:00:00.000Z',
      },
    ]);
  });

  it('converts serving counts to grams for repeated meals', () => {
    const [servingGroup] = recentMealGroups(
      [
        {
          ...entry('bar-entry', '2026-05-09', 'snack', 'bar', 45),
          servingQuantity: 1,
          servingUnit: 'serving',
        },
      ],
      new Map([['bar', food('bar', 400, 'Protein Bar', 45, 'serving')]]),
      '2026-05-10'
    );

    const [repeatedEntry] = handleConfirmEatAgain({
      items: selectGroupToRepeat(servingGroup).items.map((item) => ({
        ...item,
        quantityStr: '1.5',
      })),
      selectedDate: '2026-05-10',
      targetMealType: 'snack',
      now: '2026-05-10T12:00:00.000Z',
      generateId: () => 'new-serving',
    });

    expect(repeatedEntry).toMatchObject({
      foodId: 'bar',
      quantityG: 67.5,
      servingQuantity: 1.5,
      servingUnit: 'serving',
    });
  });

  it('saves the displayed decimal serving without corrupting its value', () => {
    const [servingGroup] = recentMealGroups(
      [
        {
          ...entry('spread-entry', '2026-05-09', 'snack', 'spread', 85),
          servingQuantity: 6.06,
          servingUnit: 'tbsp',
        },
      ],
      new Map([['spread', food('spread', 500, 'Spread')]]),
      '2026-05-10'
    );
    const selection = selectGroupToRepeat(servingGroup);

    const [repeatedEntry] = handleConfirmEatAgain({
      items: selection.items,
      selectedDate: '2026-05-10',
      targetMealType: 'snack',
      now: '2026-05-10T12:00:00.000Z',
      generateId: () => 'new-spread',
    });

    expect(selection.items[0].quantityStr).toBe('6.06');
    expect(repeatedEntry.servingQuantity).toBe(6.06);
  });

  it('returns no entries when every quantity is invalid or zero', () => {
    const generateId = jest.fn();

    expect(
      handleConfirmEatAgain({
        items: selectGroupToRepeat(group).items.map((item, index) => ({
          ...item,
          quantityStr: index === 0 ? '0' : 'not-a-number',
        })),
        selectedDate: '2026-05-10',
        targetMealType: 'dinner',
        now: '2026-05-10T12:00:00.000Z',
        generateId,
      })
    ).toEqual([]);
    expect(generateId).not.toHaveBeenCalled();
  });
});
