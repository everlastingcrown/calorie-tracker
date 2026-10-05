import type { SQLiteDatabase } from 'expo-sqlite';
import type { Food } from '@/types';
import { FoodRepository } from '@/db/repositories/FoodRepository';
import { ExportService } from '@/services/export/ExportService';
import { ImportService } from '@/services/import/ImportService';
import { parseMacroInput } from '@/utils/foodNutritionValidation';

it.each([
  ['', '0', ''],
  ['12.5', '20', '3.25'],
])('round-trips newly created food macros %j', (protein, carbs, fat) => {
  let rows: Record<string, unknown>[] = [];
  const db = {
    runSync: jest.fn((sql: string, values: unknown[] = []) => {
      if (sql.startsWith('INSERT INTO foods')) {
        const columns = sql
          .slice(sql.indexOf('(') + 1, sql.indexOf(')'))
          .split(',')
          .map((column) => column.trim());
        rows.push(Object.fromEntries(columns.map((column, index) => [column, values[index]])));
      } else if (sql.startsWith('DELETE FROM foods')) rows = [];
    }),
    getAllSync: jest.fn((sql: string) => (/FROM foods\b/.test(sql) ? rows : [])),
    getFirstSync: jest.fn(() => null),
    withTransactionSync: (fn: () => void) => fn(),
  } as unknown as SQLiteDatabase;
  const food: Food = {
    id: 'new-food',
    name: 'New food',
    caloriesPer100g: 200,
    proteinPer100g: parseMacroInput(protein) as number,
    carbsPer100g: parseMacroInput(carbs) as number,
    fatPer100g: parseMacroInput(fat) as number,
    servingSizeG: 100,
    servingQuantity: 100,
    servingUnit: 'g',
    barcode: null,
    source: 'user',
    createdAt: '2026-10-05T00:00:00.000Z',
  };
  new FoodRepository(db).create(food);
  const exporter = new ExportService(db);
  const backup = exporter.exportAsJson();
  const importer = new ImportService(db);
  expect(importer.importData(importer.parse(backup), 'overwrite').foodsImported).toBe(1);
  expect(exporter.exportData().foods).toEqual(JSON.parse(backup).foods);
  expect(exporter.exportData().foods[0]).toMatchObject(food);
});
