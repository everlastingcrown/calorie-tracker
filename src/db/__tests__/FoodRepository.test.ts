import type { SQLiteDatabase } from 'expo-sqlite';
import { FoodRepository } from '../repositories/FoodRepository';
import type { Food } from '@/types';

const mockFood: Food = {
  id: 'food-1',
  name: 'Chicken Breast',
  caloriesPer100g: 165,
  proteinPer100g: 31,
  carbsPer100g: 0,
  fatPer100g: 3.6,
  quality: null,
  servingSizeG: 100,
  servingQuantity: 1,
  servingUnit: 'cup',
  servingDescription: '1 cup',
  servingWeightsG: { cup: 100 },
  servingSizes: null,
  barcode: null,
  source: 'user',
  countryCode: null,
  brandName: null,
  imageUrl: null,
  license: null,
  sourceUpdatedAt: null,
  createdAt: '2026-04-08T00:00:00.000Z',
};

const mockDb = {
  execSync: jest.fn(),
  getFirstSync: jest.fn(),
  getAllSync: jest.fn(),
  runSync: jest.fn(),
} as unknown as SQLiteDatabase;

describe('FoodRepository', () => {
  let repo: FoodRepository;

  beforeEach(() => {
    jest.clearAllMocks();
    repo = new FoodRepository(mockDb);
  });

  describe('create', () => {
    it('inserts a food record into the database', () => {
      repo.create(mockFood);
      expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('INSERT INTO foods'), [
        mockFood.id,
        mockFood.name,
        mockFood.caloriesPer100g,
        mockFood.proteinPer100g,
        mockFood.carbsPer100g,
        mockFood.fatPer100g,
        mockFood.quality,
        mockFood.servingSizeG,
        mockFood.servingQuantity,
        mockFood.servingUnit,
        mockFood.servingDescription,
        JSON.stringify(mockFood.servingWeightsG),
        null,
        mockFood.barcode,
        mockFood.source,
        mockFood.countryCode,
        mockFood.brandName,
        mockFood.imageUrl,
        mockFood.license,
        mockFood.sourceUpdatedAt,
        mockFood.createdAt,
      ]);
    });
  });

  describe('findById', () => {
    it('returns null when food is not found', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue(null);
      const result = repo.findById('nonexistent');
      expect(result).toBeNull();
    });

    it('returns a Food object when found', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue({
        id: mockFood.id,
        name: mockFood.name,
        calories_per_100g: mockFood.caloriesPer100g,
        protein_per_100g: mockFood.proteinPer100g,
        carbs_per_100g: mockFood.carbsPer100g,
        fat_per_100g: mockFood.fatPer100g,
        quality: mockFood.quality,
        serving_size_g: mockFood.servingSizeG,
        serving_quantity: mockFood.servingQuantity,
        serving_unit: mockFood.servingUnit,
        serving_description: mockFood.servingDescription,
        serving_weights_g: JSON.stringify(mockFood.servingWeightsG),
        barcode: mockFood.barcode,
        source: mockFood.source,
        country_code: mockFood.countryCode,
        brand_name: mockFood.brandName,
        image_url: mockFood.imageUrl,
        license: mockFood.license,
        source_updated_at: mockFood.sourceUpdatedAt,
        created_at: mockFood.createdAt,
      });
      const result = repo.findById(mockFood.id);
      expect(result).toEqual(mockFood);
    });
  });

  describe('findByBarcode', () => {
    it('loads a library food by its normalized barcode', () => {
      const barcodeFood = { ...mockFood, barcode: '012345678905' };
      (mockDb.getFirstSync as jest.Mock).mockReturnValue({
        id: barcodeFood.id,
        name: barcodeFood.name,
        calories_per_100g: barcodeFood.caloriesPer100g,
        protein_per_100g: barcodeFood.proteinPer100g,
        carbs_per_100g: barcodeFood.carbsPer100g,
        fat_per_100g: barcodeFood.fatPer100g,
        serving_size_g: barcodeFood.servingSizeG,
        serving_quantity: barcodeFood.servingQuantity,
        serving_unit: barcodeFood.servingUnit,
        serving_description: barcodeFood.servingDescription,
        serving_weights_g: JSON.stringify(barcodeFood.servingWeightsG),
        serving_sizes: null,
        barcode: barcodeFood.barcode,
        source: barcodeFood.source,
        country_code: barcodeFood.countryCode,
        brand_name: barcodeFood.brandName,
        image_url: barcodeFood.imageUrl,
        license: barcodeFood.license,
        source_updated_at: barcodeFood.sourceUpdatedAt,
        created_at: barcodeFood.createdAt,
      });

      expect(repo.findByBarcode('0123 4567 8905')).toEqual(barcodeFood);
      expect(mockDb.getFirstSync).toHaveBeenCalledWith(
        expect.stringContaining('WHERE barcode = ?'),
        ['012345678905']
      );
    });

    it('does not query the database for an empty barcode', () => {
      expect(repo.findByBarcode('---')).toBeNull();
      expect(mockDb.getFirstSync).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('returns library food records mapped to Food objects', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([
        {
          id: mockFood.id,
          name: mockFood.name,
          calories_per_100g: mockFood.caloriesPer100g,
          protein_per_100g: mockFood.proteinPer100g,
          carbs_per_100g: mockFood.carbsPer100g,
          fat_per_100g: mockFood.fatPer100g,
          serving_size_g: mockFood.servingSizeG,
          serving_quantity: mockFood.servingQuantity,
          serving_unit: mockFood.servingUnit,
          serving_description: mockFood.servingDescription,
          serving_weights_g: JSON.stringify(mockFood.servingWeightsG),
          barcode: mockFood.barcode,
          source: mockFood.source,
          country_code: mockFood.countryCode,
          brand_name: mockFood.brandName,
          image_url: mockFood.imageUrl,
          license: mockFood.license,
          source_updated_at: mockFood.sourceUpdatedAt,
          created_at: mockFood.createdAt,
        },
      ]);
      const results = repo.findAll();
      expect(mockDb.getAllSync).toHaveBeenCalledWith(
        expect.stringContaining("source != 'quick_add'")
      );
      expect(results).toHaveLength(1);
      expect(results[0]).toEqual(mockFood);
    });
  });

  describe('findByIds', () => {
    it('loads only the requested food rows', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([
        {
          id: mockFood.id,
          name: mockFood.name,
          calories_per_100g: mockFood.caloriesPer100g,
          protein_per_100g: mockFood.proteinPer100g,
          carbs_per_100g: mockFood.carbsPer100g,
          fat_per_100g: mockFood.fatPer100g,
          serving_size_g: mockFood.servingSizeG,
          serving_quantity: mockFood.servingQuantity,
          serving_unit: mockFood.servingUnit,
          serving_description: mockFood.servingDescription,
          serving_weights_g: JSON.stringify(mockFood.servingWeightsG),
          serving_sizes: null,
          barcode: mockFood.barcode,
          source: mockFood.source,
          country_code: mockFood.countryCode,
          brand_name: mockFood.brandName,
          image_url: mockFood.imageUrl,
          license: mockFood.license,
          source_updated_at: mockFood.sourceUpdatedAt,
          created_at: mockFood.createdAt,
        },
      ]);

      const results = repo.findByIds([mockFood.id, mockFood.id]);

      expect(mockDb.getAllSync).toHaveBeenCalledWith('SELECT * FROM foods WHERE id IN (?)', [
        mockFood.id,
      ]);
      expect(results).toEqual([mockFood]);
    });

    it('does not query the database when no ids are requested', () => {
      expect(repo.findByIds([])).toEqual([]);
      expect(mockDb.getAllSync).not.toHaveBeenCalled();
    });
  });

  describe('findAllIncludingQuickAdd', () => {
    it('returns all food records without filtering quick-add foods', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([
        {
          id: mockFood.id,
          name: mockFood.name,
          calories_per_100g: mockFood.caloriesPer100g,
          protein_per_100g: mockFood.proteinPer100g,
          carbs_per_100g: mockFood.carbsPer100g,
          fat_per_100g: mockFood.fatPer100g,
          serving_size_g: mockFood.servingSizeG,
          serving_quantity: mockFood.servingQuantity,
          serving_unit: mockFood.servingUnit,
          serving_description: mockFood.servingDescription,
          serving_weights_g: JSON.stringify(mockFood.servingWeightsG),
          barcode: mockFood.barcode,
          source: mockFood.source,
          country_code: mockFood.countryCode,
          brand_name: mockFood.brandName,
          image_url: mockFood.imageUrl,
          license: mockFood.license,
          source_updated_at: mockFood.sourceUpdatedAt,
          created_at: mockFood.createdAt,
        },
      ]);

      const results = repo.findAllIncludingQuickAdd();

      expect(mockDb.getAllSync).toHaveBeenCalledWith('SELECT * FROM foods ORDER BY name ASC');
      expect(results).toEqual([mockFood]);
    });
  });

  describe('findAllPortable', () => {
    it('queries only user-created and quick-add food records', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([]);

      expect(repo.findAllPortable()).toEqual([]);
      expect(mockDb.getAllSync).toHaveBeenCalledWith(
        "SELECT * FROM foods WHERE source IN ('user', 'quick_add') ORDER BY name ASC"
      );
    });
  });

  describe('search', () => {
    it('searches the FTS index with limit and offset', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([
        {
          id: mockFood.id,
          name: mockFood.name,
          calories_per_100g: mockFood.caloriesPer100g,
          protein_per_100g: mockFood.proteinPer100g,
          carbs_per_100g: mockFood.carbsPer100g,
          fat_per_100g: mockFood.fatPer100g,
          serving_size_g: mockFood.servingSizeG,
          serving_quantity: mockFood.servingQuantity,
          serving_unit: mockFood.servingUnit,
          serving_description: mockFood.servingDescription,
          serving_weights_g: JSON.stringify(mockFood.servingWeightsG),
          barcode: mockFood.barcode,
          source: mockFood.source,
          country_code: mockFood.countryCode,
          brand_name: mockFood.brandName,
          image_url: mockFood.imageUrl,
          license: mockFood.license,
          source_updated_at: mockFood.sourceUpdatedAt,
          created_at: mockFood.createdAt,
        },
      ]);

      const results = repo.search('chicken breast', 20, 40);

      expect(mockDb.getAllSync).toHaveBeenCalledWith(expect.stringContaining('foods_fts'), [
        '("chicken"* OR "chi"*) AND ("breast"* OR "bre"*)',
        'chicken breast',
        'chicken breast%',
        20,
        40,
      ]);
      expect(mockDb.getAllSync).toHaveBeenCalledWith(
        expect.stringContaining("WHEN 'user' THEN 0"),
        expect.any(Array)
      );
      const searchSql = (mockDb.getAllSync as jest.Mock).mock.calls[0][0] as string;
      expect(searchSql).toContain("WHEN 'high' THEN 0");
      expect(searchSql).toContain("trim(COALESCE(f.brand_name, '')) != ''");
      expect(searchSql.indexOf("WHEN 'high' THEN 0")).toBeLessThan(searchSql.indexOf('bm25'));
      expect(searchSql.indexOf("trim(COALESCE(f.brand_name, '')) != ''")).toBeLessThan(
        searchSql.indexOf('bm25')
      );
      expect(mockDb.getAllSync).toHaveBeenCalledWith(
        expect.stringContaining('ORDER BY MAX(created_at) DESC'),
        expect.any(Array)
      );
      expect(mockDb.getAllSync).toHaveBeenCalledWith(
        expect.stringContaining("lower(replace(f.name, ',', ''))"),
        expect.any(Array)
      );
      expect(mockDb.getAllSync).toHaveBeenCalledWith(
        expect.stringContaining('LIMIT 20'),
        expect.any(Array)
      );
      expect(results).toEqual([mockFood]);
    });

    it('returns a paged alphabetical list for blank searches', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([]);

      repo.search('', 10, 20);

      expect(mockDb.getAllSync).toHaveBeenCalledWith(
        expect.stringContaining('LIMIT ? OFFSET ?'),
        [10, 20]
      );
    });

    it('returns distinct search results without merging similar foods', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([
        {
          id: 'banana',
          name: 'Banana',
          calories_per_100g: 89,
          protein_per_100g: 1.1,
          carbs_per_100g: 23,
          fat_per_100g: 0.3,
          serving_size_g: 100,
          serving_quantity: 100,
          serving_unit: 'g',
          serving_description: null,
          serving_weights_g: null,
          barcode: null,
          source: 'user',
          country_code: null,
          brand_name: null,
          image_url: null,
          license: null,
          source_updated_at: null,
          created_at: mockFood.createdAt,
        },
        {
          id: 'banana-raw',
          name: 'Banana - Raw',
          calories_per_100g: 90,
          protein_per_100g: 0,
          carbs_per_100g: 23,
          fat_per_100g: 0.3,
          serving_size_g: 118,
          serving_quantity: 118,
          serving_unit: 'g',
          serving_description: null,
          serving_weights_g: null,
          barcode: null,
          source: 'usda',
          country_code: null,
          brand_name: null,
          image_url: null,
          license: null,
          source_updated_at: null,
          created_at: mockFood.createdAt,
        },
      ]);

      const results = repo.search('banana');

      expect(results).toEqual([
        expect.objectContaining({
          id: 'banana',
        }),
        expect.objectContaining({
          id: 'banana-raw',
        }),
      ]);
    });

    it('processes the maximum Android FTS result window in under 500ms', () => {
      const rows = Array.from({ length: 38 }, (_, index) => ({
        id: `seed-apple-${index}`,
        name: `Apple variety ${index}`,
        calories_per_100g: 52 + index,
        protein_per_100g: 0.3,
        carbs_per_100g: 14,
        fat_per_100g: 0.2,
        serving_size_g: 100,
        serving_quantity: 100,
        serving_unit: 'g',
        serving_description: null,
        serving_weights_g: null,
        barcode: null,
        source: 'usda',
        country_code: 'US',
        brand_name: null,
        image_url: null,
        license: null,
        source_updated_at: null,
        created_at: mockFood.createdAt,
      }));
      rows.push(
        {
          ...rows[0],
          id: 'user-banana',
          name: 'Banana',
          calories_per_100g: 89,
          source: 'user',
          country_code: 'US',
        },
        {
          ...rows[0],
          id: 'seed-banana-raw',
          name: 'Banana - Raw',
          calories_per_100g: 90,
          source: 'usda',
          country_code: 'US',
        }
      );
      (mockDb.getAllSync as jest.Mock).mockReturnValue(rows);

      const startedAt = performance.now();
      const results = repo.search('a');
      const elapsedMs = performance.now() - startedAt;

      expect(elapsedMs).toBeLessThan(500);
      expect(mockDb.getAllSync).toHaveBeenCalledWith(expect.stringContaining('LIMIT ? OFFSET ?'), [
        '"a"*',
        'a',
        'a%',
        40,
        0,
      ]);
      expect(results).toHaveLength(40);
      expect(results).toContainEqual(expect.objectContaining({ id: 'user-banana' }));
      expect(results).toContainEqual(expect.objectContaining({ id: 'seed-banana-raw' }));
    });
  });

  describe('update', () => {
    it('updates a food record by id', () => {
      repo.update(mockFood);
      expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('UPDATE foods'), [
        mockFood.name,
        mockFood.caloriesPer100g,
        mockFood.proteinPer100g,
        mockFood.carbsPer100g,
        mockFood.fatPer100g,
        mockFood.quality,
        mockFood.servingSizeG,
        mockFood.servingQuantity,
        mockFood.servingUnit,
        mockFood.servingDescription,
        JSON.stringify(mockFood.servingWeightsG),
        null,
        mockFood.barcode,
        mockFood.source,
        mockFood.countryCode,
        mockFood.brandName,
        mockFood.imageUrl,
        mockFood.license,
        mockFood.sourceUpdatedAt,
        mockFood.id,
      ]);
    });
  });

  describe('findFrequent', () => {
    it('returns foods ordered by diary use count', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([
        {
          id: mockFood.id,
          name: mockFood.name,
          calories_per_100g: mockFood.caloriesPer100g,
          protein_per_100g: mockFood.proteinPer100g,
          carbs_per_100g: mockFood.carbsPer100g,
          fat_per_100g: mockFood.fatPer100g,
          serving_size_g: mockFood.servingSizeG,
          serving_quantity: mockFood.servingQuantity,
          serving_unit: mockFood.servingUnit,
          serving_description: mockFood.servingDescription,
          serving_weights_g: JSON.stringify(mockFood.servingWeightsG),
          barcode: mockFood.barcode,
          source: mockFood.source,
          country_code: mockFood.countryCode,
          brand_name: mockFood.brandName,
          image_url: mockFood.imageUrl,
          license: mockFood.license,
          source_updated_at: mockFood.sourceUpdatedAt,
          created_at: mockFood.createdAt,
          use_count: 3,
        },
      ]);
      const results = repo.findFrequent(5);
      expect(mockDb.getAllSync).toHaveBeenCalledWith(
        expect.stringContaining('ORDER BY use_count'),
        [5]
      );
      expect(results).toHaveLength(1);
      expect(results[0]).toEqual(mockFood);
    });

    it('uses default limit of 5', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([]);
      repo.findFrequent();
      expect(mockDb.getAllSync).toHaveBeenCalledWith(expect.any(String), [5]);
    });
  });

  describe('findRecent', () => {
    it('returns foods ordered by most recent diary entry', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([
        {
          id: mockFood.id,
          name: mockFood.name,
          calories_per_100g: mockFood.caloriesPer100g,
          protein_per_100g: mockFood.proteinPer100g,
          carbs_per_100g: mockFood.carbsPer100g,
          fat_per_100g: mockFood.fatPer100g,
          serving_size_g: mockFood.servingSizeG,
          serving_quantity: mockFood.servingQuantity,
          serving_unit: mockFood.servingUnit,
          serving_description: mockFood.servingDescription,
          serving_weights_g: JSON.stringify(mockFood.servingWeightsG),
          barcode: mockFood.barcode,
          source: mockFood.source,
          country_code: mockFood.countryCode,
          brand_name: mockFood.brandName,
          image_url: mockFood.imageUrl,
          license: mockFood.license,
          source_updated_at: mockFood.sourceUpdatedAt,
          created_at: mockFood.createdAt,
          last_used: '2026-05-10T12:00:00.000Z',
        },
      ]);
      const results = repo.findRecent(5);
      expect(mockDb.getAllSync).toHaveBeenCalledWith(
        expect.stringContaining('ORDER BY last_used'),
        [5]
      );
      expect(results).toHaveLength(1);
      expect(results[0]).toEqual(mockFood);
    });

    it('uses default limit of 5', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([]);
      repo.findRecent();
      expect(mockDb.getAllSync).toHaveBeenCalledWith(expect.any(String), [5]);
    });

    it('excludes foods hidden from recent results', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue({
        value: JSON.stringify(['hidden-food']),
      });
      (mockDb.getAllSync as jest.Mock).mockReturnValue([]);

      repo.findRecent(5);

      expect(mockDb.getAllSync).toHaveBeenCalledWith(expect.stringContaining('f.id NOT IN (?)'), [
        'hidden-food',
        5,
      ]);
    });
  });

  describe('hideRecentFood', () => {
    it('persists hidden recent food ids in app preferences', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue({
        value: JSON.stringify(['food-2']),
      });

      const hiddenFoodIds = repo.hideRecentFood('food-1');

      expect(hiddenFoodIds).toEqual(['food-1', 'food-2']);
      expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('app_preferences'), [
        'hiddenRecentFoodIds',
        JSON.stringify(['food-1', 'food-2']),
        expect.any(String),
      ]);
    });
  });

  describe('getUsageStats', () => {
    it('returns an empty map when no diary entries exist', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([]);
      const stats = repo.getUsageStats();
      expect(stats.size).toBe(0);
    });

    it('returns a map of food_id -> { useCount, lastUsed }', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([
        { food_id: 'food-1', use_count: 3, last_used: '2026-05-10T12:00:00.000Z' },
        { food_id: 'food-2', use_count: 1, last_used: '2026-04-01T08:00:00.000Z' },
      ]);
      const stats = repo.getUsageStats();
      expect(stats.size).toBe(2);
      expect(stats.get('food-1')).toEqual({ useCount: 3, lastUsed: '2026-05-10T12:00:00.000Z' });
      expect(stats.get('food-2')).toEqual({ useCount: 1, lastUsed: '2026-04-01T08:00:00.000Z' });
    });

    it('queries diary_entries grouped by food_id', () => {
      (mockDb.getAllSync as jest.Mock).mockReturnValue([]);
      repo.getUsageStats();
      expect(mockDb.getAllSync).toHaveBeenCalledWith(expect.stringContaining('GROUP BY food_id'));
    });
  });

  describe('getUsageStat', () => {
    it('returns one food usage stat', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue({
        use_count: 2,
        last_used: '2026-05-10T12:00:00.000Z',
      });

      expect(repo.getUsageStat('food-1')).toEqual({
        useCount: 2,
        lastUsed: '2026-05-10T12:00:00.000Z',
      });
      expect(mockDb.getFirstSync).toHaveBeenCalledWith(
        expect.stringContaining('WHERE food_id = ?'),
        ['food-1']
      );
    });

    it('returns null when the food has no diary entries', () => {
      (mockDb.getFirstSync as jest.Mock).mockReturnValue({ use_count: 0, last_used: null });

      expect(repo.getUsageStat('food-1')).toBeNull();
    });
  });

  describe('delete', () => {
    it('deletes a food record by id', () => {
      repo.delete(mockFood.id);
      expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('DELETE FROM foods'), [
        mockFood.id,
      ]);
    });
  });
});
