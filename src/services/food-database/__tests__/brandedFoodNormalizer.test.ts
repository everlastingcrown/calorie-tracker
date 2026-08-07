import { normalizeBrandedFood } from '../brandedFoodNormalizer';

const validRecord = {
  id: 'off-au-1',
  name: 'Sample Food',
  caloriesPer100g: 100,
  proteinPer100g: 1,
  carbsPer100g: 2,
  fatPer100g: 3,
  servingSizeG: 40,
  servingQuantity: 1,
  servingUnit: 'cup',
  servingDescription: '1 cup',
  servingWeightsG: { cup: 40 },
  servingSizes: [
    {
      grams: 40,
      quantity: 1,
      unit: 'cup',
      description: '1 cup',
      source: 'off_label',
      quality: 'high',
      confidence: 0.9,
    },
  ],
  barcode: '123',
  barcodes: ['123'],
  source: 'openfoodfacts',
  countryCode: null,
  brandName: 'Sample Brand',
  imageUrl: null,
  license: null,
  sourceUpdatedAt: null,
  createdAt: '2026-08-07T00:00:00.000Z',
};

describe('normalizeBrandedFood', () => {
  it('validates and normalizes a valid record to the existing Food shape', () => {
    expect(normalizeBrandedFood(validRecord, { countryCode: 'AU', license: 'ODbL 1.0' })).toEqual({
      ...validRecord,
      quality: null,
      source: 'branded_database',
      countryCode: 'AU',
      license: 'ODbL 1.0',
    });
  });

  it('rejects a record missing a required field', () => {
    const { name: _name, ...withoutName } = validRecord;

    expect(() => normalizeBrandedFood(withoutName, { countryCode: 'AU' })).toThrow();
  });

  it('rejects a malformed nested serving', () => {
    expect(() =>
      normalizeBrandedFood(
        {
          ...validRecord,
          servingSizes: [{ grams: 40, unit: 'cup', description: '1 cup' }],
        },
        { countryCode: 'AU' }
      )
    ).toThrow();
  });

  it('strips unknown fields at both food and nested serving levels', () => {
    const normalized = normalizeBrandedFood(
      {
        ...validRecord,
        unknownFoodField: 'ignored',
        servingSizes: [{ ...validRecord.servingSizes[0], unknownServingField: 'ignored' }],
      },
      { countryCode: 'AU' }
    );

    expect(normalized).not.toHaveProperty('unknownFoodField');
    expect(normalized.servingSizes?.[0]).not.toHaveProperty('unknownServingField');
  });
});
