import type { SQLiteDatabase } from 'expo-sqlite';
import { withDatabaseErrorHandling } from '@/db/errors';
import type { Food } from '@/types';
import type { FoodUsageStat } from '@/utils/searchRanking';

interface FoodRow {
  id: string;
  name: string;
  calories_per_100g: number;
  protein_per_100g: number;
  carbs_per_100g: number;
  fat_per_100g: number;
  serving_size_g: number | null;
  serving_quantity: number | null;
  serving_unit: string | null;
  serving_description: string | null;
  barcode: string | null;
  source: string;
  created_at: string;
}

function rowToFood(row: FoodRow): Food {
  return {
    id: row.id,
    name: row.name,
    caloriesPer100g: row.calories_per_100g,
    proteinPer100g: row.protein_per_100g,
    carbsPer100g: row.carbs_per_100g,
    fatPer100g: row.fat_per_100g,
    servingSizeG: row.serving_size_g,
    servingQuantity: row.serving_quantity ?? row.serving_size_g,
    servingUnit: (row.serving_unit ?? 'g') as Food['servingUnit'],
    servingDescription: row.serving_description,
    barcode: row.barcode,
    source: row.source as Food['source'],
    createdAt: row.created_at,
  };
}

export class FoodRepository {
  constructor(private db: SQLiteDatabase) {}

  create(food: Food): void {
    withDatabaseErrorHandling('save food', () => {
      this.db.runSync(
        `INSERT INTO foods
        (id, name, calories_per_100g, protein_per_100g, carbs_per_100g,
         fat_per_100g, serving_size_g, serving_quantity, serving_unit, serving_description,
         barcode, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          food.id,
          food.name,
          food.caloriesPer100g,
          food.proteinPer100g,
          food.carbsPer100g,
          food.fatPer100g,
          food.servingSizeG,
          food.servingQuantity ?? food.servingSizeG,
          food.servingUnit ?? 'g',
          food.servingDescription ?? null,
          food.barcode,
          food.source,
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

  findAll(): Food[] {
    return withDatabaseErrorHandling('load foods', () => {
      const rows = this.db.getAllSync<FoodRow>(
        "SELECT * FROM foods WHERE source != 'quick_add' ORDER BY name ASC"
      );
      return rows.map(rowToFood);
    });
  }

  findAllIncludingQuickAdd(): Food[] {
    return withDatabaseErrorHandling('load foods', () => {
      const rows = this.db.getAllSync<FoodRow>('SELECT * FROM foods ORDER BY name ASC');
      return rows.map(rowToFood);
    });
  }

  update(food: Food): void {
    withDatabaseErrorHandling('update food', () => {
      this.db.runSync(
        `UPDATE foods
       SET name=?, calories_per_100g=?, protein_per_100g=?, carbs_per_100g=?,
           fat_per_100g=?, serving_size_g=?, serving_quantity=?, serving_unit=?,
           serving_description=?, barcode=?, source=?
       WHERE id=?`,
        [
          food.name,
          food.caloriesPer100g,
          food.proteinPer100g,
          food.carbsPer100g,
          food.fatPer100g,
          food.servingSizeG,
          food.servingQuantity ?? food.servingSizeG,
          food.servingUnit ?? 'g',
          food.servingDescription ?? null,
          food.barcode,
          food.source,
          food.id,
        ]
      );
    });
  }

  findFrequent(limit: number = 5): Food[] {
    return withDatabaseErrorHandling('load frequent foods', () => {
      const rows = this.db.getAllSync<FoodRow>(
        `SELECT f.*, COUNT(d.id) as use_count
       FROM foods f
       INNER JOIN diary_entries d ON f.id = d.food_id
       WHERE f.source != 'quick_add'
       GROUP BY f.id
       ORDER BY use_count DESC
       LIMIT ?`,
        [limit]
      );
      return rows.map(rowToFood);
    });
  }

  findRecent(limit: number = 5): Food[] {
    return withDatabaseErrorHandling('load recent foods', () => {
      const rows = this.db.getAllSync<FoodRow>(
        `SELECT f.*, MAX(d.created_at) as last_used
       FROM foods f
       INNER JOIN diary_entries d ON f.id = d.food_id
       WHERE f.source != 'quick_add'
       GROUP BY f.id
       ORDER BY last_used DESC
       LIMIT ?`,
        [limit]
      );
      return rows.map(rowToFood);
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

  delete(id: string): void {
    withDatabaseErrorHandling('delete food', () => {
      this.db.runSync('DELETE FROM foods WHERE id = ?', [id]);
    });
  }
}
