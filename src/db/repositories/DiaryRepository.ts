import type { SQLiteDatabase } from 'expo-sqlite';
import { withDatabaseErrorHandling } from '@/db/errors';
import type { DiaryEntry } from '@/types';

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

  findAll(): DiaryEntry[] {
    return withDatabaseErrorHandling('load diary history', () => {
      const rows = this.db.getAllSync<DiaryRow>(
        'SELECT * FROM diary_entries ORDER BY date ASC, created_at ASC'
      );
      return rows.map(rowToEntry);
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
      this.db.runSync('DELETE FROM diary_entries WHERE id = ?', [id]);
    });
  }

  deleteAll(): void {
    withDatabaseErrorHandling('delete all diary entries', () => {
      this.db.runSync('DELETE FROM diary_entries');
    });
  }
}
