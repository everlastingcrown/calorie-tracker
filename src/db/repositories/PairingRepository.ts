import type { SQLiteDatabase } from 'expo-sqlite';
import { withDatabaseErrorHandling } from '@/db/errors';
import type { FoodSuggestion } from '@/types';

interface PairingRow {
  food_id: string;
  co_count: number;
  avg_qty: number;
}

export class PairingRepository {
  constructor(private db: SQLiteDatabase) {}

  /**
   * Returns foods frequently logged alongside foodId in the same meal type.
   * Uses a self-join on diary_entries — no separate pairings table needed.
   * Only returns suggestions with at least minCount co-occurrences.
   */
  getSuggestions(
    foodId: string,
    mealType: string,
    excludeIds: string[] = [],
    minCount = 3,
    limit = 5
  ): FoodSuggestion[] {
    return withDatabaseErrorHandling('load meal suggestions', () => {
      const rows = this.db.getAllSync<PairingRow>(
        `SELECT de2.food_id, COUNT(DISTINCT de1.date) AS co_count, AVG(de2.quantity_g) AS avg_qty
       FROM diary_entries de1
       JOIN diary_entries de2
         ON de1.date = de2.date AND de1.meal_type = de2.meal_type
       WHERE de1.food_id = ?
         AND de2.food_id != ?
         AND de1.meal_type = ?
       GROUP BY de2.food_id
       HAVING co_count >= ?
       ORDER BY co_count DESC
       LIMIT ?`,
        [foodId, foodId, mealType, minCount, limit + excludeIds.length]
      );

      const excludeSet = new Set(excludeIds);
      return rows
        .filter((r) => !excludeSet.has(r.food_id))
        .slice(0, limit)
        .map((r) => ({
          foodId: r.food_id,
          coCount: r.co_count,
          avgQuantityG: Math.round(r.avg_qty),
        }));
    });
  }
}
