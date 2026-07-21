import type { SQLiteDatabase } from 'expo-sqlite';
import { bundledFoodSeed } from '@/data/foodSeed';
import type { Food } from '@/types';

const FOOD_SEED_SCHEMA_VERSION_KEY = 'foods_seed_schema_version';

function stringifyServingWeights(weights: Food['servingWeightsG']): string | null {
  return weights ? JSON.stringify(weights) : null;
}

export function seedBundledFoods(db: SQLiteDatabase, schemaVersion: number): void {
  replaceBundledFoods(db, String(schemaVersion), bundledFoodSeed);
}

export function replaceBundledFoods(db: SQLiteDatabase, seedVersion: string, foods: Food[]): void {
  const previousSeedVersion = db.getFirstSync<{ value: string }>(
    'SELECT value FROM app_preferences WHERE key = ?',
    [FOOD_SEED_SCHEMA_VERSION_KEY]
  );

  if (previousSeedVersion?.value === seedVersion) return;

  const seededAt = new Date().toISOString();

  db.withTransactionSync(() => {
    db.execSync(
      `CREATE TEMP TABLE IF NOT EXISTS next_bundled_food_ids (
        id TEXT PRIMARY KEY NOT NULL
      );
      DELETE FROM next_bundled_food_ids;`
    );

    for (const food of foods) {
      db.runSync('INSERT INTO next_bundled_food_ids (id) VALUES (?)', [food.id]);
      db.runSync(
        `INSERT INTO foods
          (id, name, calories_per_100g, protein_per_100g, carbs_per_100g,
           fat_per_100g, quality, serving_size_g, serving_quantity, serving_unit, serving_description,
           serving_weights_g, serving_sizes, barcode, source, country_code, brand_name, image_url, license,
           source_updated_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name=excluded.name,
           calories_per_100g=excluded.calories_per_100g,
           protein_per_100g=excluded.protein_per_100g,
           carbs_per_100g=excluded.carbs_per_100g,
           fat_per_100g=excluded.fat_per_100g,
           quality=excluded.quality,
           serving_size_g=excluded.serving_size_g,
           serving_quantity=excluded.serving_quantity,
           serving_unit=excluded.serving_unit,
           serving_description=excluded.serving_description,
           serving_weights_g=excluded.serving_weights_g,
           serving_sizes=excluded.serving_sizes,
           barcode=excluded.barcode,
           source=excluded.source,
           country_code=excluded.country_code,
           brand_name=excluded.brand_name,
           image_url=excluded.image_url,
           license=excluded.license,
           source_updated_at=excluded.source_updated_at`,
        [
          food.id,
          food.name,
          food.caloriesPer100g,
          food.proteinPer100g,
          food.carbsPer100g,
          food.fatPer100g,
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
    }

    // Keep removed seed rows that are referenced by diary entries or meal combos. This preserves
    // user history while allowing unreferenced rows from the previous release to be cleaned up.
    db.runSync(`DELETE FROM foods
      WHERE source IN ('usda', 'afcd', 'ausnut')
        AND NOT EXISTS (SELECT 1 FROM next_bundled_food_ids next WHERE next.id = foods.id)
        AND NOT EXISTS (SELECT 1 FROM diary_entries diary WHERE diary.food_id = foods.id)
        AND NOT EXISTS (SELECT 1 FROM meal_combo_items item WHERE item.food_id = foods.id)`);

    db.runSync(
      `INSERT INTO app_preferences (key, value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         value=excluded.value,
         updated_at=excluded.updated_at`,
      [FOOD_SEED_SCHEMA_VERSION_KEY, seedVersion, seededAt]
    );
  });
}
