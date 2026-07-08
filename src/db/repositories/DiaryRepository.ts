import type { SQLiteDatabase } from 'expo-sqlite';
import { withDatabaseErrorHandling } from '@/db/errors';
import type { DailyNutritionTotal, DateBounds, DiaryEntry } from '@/types';

interface DiaryRow {
  id: string;
  food_id: string;
  date: string;
  meal_type: string;
  quantity_g: number;
  serving_quantity: number | null;
  serving_unit: string | null;
  created_at: string;
}

interface DailyNutritionRow {
  date: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface LastFoodServing {
  quantityG: number;
  servingQuantity: number | null;
  servingUnit: DiaryEntry['servingUnit'];
  mealType: DiaryEntry['mealType'];
}

function rowToEntry(row: DiaryRow): DiaryEntry {
  return {
    id: row.id,
    foodId: row.food_id,
    date: row.date,
    mealType: row.meal_type as DiaryEntry['mealType'],
    quantityG: row.quantity_g,
    servingQuantity: row.serving_quantity,
    servingUnit: row.serving_unit as DiaryEntry['servingUnit'],
    createdAt: row.created_at,
  };
}

function rowToDailyNutritionTotal(row: DailyNutritionRow): DailyNutritionTotal {
  return {
    date: row.date,
    calories: row.calories,
    protein: row.protein,
    carbs: row.carbs,
    fat: row.fat,
  };
}

export class DiaryRepository {
  constructor(private db: SQLiteDatabase) {}

  create(entry: DiaryEntry): void {
    withDatabaseErrorHandling('save diary entry', () => {
      this.db.runSync(
        `INSERT INTO diary_entries
        (id, food_id, date, meal_type, quantity_g, serving_quantity, serving_unit, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          entry.id,
          entry.foodId,
          entry.date,
          entry.mealType,
          entry.quantityG,
          entry.servingQuantity ?? null,
          entry.servingUnit ?? null,
          entry.createdAt,
        ]
      );
    });
  }

  findByDate(date: string): DiaryEntry[] {
    return withDatabaseErrorHandling('load diary entries', () => {
      const rows = this.db.getAllSync<DiaryRow>(
        'SELECT * FROM diary_entries WHERE date = ? ORDER BY created_at ASC',
        [date]
      );
      return rows.map(rowToEntry);
    });
  }

  findByDateRange(startDate: string, endDate: string): DiaryEntry[] {
    return withDatabaseErrorHandling('load diary history', () => {
      const rows = this.db.getAllSync<DiaryRow>(
        'SELECT * FROM diary_entries WHERE date >= ? AND date <= ? ORDER BY date ASC, created_at ASC',
        [startDate, endDate]
      );
      return rows.map(rowToEntry);
    });
  }

  findDailyNutritionByDateRange(startDate: string, endDate: string): DailyNutritionTotal[] {
    return withDatabaseErrorHandling('load diary nutrition history', () => {
      const rows = this.db.getAllSync<DailyNutritionRow>(
        `SELECT
           d.date,
           SUM(ROUND((f.calories_per_100g * d.quantity_g) / 100)) AS calories,
           ROUND(SUM(CASE WHEN f.source = 'quick_add' THEN 0 ELSE (f.protein_per_100g * d.quantity_g) / 100 END), 1) AS protein,
           ROUND(SUM(CASE WHEN f.source = 'quick_add' THEN 0 ELSE (f.carbs_per_100g * d.quantity_g) / 100 END), 1) AS carbs,
           ROUND(SUM(CASE WHEN f.source = 'quick_add' THEN 0 ELSE (f.fat_per_100g * d.quantity_g) / 100 END), 1) AS fat
         FROM diary_entries d
         INNER JOIN foods f ON f.id = d.food_id
         WHERE d.date >= ? AND d.date <= ?
         GROUP BY d.date
         ORDER BY d.date ASC`,
        [startDate, endDate]
      );
      return rows.map(rowToDailyNutritionTotal);
    });
  }

  findDateBounds(): DateBounds | null {
    return withDatabaseErrorHandling('load diary history date bounds', () => {
      const row = this.db.getFirstSync<{ start_date: string | null; end_date: string | null }>(
        'SELECT MIN(date) AS start_date, MAX(date) AS end_date FROM diary_entries'
      );
      if (!row?.start_date || !row.end_date) return null;
      return { startDate: row.start_date, endDate: row.end_date };
    });
  }

  findAll(): DiaryEntry[] {
    return withDatabaseErrorHandling('load diary history', () => {
      const rows = this.db.getAllSync<DiaryRow>(
        'SELECT * FROM diary_entries ORDER BY date ASC, created_at ASC'
      );
      return rows.map(rowToEntry);
    });
  }

  findLastServingForFood(foodId: string): LastFoodServing | null {
    return withDatabaseErrorHandling('load last food serving', () => {
      const row = this.db.getFirstSync<DiaryRow>(
        `SELECT *
         FROM diary_entries
         WHERE food_id = ?
         ORDER BY created_at DESC
         LIMIT 1`,
        [foodId]
      );
      if (!row) return null;
      return {
        quantityG: row.quantity_g,
        servingQuantity: row.serving_quantity,
        servingUnit: row.serving_unit as DiaryEntry['servingUnit'],
        mealType: row.meal_type as DiaryEntry['mealType'],
      };
    });
  }

  update(entry: DiaryEntry): void {
    withDatabaseErrorHandling('update diary entry', () => {
      this.db.runSync(
        `UPDATE diary_entries
         SET food_id = ?, date = ?, meal_type = ?, quantity_g = ?,
             serving_quantity = ?, serving_unit = ?
         WHERE id = ?`,
        [
          entry.foodId,
          entry.date,
          entry.mealType,
          entry.quantityG,
          entry.servingQuantity ?? null,
          entry.servingUnit ?? null,
          entry.id,
        ]
      );
    });
  }

  delete(id: string): void {
    withDatabaseErrorHandling('delete diary entry', () => {
      const entry = this.db.getFirstSync<{ food_id: string }>(
        'SELECT food_id FROM diary_entries WHERE id = ?',
        [id]
      );

      this.db.withTransactionSync(() => {
        this.db.runSync('DELETE FROM diary_entries WHERE id = ?', [id]);

        if (!entry) return;

        this.db.runSync(
          `DELETE FROM foods
           WHERE id = ?
             AND source = 'quick_add'
             AND NOT EXISTS (
               SELECT 1 FROM diary_entries WHERE food_id = ?
             )`,
          [entry.food_id, entry.food_id]
        );
      });
    });
  }

  deleteAll(): void {
    withDatabaseErrorHandling('delete all diary entries', () => {
      this.db.runSync('DELETE FROM diary_entries');
    });
  }
}
