import type { SQLiteDatabase } from 'expo-sqlite';
import { bundledFoodSeed } from '@/data/foodSeed';
import type { Food } from '@/types';

const FOOD_SEED_SCHEMA_VERSION_KEY = 'foods_seed_schema_version';

function stringifyServingWeights(weights: Food['servingWeightsG']): string | null {
  return weights ? JSON.stringify(weights) : null;
}

export function seedBundledFoods(db: SQLiteDatabase, schemaVersion: number): void {
  const previousSeedVersion = db.getFirstSync<{ value: string }>(
    'SELECT value FROM app_preferences WHERE key = ?',
    [FOOD_SEED_SCHEMA_VERSION_KEY]
  );

  if (previousSeedVersion?.value === String(schemaVersion)) return;

  const seededAt = new Date().toISOString();

  db.withTransactionSync(() => {
    for (const food of bundledFoodSeed) {
      db.runSync(
        `INSERT INTO foods
          (id, name, calories_per_100g, protein_per_100g, carbs_per_100g,
           fat_per_100g, serving_size_g, serving_quantity, serving_unit, serving_description,
           serving_weights_g, serving_sizes, barcode, source, country_code, brand_name, image_url, license,
           source_updated_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name=excluded.name,
           calories_per_100g=excluded.calories_per_100g,
           protein_per_100g=excluded.protein_per_100g,
           carbs_per_100g=excluded.carbs_per_100g,
           fat_per_100g=excluded.fat_per_100g,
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

    db.runSync(
      `INSERT INTO app_preferences (key, value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         value=excluded.value,
         updated_at=excluded.updated_at`,
      [FOOD_SEED_SCHEMA_VERSION_KEY, String(schemaVersion), seededAt]
    );
  });
}
