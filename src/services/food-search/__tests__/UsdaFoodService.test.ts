import { RateLimitError, NetworkSearchError } from '../SearchErrors';
import { getStoredUsdaApiKey } from '../UsdaApiKeyStore';
import { UsdaFoodService, usdaFoodToFood } from '../UsdaFoodService';

jest.mock('../UsdaApiKeyStore', () => ({
  getStoredUsdaApiKey: jest.fn(),
}));

const mockFood = {
  fdcId: 123456,
  description: 'CHICKEN BREAST, COOKED',
  servingSize: 85,
  servingSizeUnit: 'g',
  foodNutrients: [
    { nutrientId: 1008, value: 165 },
    { nutrientId: 1003, value: 31 },
    { nutrientId: 1005, value: 0 },
    { nutrientId: 1004, value: 3.6 },
  ],
};

describe('usdaFoodToFood', () => {
  it('maps fdcId to prefixed id', () => {
    expect(usdaFoodToFood(mockFood).id).toBe('usda-123456');
  });

  it('title-cases the description', () => {
    expect(usdaFoodToFood(mockFood).name).toBe('Chicken Breast, Cooked');
  });

  it('maps nutrient values to per-100g fields', () => {
    const food = usdaFoodToFood(mockFood);
    expect(food.caloriesPer100g).toBe(165);
    expect(food.proteinPer100g).toBe(31);
    expect(food.carbsPer100g).toBe(0);
    expect(food.fatPer100g).toBe(3.6);
  });

  it('sets servingSizeG when unit is g', () => {
    expect(usdaFoodToFood(mockFood).servingSizeG).toBe(85);
  });

  it('sets servingSizeG to null when the unit cannot be converted to grams', () => {
    const food = { ...mockFood, servingSizeUnit: 'piece' };
    expect(usdaFoodToFood(food).servingSizeG).toBeNull();
  });

  it('maps USDA household serving text to source serving weights', () => {
    const food = usdaFoodToFood({
      ...mockFood,
      servingSize: 236,
      servingSizeUnit: 'ml',
      householdServingFullText: '1 cup',
    });

    expect(food.servingSizeG).toBe(236);
    expect(food.servingQuantity).toBe(1);
    expect(food.servingUnit).toBe('cup');
    expect(food.servingWeightsG).toEqual({ cup: 236 });
  });

  it('sets servingSizeG to null when servingSize is missing', () => {
    const { servingSize: _s, servingSizeUnit: _u, ...food } = mockFood;
    expect(usdaFoodToFood(food).servingSizeG).toBeNull();
  });

  it('defaults missing nutrients to 0', () => {
    const food = { ...mockFood, foodNutrients: [] };
    const result = usdaFoodToFood(food);
    expect(result.caloriesPer100g).toBe(0);
    expect(result.proteinPer100g).toBe(0);
    expect(result.carbsPer100g).toBe(0);
    expect(result.fatPer100g).toBe(0);
  });

  it('sets source to usda', () => {
    expect(usdaFoodToFood(mockFood).source).toBe('usda');
  });

  it('sets barcode to null', () => {
    expect(usdaFoodToFood(mockFood).barcode).toBeNull();
  });
});

describe('UsdaFoodService', () => {
  let service: UsdaFoodService;
  let fetchSpy: jest.SpyInstance;

  beforeEach(() => {
    service = new UsdaFoodService();
    fetchSpy = jest.spyOn(global, 'fetch');
    (getStoredUsdaApiKey as jest.Mock).mockResolvedValue(null);
  });

  afterEach(() => {
    jest.useRealTimers();
    fetchSpy.mockRestore();
  });

  it('returns empty array for empty query', async () => {
    await expect(service.search('')).resolves.toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns empty array for whitespace-only query', async () => {
    await expect(service.search('   ')).resolves.toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('maps API response to Food array', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ foods: [mockFood] }),
    } as Response);

    const results = await service.search('chicken');
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe('usda-123456');
    expect(results[0].name).toBe('Chicken Breast, Cooked');
  });

  it('uses a stored USDA API key at request time', async () => {
    (getStoredUsdaApiKey as jest.Mock).mockResolvedValueOnce('saved user key');
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ foods: [] }),
    } as Response);

    await service.search('chicken');

    expect(String(fetchSpy.mock.calls[0][0])).toContain('api_key=saved%20user%20key');
  });

  it('returns empty array when API returns no foods', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ foods: [] }),
    } as Response);

    await expect(service.search('xyz123notreal')).resolves.toEqual([]);
  });

  it('returns empty array when foods field is missing', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({}),
    } as Response);

    await expect(service.search('test')).resolves.toEqual([]);
  });

  it('throws RateLimitError on 429 response', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: false,
      status: 429,
    } as Response);

    await expect(service.search('chicken')).rejects.toBeInstanceOf(RateLimitError);
  });

  it('returns empty array on non-200 non-429 response', async () => {
    fetchSpy.mockResolvedValueOnce({
      ok: false,
      status: 500,
    } as Response);

    await expect(service.search('chicken')).resolves.toEqual([]);
  });

  it('throws NetworkSearchError on network error', async () => {
    fetchSpy.mockRejectedValueOnce(new Error('Network request failed'));

    await expect(service.search('chicken')).rejects.toBeInstanceOf(NetworkSearchError);
  });

  it('aborts stalled search requests and throws NetworkSearchError', async () => {
    jest.useFakeTimers();
    fetchSpy.mockImplementationOnce(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('Aborted')));
        })
    );

    const promise = service.search('chicken');
    await Promise.resolve();
    await Promise.resolve();
    jest.advanceTimersByTime(10000);

    await expect(promise).rejects.toBeInstanceOf(NetworkSearchError);
    expect((fetchSpy.mock.calls[0][1] as RequestInit).signal).toBeInstanceOf(AbortSignal);
  });

  it('returns cached results on second call with same query', async () => {
    fetchSpy.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ foods: [mockFood] }),
    } as Response);

    await service.search('chicken');
    await service.search('chicken');

    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('does not use cache for different queries', async () => {
    fetchSpy.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ foods: [] }),
    } as Response);

    await service.search('apple');
    await service.search('banana');

    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('findByBarcode always returns null', async () => {
    await expect(service.findByBarcode('0123456789')).resolves.toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
