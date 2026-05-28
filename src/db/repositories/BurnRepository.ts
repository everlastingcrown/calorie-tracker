import type { SQLiteDatabase } from 'expo-sqlite';
import { withDatabaseErrorHandling } from '@/db/errors';
import type { BurnEntry } from '@/types';

interface BurnRow {
  id: string;
  name: string;
  date: string;
  duration_minutes: number;
  calories_burned: number;
  created_at: string;
}

function rowToEntry(row: BurnRow): BurnEntry {
  return {
    id: row.id,
    name: row.name,
    date: row.date,
    durationMinutes: row.duration_minutes,
    caloriesBurned: row.calories_burned,
    createdAt: row.created_at,
  };
}

export class BurnRepository {
  constructor(private db: SQLiteDatabase) {}

  create(entry: BurnEntry): void {
    withDatabaseErrorHandling('save exercise entry', () => {
      this.db.runSync(
        `INSERT INTO burn_entries
        (id, name, date, duration_minutes, calories_burned, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
        [
          entry.id,
          entry.name,
          entry.date,
          entry.durationMinutes,
          entry.caloriesBurned,
          entry.createdAt,
        ]
      );
    });
  }

  update(entry: BurnEntry): void {
    withDatabaseErrorHandling('update exercise entry', () => {
      this.db.runSync(
        `UPDATE burn_entries
       SET name = ?, date = ?, duration_minutes = ?, calories_burned = ?, created_at = ?
       WHERE id = ?`,
        [
          entry.name,
          entry.date,
          entry.durationMinutes,
          entry.caloriesBurned,
          entry.createdAt,
          entry.id,
        ]
      );
    });
  }

  findAll(): BurnEntry[] {
    return withDatabaseErrorHandling('load exercise history', () => {
      const rows = this.db.getAllSync<BurnRow>(
        'SELECT * FROM burn_entries ORDER BY date ASC, created_at ASC'
      );
      return rows.map(rowToEntry);
    });
  }

  findByDate(date: string): BurnEntry[] {
    return withDatabaseErrorHandling('load exercise entries', () => {
      const rows = this.db.getAllSync<BurnRow>(
        'SELECT * FROM burn_entries WHERE date = ? ORDER BY created_at ASC',
        [date]
      );
      return rows.map(rowToEntry);
    });
  }

  findByDateRange(startDate: string, endDate: string): BurnEntry[] {
    return withDatabaseErrorHandling('load exercise history', () => {
      const rows = this.db.getAllSync<BurnRow>(
        'SELECT * FROM burn_entries WHERE date >= ? AND date <= ? ORDER BY date ASC, created_at ASC',
        [startDate, endDate]
      );
      return rows.map(rowToEntry);
    });
  }

  delete(id: string): void {
    withDatabaseErrorHandling('delete exercise entry', () => {
      this.db.runSync('DELETE FROM burn_entries WHERE id = ?', [id]);
    });
  }
}
