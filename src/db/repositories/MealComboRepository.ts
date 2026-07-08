import type { SQLiteDatabase } from 'expo-sqlite';
import { withDatabaseErrorHandling } from '@/db/errors';
import type { MealCombo, MealComboItem, ServingUnit } from '@/types';

interface MealComboRow {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
}

interface MealComboItemRow {
  id: string;
  combo_id: string;
  food_id: string;
  quantity_g: number;
  serving_quantity: number | null;
  serving_unit: ServingUnit | null;
  sort_order: number;
}

function rowToCombo(row: MealComboRow): MealCombo {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToItem(row: MealComboItemRow): MealComboItem {
  return {
    id: row.id,
    comboId: row.combo_id,
    foodId: row.food_id,
    quantityG: row.quantity_g,
    servingQuantity: row.serving_quantity,
    servingUnit: row.serving_unit,
    sortOrder: row.sort_order,
  };
}

export class MealComboRepository {
  constructor(private db: SQLiteDatabase) {}

  findAll(): MealCombo[] {
    return withDatabaseErrorHandling('load saved meals', () => {
      const rows = this.db.getAllSync<MealComboRow>('SELECT * FROM meal_combos ORDER BY name ASC');
      return rows.map(rowToCombo);
    });
  }

  findById(id: string): MealCombo | null {
    return withDatabaseErrorHandling('load saved meal', () => {
      const row = this.db.getFirstSync<MealComboRow>('SELECT * FROM meal_combos WHERE id = ?', [
        id,
      ]);
      return row ? rowToCombo(row) : null;
    });
  }

  create(combo: MealCombo): void {
    withDatabaseErrorHandling('save saved meal', () => {
      this.db.runSync(
        `INSERT INTO meal_combos (id, name, created_at, updated_at) VALUES (?, ?, ?, ?)`,
        [combo.id, combo.name, combo.createdAt, combo.updatedAt]
      );
    });
  }

  update(id: string, name: string, updatedAt: string): void {
    withDatabaseErrorHandling('update saved meal', () => {
      this.db.runSync('UPDATE meal_combos SET name = ?, updated_at = ? WHERE id = ?', [
        name,
        updatedAt,
        id,
      ]);
    });
  }

  delete(id: string): void {
    withDatabaseErrorHandling('delete saved meal', () => {
      this.db.withTransactionSync(() => {
        this.db.runSync('DELETE FROM meal_combo_items WHERE combo_id = ?', [id]);
        this.db.runSync('DELETE FROM meal_combos WHERE id = ?', [id]);
      });
    });
  }

  findAllItems(): MealComboItem[] {
    return withDatabaseErrorHandling('load saved meal items', () => {
      const rows = this.db.getAllSync<MealComboItemRow>(
        'SELECT * FROM meal_combo_items ORDER BY combo_id ASC, sort_order ASC'
      );
      return rows.map(rowToItem);
    });
  }

  findItemsByComboId(comboId: string): MealComboItem[] {
    return withDatabaseErrorHandling('load saved meal items', () => {
      const rows = this.db.getAllSync<MealComboItemRow>(
        'SELECT * FROM meal_combo_items WHERE combo_id = ? ORDER BY sort_order ASC',
        [comboId]
      );
      return rows.map(rowToItem);
    });
  }

  addItem(item: MealComboItem): void {
    withDatabaseErrorHandling('save saved meal item', () => {
      this.db.runSync(
        `INSERT INTO meal_combo_items
          (id, combo_id, food_id, quantity_g, serving_quantity, serving_unit, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          item.id,
          item.comboId,
          item.foodId,
          item.quantityG,
          item.servingQuantity ?? null,
          item.servingUnit ?? null,
          item.sortOrder,
        ]
      );
    });
  }

  deleteItemsByComboId(comboId: string): void {
    withDatabaseErrorHandling('delete saved meal items', () => {
      this.db.runSync('DELETE FROM meal_combo_items WHERE combo_id = ?', [comboId]);
    });
  }

  replaceItems(comboId: string, items: Omit<MealComboItem, 'comboId'>[]): void {
    withDatabaseErrorHandling('update saved meal items', () => {
      this.db.withTransactionSync(() => {
        this.db.runSync('DELETE FROM meal_combo_items WHERE combo_id = ?', [comboId]);
        for (const item of items) {
          this.db.runSync(
            `INSERT INTO meal_combo_items
              (id, combo_id, food_id, quantity_g, serving_quantity, serving_unit, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              item.id,
              comboId,
              item.foodId,
              item.quantityG,
              item.servingQuantity ?? null,
              item.servingUnit ?? null,
              item.sortOrder,
            ]
          );
        }
      });
    });
  }
}
