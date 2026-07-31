import fs from 'fs';
import path from 'path';

function readProjectFile(relativePath: string): string {
  return fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');
}

function extractFoodSchemaColumns(schemaSql: string): Set<string> {
  const match = schemaSql.match(/CREATE TABLE IF NOT EXISTS foods \(([\s\S]*?)\n\s*\);/);
  if (!match) throw new Error('foods schema not found');

  return new Set(
    match[1]
      .split('\n')
      .map((line) => line.trim().match(/^([a-z_]+)\s/)?.[1])
      .filter((column): column is string => Boolean(column))
  );
}

describe('CalorieWidget native SQL', () => {
  it('keeps the native module entrypoint stub present', () => {
    expect(readProjectFile('modules/calorie-widget/index.ts').trim()).toBe('export {};');
  });

  it('runs widget rendering from a background executor', () => {
    const providerSource = readProjectFile(
      'modules/calorie-widget/android/src/main/java/com/calorietracker/widget/CalorieWidgetProvider.kt'
    );

    expect(providerSource).toContain('Executors.newSingleThreadExecutor');
    expect(providerSource).toContain('widgetExecutor.execute');
    expect(providerSource).toContain('updateWidgetAsync(context, appWidgetManager, it)');
  });

  it('reads food columns that exist in the app SQLite schema', () => {
    const schemaSql = readProjectFile('src/db/schema.ts');
    const providerSql = readProjectFile(
      'modules/calorie-widget/android/src/main/java/com/calorietracker/widget/CalorieWidgetProvider.kt'
    );
    const foodColumns = extractFoodSchemaColumns(schemaSql);
    const queriedFoodColumns = [...providerSql.matchAll(/\bf\.([a-z_]+)\b/g)].map(
      ([, column]) => column
    );

    expect(queriedFoodColumns.length).toBeGreaterThan(0);
    expect(queriedFoodColumns.filter((column) => !foodColumns.has(column))).toEqual([]);
  });

  it('matches the diary calorie total by rounding each entry before summing', () => {
    const repositorySource = readProjectFile('src/db/repositories/DiaryRepository.ts');
    const providerSource = readProjectFile(
      'modules/calorie-widget/android/src/main/java/com/calorietracker/widget/CalorieWidgetProvider.kt'
    );

    expect(repositorySource).toContain('SUM(ROUND((f.calories_per_100g * d.quantity_g) / 100))');
    expect(providerSource).toContain('SUM(ROUND(f.calories_per_100g * d.quantity_g / 100.0))');
  });

  it('shows diary intake as the primary count and uses exercise for budget progress', () => {
    const providerSource = readProjectFile(
      'modules/calorie-widget/android/src/main/java/com/calorietracker/widget/CalorieWidgetProvider.kt'
    );

    expect(providerSource).toContain(
      'views.setTextViewText(R.id.widget_calories, "${stats.intake.calories} kcal")'
    );
    expect(providerSource).toContain('it + exerciseAdjustment');
    expect(providerSource).toContain(
      'readBurnCalories(db, today, target?.maintenanceCalories ?: target?.calories)'
    );
    expect(providerSource).toContain('intake.calories.coerceAtLeast(0).toDouble() / it');
    expect(providerSource).toContain('" after exercise"');
    expect(providerSource).not.toContain(
      'views.setTextViewText(R.id.widget_calories, "${stats.netCalories} kcal")'
    );
  });

  it('matches the diary interpolation and rounding for synced total calories', () => {
    const providerSource = readProjectFile(
      'modules/calorie-widget/android/src/main/java/com/calorietracker/widget/CalorieWidgetProvider.kt'
    );

    expect(providerSource).toContain('val rawCalories = cursor.getDouble(0).roundToInt()');
    expect(providerSource).toContain(
      'rawCalories - interpolatedTargetCalories(targetCalories, today, syncedAt)'
    );
    expect(providerSource).toContain(').coerceAtLeast(0)');
    expect(providerSource).toContain(
      'val ratio = ((sync - start).toDouble() / (end - start).toDouble()).coerceIn(0.0, 1.0)'
    );
    expect(providerSource).toContain('add(Calendar.DAY_OF_MONTH, 1)');
    expect(providerSource).toContain('(targetCalories * ratio).roundToInt()');
  });
});
