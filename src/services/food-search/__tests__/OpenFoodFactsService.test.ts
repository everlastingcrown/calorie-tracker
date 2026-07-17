import { OpenFoodFactsService, openFoodFactsProductToFood } from '../OpenFoodFactsService';
import { NetworkSearchError, RateLimitError } from '../SearchErrors';

const mockProduct = {
  code: '737628064502',
  product_name: 'Black Beans',
  brands: 'Sample Brand',
  serving_quantity: 130,
  serving_size: '0.5 cup (130 g)',
  countries_tags: ['en:australia'],
  nutriments: {
    'energy-kcal_100g': 92,
    proteins_100g: 6,
    carbohydrates_100g: 16,
    fat_100g: 0.5,
  },
};

describe('openFoodFactsProductToFood', () => {
  it('maps an Open Food Facts product to Food', () => {
    const food = openFoodFactsProductToFood(mockProduct);

    expect(food).toMatchObject({
      id: 'openfoodfacts-737628064502',
      name: 'Sample Brand - Black Beans',
      caloriesPer100g: 92,
      proteinPer100g: 6,
      carbsPer100g: 16,
      fatPer100g: 0.5,
      servingSizeG: 130,
      servingQuantity: 0.5,
      servingUnit: 'cup',
      servingWeightsG: { cup: 260 },
      servingSizes: [
        {
          grams: 130,
          quantity: 0.5,
          unit: 'cup',
          description: '0.5 cup (130 g)',
          source: 'openfoodfacts',
          quality: 'high',
          confidence: 0.9,
        },
      ],
      barcode: '737628064502',
      source: 'openfoodfacts',
      countryCode: 'AU',
    });
  });

  it('returns null when calories are missing', () => {
    expect(
      openFoodFactsProductToFood({
        ...mockProduct,
        nutriments: {},
      })
    ).toBeNull();
  });

  it('keeps unknown branded serving names as a countable serving option', () => {
    const food = openFoodFactsProductToFood({
      ...mockProduct,
      serving_quantity: 45,
      serving_size: '1 bar (45 g)',
    });

    expect(food).toMatchObject({
      servingSizeG: 45,
      servingQuantity: 1,
      servingUnit: 'serving',
      servingDescription: '1 bar (45 g)',
      servingWeightsG: { serving: 45 },
      servingSizes: [
        expect.objectContaining({
          grams: 45,
          quantity: 1,
          unit: null,
          quality: 'high',
          confidence: 0.9,
        }),
      ],
    });
  });

  it('uses nutrition grade and macro completeness to score serving quality', () => {
    const gradedFood = openFoodFactsProductToFood({
      ...mockProduct,
      nutrition_grade: 'b',
      nutriments: { 'energy-kcal_100g': 92 },
    });
    const partialMacroFood = openFoodFactsProductToFood({
      ...mockProduct,
      nutriments: {
        'energy-kcal_100g': 92,
        proteins_100g: 6,
        carbohydrates_100g: 16,
      },
    });

    expect(gradedFood?.servingSizes?.[0]).toMatchObject({ quality: 'high', confidence: 0.9 });
    expect(partialMacroFood?.servingSizes?.[0]).toMatchObject({
      quality: 'medium',
      confidence: 0.7,
    });
  });
});

describe('OpenFoodFactsService', () => {
  let service: OpenFoodFactsService;
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    service = new OpenFoodFactsService();
    fetchSpy = jest.spyOn(global, 'fetch');
  });

  afterEach(() => {
    jest.useRealTimers();
    fetchSpy.mockRestore();
  });

  it('returns empty array for empty search', async () => {
    await expect(service.search('')).resolves.toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('maps search results', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ products: [mockProduct] }),
    } as Response);

    const results = await service.search('beans');

    expect(results).toHaveLength(1);
    expect(results[0].id).toBe('openfoodfacts-737628064502');
    expect(String(fetchSpy.mock.calls[0][0])).toContain('/cgi/search.pl?');
  });

  it('maps barcode lookup result', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ status: 1, code: '737628064502', product: mockProduct }),
    } as Response);

    const result = await service.findByBarcode('737628064502');

    expect(result?.barcode).toBe('737628064502');
    expect(String(fetchSpy.mock.calls[0][0])).toContain('/api/v2/product/737628064502.json');
  });

  it('returns null when barcode is not found', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ status: 0 }),
    } as Response);

    await expect(service.findByBarcode('000')).resolves.toBeNull();
  });

  it('throws RateLimitError on 429 response', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: false,
      status: 429,
    } as Response);

    await expect(service.search('beans')).rejects.toBeInstanceOf(RateLimitError);
  });

  it('throws NetworkSearchError on network error', async () => {
    fetchSpy.mockRejectedValueOnce(new Error('Network request failed'));

    await expect(service.search('beans')).rejects.toBeInstanceOf(NetworkSearchError);
  });

  it('aborts stalled search requests and throws NetworkSearchError', async () => {
    jest.useFakeTimers();
    fetchSpy.mockImplementationOnce(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
        })
    );

    const promise = service.search('beans');
    jest.advanceTimersByTime(10000);

    await expect(promise).rejects.toBeInstanceOf(NetworkSearchError);
    expect((fetchSpy.mock.calls[0][1] as RequestInit).signal).toBeInstanceOf(AbortSignal);
  });
});
