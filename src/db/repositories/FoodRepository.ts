import { validateFoodNutrition } from '@/utils/foodNutritionValidation';
import type { SQLiteDatabase } from 'expo-sqlite';
import { withDatabaseErrorHandling } from '@/db/errors';
import type { Food, ServingUnit } from '@/types';
import type { FoodUsageStat } from '@/utils/searchRanking';
import { normalizeFoodQuality } from '@/utils/foodQuality';

const HIDDEN_RECENT_FOOD_IDS_KEY = 'hiddenRecentFoodIds';

const SERVING_UNITS: ServingUnit[] = [
  'g',
  'serving',
  'cup',
  'tbsp',
  'tsp',
  'fl_oz',
  'small',
  'medium',
  'large',
];

interface FoodRow {
  id: string;
  name: string;
  calories_per_100g: number;
  protein_per_100g: number;
  carbs_per_100g: number;
  fat_per_100g: number;
  quick_add_protein: number | null;
  quick_add_carbs: number | null;
  quick_add_fat: number | null;
  quality: Food['quality'];
  serving_size_g: number | null;
  serving_quantity: number | null;
  serving_unit: string | null;
  serving_description: string | null;
  serving_weights_g: string | null;
  serving_sizes: string | null;
  barcode: string | null;
  source: string;
  country_code: string | null;
  brand_name: string | null;
  image_url: string | null;
  license: string | null;
  source_updated_at: string | null;
  created_at: string;
}

interface PreferenceRow {
  value: string | null;
}

function normalizeFoodIds(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(value.filter((item): item is string => typeof item === 'string' && item.length > 0)),
  ];
}

function parseFoodIds(value: string | null): string[] {
  if (!value) return [];
  try {
    return normalizeFoodIds(JSON.parse(value));
  } catch {
    return [];
  }
}

function parseServingWeights(value: string | null): Food['servingWeightsG'] {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const weights: Partial<Record<ServingUnit, number>> = {};
    for (const unit of SERVING_UNITS) {
      const weight = (parsed as Partial<Record<ServingUnit, unknown>>)[unit];
      if (typeof weight === 'number' && Number.isFinite(weight) && weight > 0) {
        weights[unit] = weight;
      }
    }
    return Object.keys(weights).length ? weights : null;
  } catch {
    return null;
  }
}

function stringifyServingWeights(weights: Food['servingWeightsG']): string | null {
  if (!weights) return null;
  const validWeights: Partial<Record<ServingUnit, number>> = {};
  for (const unit of SERVING_UNITS) {
    const weight = weights[unit];
    if (typeof weight === 'number' && Number.isFinite(weight) && weight > 0) {
      validWeights[unit] = weight;
    }
  }
  return Object.keys(validWeights).length ? JSON.stringify(validWeights) : null;
}

function parseServingSizes(value: string | null): Food['servingSizes'] {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Food['servingSizes'];
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function rowToFood(row: FoodRow): Food {
  return {
    id: row.id,
    name: row.name,
    caloriesPer100g: row.calories_per_100g,
    proteinPer100g: row.source === 'quick_add' ? row.quick_add_protein : row.protein_per_100g,
    carbsPer100g: row.source === 'quick_add' ? row.quick_add_carbs : row.carbs_per_100g,
    fatPer100g: row.source === 'quick_add' ? row.quick_add_fat : row.fat_per_100g,
    quality: normalizeFoodQuality(row.quality),
    servingSizeG: row.serving_size_g,
    servingQuantity: row.serving_quantity ?? row.serving_size_g,
    servingUnit: (row.serving_unit ?? 'g') as Food['servingUnit'],
    servingDescription: row.serving_description,
    servingWeightsG: parseServingWeights(row.serving_weights_g),
    servingSizes: parseServingSizes(row.serving_sizes),
    barcode: row.barcode,
    source: row.source as Food['source'],
    countryCode: row.country_code ?? null,
    brandName: row.brand_name ?? null,
    imageUrl: row.image_url ?? null,
    license: row.license ?? null,
    sourceUpdatedAt: row.source_updated_at ?? null,
    createdAt: row.created_at,
  };
}

function escapeFtsToken(token: string): string {
  return token.replace(/"/g, '""');
}

function ftsTokenExpression(token: string): string {
  const exactPrefix = `"${escapeFtsToken(token)}"*`;
  if (token.length < 4) return exactPrefix;

  const fuzzyPrefix = `"${escapeFtsToken(token.slice(0, 3))}"*`;
  return `(${exactPrefix} OR ${fuzzyPrefix})`;
}

function foodSearchExpression(query: string): string | null {
  const tokens = query
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);

  if (tokens.length === 0) return null;

  return tokens.map(ftsTokenExpression).join(' AND ');
}

export interface FoodReference {
  kind: 'diary' | 'meal';
  id: string;
  label: string;
  date: string | null;
}

export interface FoodReferenceWindow {
  total: number;
  items: FoodReference[];
}

const REFERENCE_QUERY = `SELECT 'diary' AS kind, id, date || ' · ' || meal_type AS label, date
  FROM diary_entries WHERE food_id = ?
  UNION ALL
  SELECT 'meal' AS kind, id, name AS label, NULL AS date
  FROM meal_combos WHERE id IN (SELECT combo_id FROM meal_combo_items WHERE food_id = ?)`;

export class FoodRepository {
  constructor(private db: SQLiteDatabase) {}

  findReferences(foodId: string, limit = 5): FoodReferenceWindow {
    return withDatabaseErrorHandling('load food references', () => ({
      total:
        this.db.getFirstSync<{ total: number }>(
          `SELECT COUNT(*) AS total FROM (${REFERENCE_QUERY})`,
          [foodId, foodId]
        )?.total ?? 0,
      items: this.db.getAllSync<FoodReference>(
        `SELECT * FROM (${REFERENCE_QUERY}) ORDER BY kind, date DESC, label, id LIMIT ?`,
        [foodId, foodId, limit]
      ),
    }));
  }

  findCustom(limit: number = 40, offset: number = 0): Food[] {
    return withDatabaseErrorHandling('load custom foods', () =>
      this.db
        .getAllSync<FoodRow>(
          "SELECT * FROM foods WHERE source = 'user' ORDER BY name COLLATE NOCASE, id LIMIT ? OFFSET ?",
          [limit, offset]
        )
        .map(rowToFood)
    );
  }

  create(food: Food): void {
    validateFoodNutrition(food);
    withDatabaseErrorHandling('save food', () => {
      this.db.runSync(
        `INSERT INTO foods
        (id, name, calories_per_100g, protein_per_100g, carbs_per_100g,
         fat_per_100g, quick_add_protein, quick_add_carbs, quick_add_fat, quality, serving_size_g, serving_quantity, serving_unit, serving_description,
         serving_weights_g, serving_sizes, barcode, source, country_code, brand_name, image_url, license,
         source_updated_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          food.id,
          food.name,
          food.caloriesPer100g,
          food.proteinPer100g ?? 0,
          food.carbsPer100g ?? 0,
          food.fatPer100g ?? 0,
          food.source === 'quick_add' ? food.proteinPer100g : null,
          food.source === 'quick_add' ? food.carbsPer100g : null,
          food.source === 'quick_add' ? food.fatPer100g : null,
          food.quality ?? null,
          food.servingSizeG,
          food.servingQuantity ?? food.servingSizeG,
          food.servingUnit ?? 'g',
          food.servingDescription ?? null,
          stringifyServingWeights(food.servingWeightsG),
          food.servingSizes?.length ? JSON.stringify(food.servingSizes) : null,
          food.barcode,
          food.source,
          food.countryCode ?? null,
          food.brandName ?? null,
          food.imageUrl ?? null,
          food.license ?? null,
          food.sourceUpdatedAt ?? null,
          food.createdAt,
        ]
      );
    });
  }

  findById(id: string): Food | null {
    return withDatabaseErrorHandling('load food', () => {
      const row = this.db.getFirstSync<FoodRow>('SELECT * FROM foods WHERE id = ?', [id]);
      return row ? rowToFood(row) : null;
    });
  }

  findByBarcode(barcode: string): Food | null {
    return withDatabaseErrorHandling('load food by barcode', () => {
      const code = barcode.replace(/\D/g, '');
      if (!code) return null;

      const row = this.db.getFirstSync<FoodRow>(
        "SELECT * FROM foods WHERE barcode = ? AND source != 'quick_add' LIMIT 1",
        [code]
      );
      return row ? rowToFood(row) : null;
    });
  }

  findByIds(ids: string[]): Food[] {
    return withDatabaseErrorHandling('load foods', () => {
      const uniqueIds = [...new Set(ids.filter(Boolean))];
      if (uniqueIds.length === 0) return [];

      const foods: Food[] = [];
      const chunkSize = 500;
      for (let offset = 0; offset < uniqueIds.length; offset += chunkSize) {
        const chunk = uniqueIds.slice(offset, offset + chunkSize);
        const placeholders = chunk.map(() => '?').join(', ');
        const rows = this.db.getAllSync<FoodRow>(
          `SELECT * FROM foods WHERE id IN (${placeholders})`,
          chunk
        );
        foods.push(...rows.map(rowToFood));
      }

      return foods.sort((a, b) => a.name.localeCompare(b.name));
    });
  }

  findAllPortable(): Food[] {
    return withDatabaseErrorHandling('load portable foods', () => {
      const rows = this.db.getAllSync<FoodRow>(
        "SELECT * FROM foods WHERE source IN ('user', 'quick_add') ORDER BY name ASC"
      );
      return rows.map(rowToFood);
    });
  }

  search(query: string, limit: number = 40, offset: number = 0): Food[] {
    return withDatabaseErrorHandling('search foods', () => {
      const expression = foodSearchExpression(query);
      if (!expression) {
        const rows = this.db.getAllSync<FoodRow>(
          "SELECT * FROM foods WHERE source != 'quick_add' ORDER BY name ASC LIMIT ? OFFSET ?",
          [limit, offset]
        );
        return rows.map(rowToFood);
      }

      const rows = this.db.getAllSync<FoodRow>(
        `SELECT f.*
         FROM foods_fts
         INNER JOIN foods f ON f.rowid = foods_fts.rowid
         WHERE foods_fts MATCH ?
           AND f.source != 'quick_add'
         ORDER BY
           CASE WHEN lower(replace(f.name, ',', '')) = lower(replace(?, ',', '')) THEN 0 ELSE 1 END,
           CASE WHEN f.id IN (
             SELECT food_id
             FROM diary_entries
             GROUP BY food_id
             ORDER BY MAX(created_at) DESC
             LIMIT 20
           ) THEN 0 ELSE 1 END,
           CASE WHEN lower(replace(f.name, ',', '')) LIKE lower(replace(?, ',', '')) THEN 0 ELSE 1 END,
           CASE f.source
             WHEN 'user' THEN 0
             WHEN 'ausnut' THEN 1
             WHEN 'afcd' THEN 1
             WHEN 'usda' THEN 1
             ELSE 2
           END,
           CASE f.quality
             WHEN 'high' THEN 0
             WHEN 'medium' THEN 1
             WHEN 'low' THEN 2
             ELSE 3
           END,
           CASE WHEN trim(COALESCE(f.brand_name, '')) != '' THEN 0 ELSE 1 END,
           bm25(foods_fts),
           f.name ASC
         LIMIT ? OFFSET ?`,
        [expression, query.trim(), `${query.trim()}%`, limit, offset]
      );
      return rows.map(rowToFood);
    });
  }

  update(food: Food): void {
    validateFoodNutrition(food);
    withDatabaseErrorHandling('update food', () => {
      this.db.runSync(
        `UPDATE foods
       SET name=?, calories_per_100g=?, protein_per_100g=?, carbs_per_100g=?,
           fat_per_100g=?, quick_add_protein=?, quick_add_carbs=?, quick_add_fat=?, quality=?, serving_size_g=?, serving_quantity=?, serving_unit=?,
           serving_description=?, serving_weights_g=?, serving_sizes=?, barcode=?, source=?,
           country_code=?, brand_name=?, image_url=?, license=?, source_updated_at=?
       WHERE id=?`,
        [
          food.name,
          food.caloriesPer100g,
          food.proteinPer100g ?? 0,
          food.carbsPer100g ?? 0,
          food.fatPer100g ?? 0,
          food.source === 'quick_add' ? food.proteinPer100g : null,
          food.source === 'quick_add' ? food.carbsPer100g : null,
          food.source === 'quick_add' ? food.fatPer100g : null,
          food.quality ?? null,
          food.servingSizeG,
          food.servingQuantity ?? food.servingSizeG,
          food.servingUnit ?? 'g',
          food.servingDescription ?? null,
          stringifyServingWeights(food.servingWeightsG),
          food.servingSizes?.length ? JSON.stringify(food.servingSizes) : null,
          food.barcode,
          food.source,
          food.countryCode ?? null,
          food.brandName ?? null,
          food.imageUrl ?? null,
          food.license ?? null,
          food.sourceUpdatedAt ?? null,
          food.id,
        ]
      );
    });
  }

  findFrequent(limit: number = 5): Food[] {
    return withDatabaseErrorHandling('load frequent foods', () => {
      const rows = this.db.getAllSync<FoodRow>(
        `SELECT f.*, usage.use_count
       FROM (
         SELECT food_id, COUNT(id) AS use_count
         FROM diary_entries
         GROUP BY food_id
       ) AS usage
       CROSS JOIN foods f ON f.id = usage.food_id
       WHERE f.source != 'quick_add'
       ORDER BY usage.use_count DESC
       LIMIT ?`,
        [limit]
      );
      return rows.map(rowToFood);
    });
  }

  findRecent(limit: number = 5): Food[] {
    return withDatabaseErrorHandling('load recent foods', () => {
      const hiddenFoodIds = this.getHiddenRecentFoodIds();
      const hiddenFilter =
        hiddenFoodIds.length > 0
          ? `AND f.id NOT IN (${hiddenFoodIds.map(() => '?').join(', ')})`
          : '';
      const rows = this.db.getAllSync<FoodRow>(
        `SELECT f.*, usage.last_used
       FROM (
         SELECT food_id, MAX(created_at) AS last_used
         FROM diary_entries
         GROUP BY food_id
       ) AS usage
       CROSS JOIN foods f ON f.id = usage.food_id
       WHERE f.source != 'quick_add'
       ${hiddenFilter}
       ORDER BY usage.last_used DESC
       LIMIT ?`,
        [...hiddenFoodIds, limit]
      );
      return rows.map(rowToFood);
    });
  }

  getHiddenRecentFoodIds(): string[] {
    return withDatabaseErrorHandling('load hidden recent foods', () => {
      const row = this.db.getFirstSync<PreferenceRow>(
        'SELECT value FROM app_preferences WHERE key = ?',
        [HIDDEN_RECENT_FOOD_IDS_KEY]
      );
      return parseFoodIds(row?.value ?? null);
    });
  }

  hideRecentFood(foodId: string): string[] {
    return withDatabaseErrorHandling('hide recent food', () => {
      const hiddenFoodIds = normalizeFoodIds([foodId, ...this.getHiddenRecentFoodIds()]);
      this.db.runSync(
        `INSERT INTO app_preferences (key, value, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET
          value = excluded.value,
          updated_at = excluded.updated_at`,
        [HIDDEN_RECENT_FOOD_IDS_KEY, JSON.stringify(hiddenFoodIds), new Date().toISOString()]
      );
      return hiddenFoodIds;
    });
  }

  getUsageStats(): Map<string, FoodUsageStat> {
    return withDatabaseErrorHandling('load food usage stats', () => {
      const rows = this.db.getAllSync<{ food_id: string; use_count: number; last_used: string }>(
        `SELECT food_id, COUNT(id) as use_count, MAX(created_at) as last_used
       FROM diary_entries
       GROUP BY food_id`
      );
      const map = new Map<string, FoodUsageStat>();
      for (const row of rows) {
        map.set(row.food_id, { useCount: row.use_count, lastUsed: row.last_used ?? null });
      }
      return map;
    });
  }

  getUsageStat(foodId: string): FoodUsageStat | null {
    return withDatabaseErrorHandling('load food usage stat', () => {
      const row = this.db.getFirstSync<{ use_count: number; last_used: string | null }>(
        `SELECT COUNT(id) as use_count, MAX(created_at) as last_used
       FROM diary_entries
       WHERE food_id = ?`,
        [foodId]
      );
      if (!row?.use_count) return null;
      return { useCount: row.use_count, lastUsed: row.last_used ?? null };
    });
  }

  delete(id: string): void {
    withDatabaseErrorHandling('delete food', () => {
      this.db.runSync('DELETE FROM foods WHERE id = ?', [id]);
    });
  }
}
