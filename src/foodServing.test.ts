import {
  availableServingUnitOptions,
  convertServingQuantityInputForUnit,
  defaultServingQuantityG,
  defaultServingQuantityString,
  foodSearchServing,
  formatServingAmount,
  diaryServingDescription,
  servingCalories,
  servingDescription,
  servingDescriptionQualityLabel,
  foodDataQualityLabel,
  servingQualityLabelForUnit,
  servingQuantityFromGrams,
  servingQuantityToGrams,
} from './foodServing';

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

describe('servingQuantityToGrams', () => {
  it('keeps grams as the canonical quantity', () => {
    expect(servingQuantityToGrams({ foodName: 'Anything', quantity: 42, unit: 'g' })).toBe(42);
  });

  it('uses reference data for common cup and spoon conversions', () => {
    expect(
      servingQuantityToGrams({ foodName: 'All purpose flour', quantity: 1, unit: 'cup' })
    ).toBe(120);
    expect(servingQuantityToGrams({ foodName: 'Butter', quantity: 2, unit: 'tbsp' })).toBe(28);
    expect(servingQuantityToGrams({ foodName: 'Milk', quantity: 3, unit: 'fl_oz' })).toBe(90);
  });

  it('uses produce and meat size references', () => {
    expect(servingQuantityToGrams({ foodName: 'Apple', quantity: 1, unit: 'medium' })).toBe(150);
    expect(servingQuantityToGrams({ foodName: 'Chicken breast', quantity: 1, unit: 'large' })).toBe(
      225
    );
  });

  it('prefers a food-specific serving size for non-gram entries', () => {
    expect(
      servingQuantityToGrams({
        foodName: 'Brand cereal',
        quantity: 2,
        unit: 'cup',
        servingSizeG: 55,
        servingUnit: 'cup',
      })
    ).toBe(110);
  });

  it('does not reuse a stored serving size for a different serving unit', () => {
    expect(
      servingQuantityToGrams({
        foodName: 'Milk',
        quantity: 2,
        unit: 'tbsp',
        servingSizeG: 240,
        servingUnit: 'cup',
      })
    ).toBe(30);
  });

  it('uses source-provided serving weights before generic references', () => {
    expect(
      servingQuantityToGrams({
        foodName: 'Test cereal',
        quantity: 2,
        unit: 'cup',
        servingWeightsG: { cup: 42 },
      })
    ).toBe(84);
  });
});

describe('servingQuantityFromGrams', () => {
  it('converts stored grams back to a source serving quantity', () => {
    expect(
      servingQuantityFromGrams({
        foodName: 'Protein bar',
        quantityG: 67.5,
        unit: 'serving',
        servingSizeG: 45,
        servingUnit: 'serving',
        servingWeightsG: { serving: 45 },
      })
    ).toBe(1.5);
  });

  it('keeps grams unchanged for gram fallback entries', () => {
    expect(
      servingQuantityFromGrams({
        foodName: 'Unknown food',
        quantityG: 80,
        unit: 'g',
      })
    ).toBe(80);
  });
});

describe('convertServingQuantityInputForUnit', () => {
  const proteinBar = {
    name: 'Protein bar',
    servingQuantity: 1,
    servingSizeG: 45,
    servingUnit: 'serving' as const,
    servingWeightsG: { serving: 45 },
  };

  it('proportionally converts quantities for fresh-add unit changes', () => {
    const grams = convertServingQuantityInputForUnit({
      food: proteinBar,
      quantity: '2',
      unit: 'serving',
      nextUnit: 'g',
    });

    expect(grams).toBe('90');
    expect(
      convertServingQuantityInputForUnit({
        food: proteinBar,
        quantity: grams,
        unit: 'g',
        nextUnit: 'serving',
      })
    ).toBe('2');
  });

  it('uses the next unit default when the current input is invalid', () => {
    expect(
      convertServingQuantityInputForUnit({
        food: proteinBar,
        quantity: '',
        unit: 'serving',
        nextUnit: 'g',
      })
    ).toBe('45');
  });
});

describe('availableServingUnitOptions', () => {
  it('allows every unit for user-created foods', () => {
    expect(
      availableServingUnitOptions({ source: 'user', servingUnit: 'g' }).map((o) => o.unit)
    ).toEqual(['g', 'serving', 'cup', 'tbsp', 'tsp', 'fl_oz', 'small', 'medium', 'large']);
  });

  it('limits source foods to grams and source-provided measurements', () => {
    expect(
      availableServingUnitOptions({
        source: 'usda',
        servingUnit: 'cup',
        servingWeightsG: { cup: 236 },
      }).map((o) => o.unit)
    ).toEqual(['cup', 'g']);
  });

  it('labels generic source servings with the branded serving description', () => {
    expect(
      availableServingUnitOptions({
        source: 'branded_database',
        servingUnit: 'serving',
        servingDescription: '1 bar (45 g)',
        servingWeightsG: { serving: 45 },
      })
    ).toEqual([
      {
        key: 'serving',
        unit: 'serving',
        label: '1 bar (45 g)',
        quality: 'source',
        qualityLabel: 'High',
      },
      { key: 'g', unit: 'g', label: 'g', quality: 'weighed', qualityLabel: 'By weight' },
    ]);
  });

  it('keeps distinct source servings and ranks higher-quality descriptions first', () => {
    const options = availableServingUnitOptions({
      source: 'afcd',
      servingSizes: [
        {
          grams: 6.5,
          quantity: 1,
          unit: null,
          description: '1 square',
          quality: 'medium',
          confidence: 0.75,
        },
        {
          grams: 14,
          quantity: 1,
          unit: 'bar',
          description: '1 bar mini',
          quality: 'high',
          confidence: 0.95,
        },
        {
          grams: 50,
          quantity: 1,
          unit: 'bar',
          description: '1 bar regular',
          quality: 'high',
          confidence: 0.95,
        },
      ],
    });

    expect(options.map((option) => option.label)).toEqual([
      '1 bar mini',
      '1 bar regular',
      '1 square',
      'g',
    ]);
    expect(options[0]).toMatchObject({
      gramsPerUnit: 14,
      qualityLabel: 'High',
    });
  });

  it('marks user-created conversion units by their estimated quality', () => {
    expect(
      availableServingUnitOptions({
        source: 'user',
        name: 'Apple',
        servingUnit: 'g',
      }).find((o) => o.unit === 'medium')
    ).toMatchObject({ unit: 'medium', quality: 'estimated', qualityLabel: 'Medium' });
  });
});

describe('serving display helpers', () => {
  it('uses the displayed default serving for food search quick add', () => {
    expect(
      foodSearchServing({
        id: 'oats',
        name: 'Oats',
        caloriesPer100g: 380,
        proteinPer100g: 13,
        carbsPer100g: 68,
        fatPer100g: 7,
        servingSizeG: 80,
        servingQuantity: 1,
        servingUnit: 'cup',
        servingDescription: '1 cup',
        servingWeightsG: { cup: 80 },
        barcode: null,
        source: 'user',
        createdAt: '2026-01-01T00:00:00.000Z',
      })
    ).toEqual({
      description: '1 cup',
      servingQuantity: 1,
      servingUnit: 'cup',
      quantityG: 80,
      qualityLabel: 'High',
      isListed: true,
    });
  });

  it('derives the food search serving from a real selectable source serving', () => {
    expect(
      foodSearchServing({
        id: 'yogurt',
        name: 'Yogurt',
        caloriesPer100g: 100,
        proteinPer100g: 5,
        carbsPer100g: 12,
        fatPer100g: 3,
        servingSizeG: 99,
        servingQuantity: 1,
        servingUnit: 'serving',
        servingDescription: 'a stale serving',
        servingSizes: [
          {
            grams: 150,
            quantity: 2,
            unit: 'bowl',
            description: '2 small bowls',
            quality: 'high',
          },
          {
            grams: 99,
            quantity: 1,
            unit: 'serving',
            description: 'a stale serving',
            quality: 'high',
          },
        ],
        barcode: null,
        source: 'usda',
        createdAt: '2026-01-01T00:00:00.000Z',
      })
    ).toEqual({
      description: '2 small bowls',
      servingQuantity: 2,
      servingUnit: 'serving',
      quantityG: 150,
      qualityLabel: 'High',
      isListed: true,
    });
  });

  it('describes source-authored food quality without guessing a missing value', () => {
    expect(foodDataQualityLabel({ quality: 'high' })).toBe('High');
    expect(foodDataQualityLabel({ quality: 'medium' })).toBe('Medium');
    expect(foodDataQualityLabel({ quality: null })).toBe('Not available');
    expect(foodDataQualityLabel({})).toBe('Not available');
  });

  it('formats diary entries in the selected serving unit when present', () => {
    for (const [unit, singular, plural] of [
      ['cup', 'cup', 'cups'],
      ['tbsp', 'tablespoon', 'tablespoons'],
      ['tsp', 'teaspoon', 'teaspoons'],
      ['g', 'gram', 'grams'],
    ] as const) {
      expect(
        formatServingAmount({ servingQuantity: 1, servingUnit: unit, quantityG: 100, locale: 'en' })
      ).toBe(`1 ${singular}`);
      expect(
        formatServingAmount({
          servingQuantity: 1.5,
          servingUnit: unit,
          quantityG: 150,
          locale: 'en',
        })
      ).toBe(`1.5 ${plural}`);
      expect(
        formatServingAmount({ servingQuantity: 2, servingUnit: unit, quantityG: 200, locale: 'en' })
      ).toBe(`2 ${plural}`);
    }
  });

  it('uses the source serving description for diary entries', () => {
    for (const [description, singular, plural] of [
      ['1 slice', '1x 1 slice', '3x 1 slice'],
      ['1 piece', '1x 1 piece', '3x 1 piece'],
      ['1 slice of bread', '1x 1 slice of bread', '3x 1 slice of bread'],
    ]) {
      const food = { servingDescription: description };
      expect(
        formatServingAmount({
          servingQuantity: 1,
          servingUnit: 'serving',
          quantityG: 50,
          food,
          locale: 'en',
        })
      ).toBe(singular);
      expect(
        formatServingAmount({
          servingQuantity: 3,
          servingUnit: 'serving',
          quantityG: 150,
          food,
          locale: 'en',
        })
      ).toBe(plural);
    }
    expect(
      formatServingAmount({
        servingQuantity: 1.5,
        servingUnit: 'serving',
        quantityG: 360,
        food: { servingDescription: '1 cup (240 g)' },
        locale: 'en',
      })
    ).toBe('1.5x 1 cup (240 g)');
    expect(
      formatServingAmount({
        servingQuantity: 2,
        servingUnit: 'serving',
        quantityG: 100,
        food: { servingDescription: 'large bar' },
        locale: 'en',
      })
    ).toBe('2x large bar');
  });

  it.each([
    ['35g (1 bar)', 1, 35, '1x 35g (1 bar)'],
    ['17 crackers (25g)', 2.2, 55, '2.2x 17 crackers (25g)'],
  ] as const)('preserves the portion description %s', (description, quantity, grams, expected) => {
    expect(
      formatServingAmount({
        servingQuantity: quantity,
        servingUnit: 'serving',
        quantityG: grams,
        food: { servingDescription: description },
      })
    ).toBe(expected);
  });

  it('recovers an alternate source portion instead of using the default description', () => {
    const entry = {
      servingQuantity: 1.5,
      servingUnit: 'serving' as const,
      quantityG: 135,
      food: {
        servingDescription: '1 bar (45 g)',
        servingSizes: [
          { description: '1 bar (45 g)', grams: 45, quantity: 1, unit: 'bar' },
          { description: '2 bars (90 g)', grams: 90, quantity: 1, unit: 'bar' },
        ],
      },
    };
    expect(diaryServingDescription(entry)).toBe('2 bars (90 g)');
    expect(formatServingAmount(entry)).toBe('1.5x 2 bars (90 g)');
    expect(diaryServingDescription({ ...entry, servingUnit: 'g' })).toBeNull();
    expect(diaryServingDescription({ ...entry, servingQuantity: null })).toBeNull();
  });

  it('uses the current locale for serving names and plural rules', () => {
    expect(
      formatServingAmount({
        servingQuantity: 1.5,
        servingUnit: 'cup',
        quantityG: 180,
        locale: 'fr',
      })
    ).toBe('1.5 tasse');
    expect(
      formatServingAmount({
        servingQuantity: 2,
        servingUnit: 'serving',
        quantityG: 80,
        food: { servingDescription: '1 slice' },
        locale: 'fr',
      })
    ).toBe('2x 1 slice');
  });

  it('formats older branded and generic diary entries without Intl.PluralRules', () => {
    const pluralRules = Intl.PluralRules;
    Object.defineProperty(Intl, 'PluralRules', { configurable: true, value: undefined });
    try {
      expect(
        formatServingAmount({
          servingQuantity: 1,
          servingUnit: 'serving',
          quantityG: 45,
          food: { servingDescription: '1 bar (45 g)' },
          locale: 'en',
        })
      ).toBe('1x 1 bar (45 g)');
      expect(
        formatServingAmount({
          servingQuantity: 1.5,
          servingUnit: 'cup',
          quantityG: 135,
          food: { servingDescription: '1 cup (90 g)' },
          locale: 'en',
        })
      ).toBe('1.5 cups');
    } finally {
      Object.defineProperty(Intl, 'PluralRules', { configurable: true, value: pluralRules });
    }
  });

  it('falls back to grams for existing diary entries', () => {
    expect(formatServingAmount({ quantityG: 85 })).toBe('85g');
  });

  it('uses branded serving descriptions when available', () => {
    expect(
      servingDescription({
        servingDescription: '1 bar (45 g)',
        servingQuantity: 45,
        servingUnit: 'g',
        servingSizeG: 45,
      })
    ).toBe('1 bar (45 g)');
  });

  it('calculates serving calories from source-provided units', () => {
    expect(
      servingCalories(
        {
          name: 'Test cereal',
          caloriesPer100g: 400,
          servingSizeG: 50,
          servingUnit: 'cup',
          servingWeightsG: { cup: 50 },
        },
        2,
        'cup'
      )
    ).toBe(400);
  });

  it('describes serving quality for row summaries and selected unit chips', () => {
    const food = {
      name: 'Test cereal',
      servingSizeG: 50,
      servingUnit: 'cup' as const,
      servingWeightsG: { cup: 50 },
    };

    expect(servingDescriptionQualityLabel(food)).toBe('High');
    expect(servingQualityLabelForUnit(food, 'g')).toBe('By weight');
    expect(servingQualityLabelForUnit({ name: 'Chicken breast' }, 'large')).toBe('Medium');
    expect(servingQualityLabelForUnit({ name: 'Mystery food' }, 'cup')).toBe('Low');
  });
});
