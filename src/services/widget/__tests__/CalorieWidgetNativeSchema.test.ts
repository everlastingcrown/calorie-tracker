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

  it('shows only the diary current and exercise-adjusted target values', () => {
    const providerSource = readProjectFile(
      'modules/calorie-widget/android/src/main/java/com/calorietracker/widget/CalorieWidgetProvider.kt'
    );
    const layout = readProjectFile(
      'modules/calorie-widget/android/src/main/res/layout/calorie_widget.xml'
    );

    expect(providerSource).toContain(
      'views.setTextViewText(R.id.widget_calories, stats.intakeCalories.toString())'
    );
    expect(providerSource).toContain('it + burnCalories.coerceAtLeast(-1000)');
    expect(providerSource).toContain('startsWith("synced_")');
    expect(providerSource).toContain('abs(entry.calories)');
    expect(providerSource).toContain('target?.goalExcludedCalories,');
    expect(providerSource).toContain('hasSyncedTotalCalories(db, today)');
    expect(layout).toContain('android:id="@+id/widget_calories"');
    expect(layout).toContain('android:id="@+id/widget_target"');
    expect(layout).not.toContain('widget_status');
    expect(layout).not.toContain('widget_macros');
    expect(layout).toContain('@layout/calorie_widget_actions');
  });

  it('matches the diary interpolation and rounding for synced total calories', () => {
    const providerSource = readProjectFile(
      'modules/calorie-widget/android/src/main/java/com/calorietracker/widget/CalorieWidgetProvider.kt'
    );

    expect(providerSource).toContain('calories = cursor.getDouble(0).roundToInt()');
    expect(providerSource).toContain('val offset = calories - interpolatedTargetCalories(');
    expect(providerSource).toContain(
      'if ((offset > 0 && increase) || (offset < 0 && reduce)) offset else 0'
    );
    expect(providerSource).toContain(
      'val ratio = ((sync - start).toDouble() / (end - start).toDouble()).coerceIn(0.0, 1.0)'
    );
    expect(providerSource).toContain('add(Calendar.DAY_OF_MONTH, 1)');
    expect(providerSource).toContain('(targetCalories * ratio).roundToInt()');
  });

  it('does not double count an active-calorie child of a synced provider total', () => {
    const providerSource = readProjectFile(
      'modules/calorie-widget/android/src/main/java/com/calorietracker/widget/CalorieWidgetProvider.kt'
    );

    expect(providerSource).toContain('entry.isSyncedActiveChildOf(entries)');
    expect(providerSource).toContain('sourceType != "synced_active_calories"');
    expect(providerSource).toContain('candidate.sourceType == "synced_total_calories"');
    expect(providerSource).toContain('candidate.sourceName.trim().equals(sourceName.trim()');
  });

  it('uses the diary bar colors and treatments for under and over target', () => {
    const colors = readProjectFile('modules/calorie-widget/android/src/main/res/values/colors.xml');
    const progressLayout = readProjectFile(
      'modules/calorie-widget/android/src/main/res/layout/calorie_widget_progress.xml'
    );
    const providerSource = readProjectFile(
      'modules/calorie-widget/android/src/main/java/com/calorietracker/widget/CalorieWidgetProvider.kt'
    );

    expect(colors).toContain('<color name="widget_within_target">#10B981</color>');
    expect(colors).toContain('<color name="widget_under_target">#E5E7EB</color>');
    expect(colors).toContain('<color name="widget_over_target">#818CF8</color>');
    expect(progressLayout).toContain('@string/widget_hatch_texture');
    expect(progressLayout).toContain('android:id="@+id/widget_progress_under"');
    expect(progressLayout).toContain('android:id="@+id/widget_progress_over"');
    expect(providerSource).toContain('val barMaximum: Int = if (isOverTarget) intakeCalories');
    expect(providerSource).toContain('val barProgress: Int = if (isOverTarget) adjustedTarget');
  });

  it('switches between aligned small and large layouts when resized', () => {
    const providerSource = readProjectFile(
      'modules/calorie-widget/android/src/main/java/com/calorietracker/widget/CalorieWidgetProvider.kt'
    );
    const widgetInfo = readProjectFile(
      'modules/calorie-widget/android/src/main/res/xml/calorie_widget_info.xml'
    );
    const smallLayout = readProjectFile(
      'modules/calorie-widget/android/src/main/res/layout/calorie_widget_small.xml'
    );
    const largeLayout = readProjectFile(
      'modules/calorie-widget/android/src/main/res/layout/calorie_widget.xml'
    );

    expect(providerSource).toContain('override fun onAppWidgetOptionsChanged');
    expect(providerSource).toContain('R.layout.calorie_widget_small');
    expect(providerSource).toContain('R.layout.calorie_widget');
    expect(widgetInfo).toContain('android:targetCellWidth="3"');
    expect(widgetInfo).toContain('android:previewLayout="@layout/calorie_widget"');
    expect(smallLayout).toContain('android:id="@+id/widget_calories"');
    expect(smallLayout).toContain('android:id="@+id/widget_target"');
    expect(smallLayout).toContain('@layout/calorie_widget_progress');
    expect(smallLayout).toContain('@layout/calorie_widget_actions');
    expect(smallLayout).toContain('android:baselineAligned="true"');
    expect(largeLayout).toContain('android:baselineAligned="true"');
    expect(smallLayout).not.toContain('android:gravity="baseline"');
    expect(largeLayout).not.toContain('android:gravity="baseline"');
  });

  it('wires accessible Scan, Add, and Quick Add actions without changing refresh cadence', () => {
    const providerSource = readProjectFile(
      'modules/calorie-widget/android/src/main/java/com/calorietracker/widget/CalorieWidgetProvider.kt'
    );
    const widgetInfo = readProjectFile(
      'modules/calorie-widget/android/src/main/res/xml/calorie_widget_info.xml'
    );
    const actionsLayout = readProjectFile(
      'modules/calorie-widget/android/src/main/res/layout/calorie_widget_actions.xml'
    );
    const strings = readProjectFile(
      'modules/calorie-widget/android/src/main/res/values/strings.xml'
    );
    const diarySource = readProjectFile('src/components/diary/DiaryScreenContent.tsx');
    const appConfig = JSON.parse(readProjectFile('app.json')) as { expo: { scheme: string } };

    expect(providerSource).toContain(`Uri.parse("${appConfig.expo.scheme}:///")`);
    expect(providerSource).toContain('openDiaryIntent(context, "scan", 1002)');
    expect(providerSource).toContain('openDiaryIntent(context, "add", 1003)');
    expect(providerSource).toContain('openDiaryIntent(context, "quick-add", 1004)');
    expect(providerSource).toContain('Intent.FLAG_ACTIVITY_SINGLE_TOP');
    expect(providerSource).toContain('getLaunchIntentForPackage(context.packageName)');
    expect(
      readProjectFile(
        'modules/calorie-widget/android/src/main/java/com/calorietracker/widget/CalorieWidgetModule.kt'
      )
    ).toContain('Function("getInitialWidgetUrl")');
    expect(actionsLayout.match(/android:layout_height="44dp"/g)).toHaveLength(4);
    expect(actionsLayout.match(/android:minWidth="44dp"/g)).toHaveLength(3);
    expect(actionsLayout).toContain('@string/widget_scan_accessibility_label');
    expect(actionsLayout).toContain('@string/widget_add_accessibility_label');
    expect(actionsLayout).toContain('@string/widget_quick_add_accessibility_label');
    expect(strings).toContain('<string name="widget_scan_accessibility_label">Scan food</string>');
    expect(strings).toContain('<string name="widget_add_accessibility_label">Add food</string>');
    expect(strings).toContain(
      '<string name="widget_quick_add_accessibility_label">Quick add food</string>'
    );
    expect(diarySource).toContain("action === 'scan'");
    expect(diarySource).toContain("action === 'add'");
    expect(diarySource).toContain("action === 'quick-add'");
    expect(widgetInfo).toContain('android:updatePeriodMillis="1800000"');
  });

  it('falls back across databases that predate optional health columns', () => {
    const providerSource = readProjectFile(
      'modules/calorie-widget/android/src/main/java/com/calorietracker/widget/CalorieWidgetProvider.kt'
    );

    expect(providerSource).toContain('tableHasColumn(db, "targets", "goal_adjustment_calories")');
    expect(providerSource).toContain('tableHasColumn(db, "burn_entries", "source_type")');
    expect(providerSource).toContain('tableHasColumn(db, "burn_entries", "synced_at")');
    expect(providerSource).toContain('tableHasColumn(db, "burn_entries", "source_name")');
    expect(providerSource).toContain('catch (_: Exception)');
    expect(providerSource).toContain('WidgetStats()');
  });
});
