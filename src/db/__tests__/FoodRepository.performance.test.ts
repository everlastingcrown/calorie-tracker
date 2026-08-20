import type { SQLiteDatabase } from 'expo-sqlite';
import { FoodRepository } from '../repositories/FoodRepository';

const { DatabaseSync } = require('node:sqlite');

describe('FoodRepository diary mutation performance', () => {
  jest.setTimeout(15_000);

  it('refreshes recent and frequent foods within budget with 600,000 foods installed', () => {
    const db = new DatabaseSync(':memory:');
    db.exec(`
      CREATE TABLE foods (
        id TEXT PRIMARY KEY NOT NULL,
        name TEXT NOT NULL,
        source TEXT NOT NULL
      );
      CREATE TABLE diary_entries (
        id TEXT PRIMARY KEY NOT NULL,
        food_id TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX idx_diary_food_id_created_at
        ON diary_entries(food_id, created_at);
      CREATE TABLE app_preferences (
        key TEXT PRIMARY KEY NOT NULL,
        value TEXT
      );
      WITH RECURSIVE food_ids(value) AS (
        VALUES(1)
        UNION ALL
        SELECT value + 1 FROM food_ids WHERE value < 600000
      )
      INSERT INTO foods (id, name, source)
      SELECT 'food-' || value, 'Food ' || value, 'branded'
      FROM food_ids;
      INSERT INTO diary_entries (id, food_id, created_at)
      VALUES
        ('entry-1', 'food-1', '2026-08-20T01:00:00.000Z'),
        ('entry-2', 'food-2', '2026-08-20T02:00:00.000Z');
    `);

    const adapter = {
      getAllSync: (sql: string, params: unknown[] = []) => db.prepare(sql).all(...params),
      getFirstSync: (sql: string, params: unknown[] = []) => db.prepare(sql).get(...params),
    } as unknown as SQLiteDatabase;
    const repository = new FoodRepository(adapter);

    const measureRefresh = (mutationSql: string): number => {
      db.exec(mutationSql);
      const startedAt = performance.now();
      repository.getUsageStat('food-1');
      repository.findFrequent();
      repository.findRecent();
      return performance.now() - startedAt;
    };

    const addDurationMs = measureRefresh(`
      INSERT INTO diary_entries (id, food_id, created_at)
      VALUES ('entry-added', 'food-1', '2026-08-20T03:00:00.000Z');
    `);
    const deleteDurationMs = measureRefresh(`DELETE FROM diary_entries WHERE id = 'entry-added';`);

    expect(addDurationMs).toBeLessThan(200);
    expect(deleteDurationMs).toBeLessThan(200);
    expect(repository.findRecent().map((food) => food.id)).toEqual(['food-2', 'food-1']);

    db.close();
  });
});
