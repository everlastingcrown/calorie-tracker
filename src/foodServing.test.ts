import {
  availableServingUnitOptions,
  convertServingQuantityInputForUnit,
  defaultServingQuantityG,
  defaultServingQuantityString,
  formatServingAmount,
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

  it('preserves the edited amount when switching units and back', () => {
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
        qualityLabel: 'Source serving',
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
      qualityLabel: 'High confidence · 95%',
    });
  });

  it('marks user-created conversion units by their estimated quality', () => {
    expect(
      availableServingUnitOptions({
        source: 'user',
        name: 'Apple',
        servingUnit: 'g',
      }).find((o) => o.unit === 'medium')
    ).toMatchObject({ unit: 'medium', quality: 'estimated', qualityLabel: 'Estimated' });
  });
});

describe('serving display helpers', () => {
  it('describes the best available food data quality', () => {
    expect(
      foodDataQualityLabel({
        servingSizes: [
          { grams: 30, quantity: 1, unit: null, description: '1 piece', quality: 'medium' },
          {
            grams: 60,
            quantity: 1,
            unit: null,
            description: '1 serving',
            quality: 'high',
            confidence: 0.9,
          },
        ],
      })
    ).toBe('High · 90% confidence');
    expect(foodDataQualityLabel({ servingSizes: null })).toBeNull();
  });

  it('formats diary entries in the selected serving unit when present', () => {
    expect(formatServingAmount({ servingQuantity: 1.5, servingUnit: 'cup', quantityG: 180 })).toBe(
      '1.5 cup'
    );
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

    expect(servingDescriptionQualityLabel(food)).toBe('Source serving');
    expect(servingQualityLabelForUnit(food, 'g')).toBe('By weight');
    expect(servingQualityLabelForUnit({ name: 'Chicken breast' }, 'large')).toBe('Estimated');
    expect(servingQualityLabelForUnit({ name: 'Mystery food' }, 'cup')).toBe('Default estimate');
  });
});
