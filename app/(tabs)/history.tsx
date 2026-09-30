import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { File, Paths } from 'expo-file-system';
import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';
import { useFocusEffect } from 'expo-router';
import { PlanningPromptModal } from '@/components/PlanningPromptModal';
import { foodSourceAttributions } from '@/data/foodAttribution';
import { useResolvedTheme } from '@/hooks/useResolvedTheme';
import { BrandedFoodDatabaseService } from '@/services/food-database';
import { useDiaryStore } from '@/stores/diaryStore';
import { useBurnStore } from '@/stores/burnStore';
import { useFoodStore } from '@/stores/foodStore';
import { useTargetsStore } from '@/stores/targetsStore';
import { finalMacroGrams } from '@/utils/finalMacros';
import {
  energyUnitLabel,
  formatEnergy,
  formatEnergyValue,
  usePreferencesStore,
  type UnitPreference,
} from '@/stores/preferencesStore';
import {
  buildHistoryCsv,
  aggregateMonthlyTrend,
  calculateDailyTotals,
  calculateDailyTotalsFromAggregates,
  getHistoryDateRange,
  getHistoryDateRangeFromDates,
  getHistoryTrendDateRange,
  getHistoryDayConsumedCalories,
  getMonthDateRange,
  getMonthlyTrendDates,
  getExerciseAdjustedTargets,
  getWeekDateRange,
  summarizePeriod,
  summarizeWeeklyNutrition,
  summarizeWeeklyNutritionFromAggregates,
  monthOffset,
  type DailyCalorieTotal,
} from '@/utils/historyTrends';
import {
  getTrendChartPoints,
  getTrendChartSegments,
  getTrendChartStepSegments,
  getTrendPointLabel,
  getTrendSeriesStyle,
  getWeeklyNutritionBarScale,
  getWeeklyNutritionBarHeightPercent,
} from '@/utils/trendChart';
import { getGoalExcludedTargetCalories } from '@/utils/tdeeOffset';
import { dateOffset, isValidLocalDateString, localDateString } from '@/utils/date';
import {
  buildPlanningPrompt,
  PLANNING_PROMPT_DETAIL_OPTIONS,
  type PlanningPromptDetail,
} from '@/utils/planningPrompt';

type TrendPeriod = 'week' | 'month';
type ExportScope = 'all' | 'range';

const PERIOD_OPTIONS: { value: TrendPeriod; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
];

function formatShortDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

function monthLabel(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
}

function weekRangeLabel(dates: string[]): string {
  if (dates.length === 0) return '';
  const start = formatShortDate(dates[0]);
  const end = formatShortDate(dates[dates.length - 1]);
  return `${start} - ${end}`;
}

function formatMacroGrams(value: number): string {
  return Number.isInteger(value) ? value.toFixed(0) : value.toFixed(1);
}

function formatTargetDifference(difference: number | null, units: UnitPreference): string {
  if (difference === null) return 'No target set';
  if (difference === 0) return 'On target';
  const direction = difference > 0 ? 'over' : 'under';
  return `${formatEnergy(Math.abs(difference), units)} ${direction} target`;
}

function downloadWebCsv(csv: string, filename: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function TrendLineChart({
  data,
  targets,
  units,
  isDark,
  period,
}: {
  data: DailyCalorieTotal[];
  targets: { date: string; calories: number }[];
  units: UnitPreference;
  isDark: boolean;
  period: TrendPeriod;
}) {
  const [chartSize, setChartSize] = useState({ width: 0, height: 0 });
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const { points, targetPoints, ticks } = useMemo(
    () => getTrendChartPoints(data, targets),
    [data, targets]
  );
  const segments = useMemo(
    () => getTrendChartSegments(points, chartSize.width, chartSize.height),
    [points, chartSize]
  );
  const targetSegments = useMemo(
    () => getTrendChartStepSegments(targetPoints, chartSize.width, chartSize.height, points.length),
    [targetPoints, chartSize, points.length]
  );
  const selectedPoint = points.find((point) => point.date === selectedDate) ?? null;
  const actualSeriesStyle = getTrendSeriesStyle('actual', isDark);
  const targetSeriesStyle = getTrendSeriesStyle('target', isDark);

  return (
    <View className="mt-3">
      <View className="mb-2 flex-row gap-4" accessibilityLabel="Trend chart legend">
        <View className="flex-row items-center gap-1.5">
          <View className="w-5" style={actualSeriesStyle} />
          <Text className="text-xs text-gray-600 dark:text-gray-300">Your calories</Text>
        </View>
        <View className="flex-row items-center gap-1.5">
          <View className="w-5" style={targetSeriesStyle} />
          <Text className="text-xs text-gray-600 dark:text-gray-300">Calorie target</Text>
        </View>
      </View>
      <View
        testID="history-trend-chart"
        className="relative h-44 rounded border border-gray-100 bg-white dark:border-gray-700 dark:bg-gray-800"
      >
        <View className="absolute bottom-6 left-1 right-2 top-2">
          {ticks.map((tick) => (
            <View
              key={tick.calories}
              pointerEvents="none"
              className="absolute left-0 right-0 flex-row items-center"
              style={{ bottom: `${tick.yPercent}%`, marginBottom: -6 }}
            >
              <Text
                testID="history-trend-y-label"
                className="w-10 text-right text-[10px] text-gray-500 dark:text-gray-400"
              >
                {formatEnergyValue(tick.calories, units)}
              </Text>
              <View
                testID={`history-trend-y-tick-${tick.calories}`}
                className="ml-1 flex-1 border-t border-gray-100 dark:border-gray-700"
              />
            </View>
          ))}
          <View
            testID="history-trend-plot"
            className="absolute bottom-0 left-11 right-0 top-0"
            onLayout={(event) => {
              const { width, height } = event.nativeEvent.layout;
              setChartSize((current) =>
                current.width === width && current.height === height ? current : { width, height }
              );
            }}
          >
            {targetSegments.map((segment) => (
              <View
                key={`target-${segment.key}`}
                testID="history-trend-target-segment"
                className="absolute"
                style={{
                  ...targetSeriesStyle,
                  left: segment.left,
                  bottom: segment.bottom,
                  width: segment.width,
                  transform: [{ rotate: `${segment.angle}deg` }],
                  transformOrigin: '0 50%',
                }}
              />
            ))}
            {segments.map((segment) => (
              <View
                key={segment.key}
                testID="history-trend-segment"
                className="absolute"
                style={{
                  ...actualSeriesStyle,
                  left: segment.left,
                  bottom: segment.bottom,
                  width: segment.width,
                  transform: [{ rotate: `${segment.angle}deg` }],
                  transformOrigin: '0 50%',
                }}
              />
            ))}
            {points.map((point) => (
              <Pressable
                key={point.date}
                testID={`history-trend-dot-${point.date}`}
                accessibilityRole="button"
                accessibilityLabel={getTrendPointLabel(
                  period === 'month' ? monthLabel(point.date) : formatShortDate(point.date),
                  formatEnergy(point.calories, units),
                  point.hasFoodEntries !== false
                )}
                accessibilityState={{ selected: selectedDate === point.date }}
                className="absolute h-6 w-6 items-center justify-center"
                hitSlop={8}
                onPress={() =>
                  setSelectedDate((current) => (current === point.date ? null : point.date))
                }
                style={{
                  left: `${point.xPercent}%`,
                  bottom: `${point.yPercent}%`,
                  marginLeft: -12,
                  marginBottom: -12,
                }}
              >
                <View className="h-3 w-3 rounded-full border-2 border-white bg-emerald-600" />
              </Pressable>
            ))}
            {selectedPoint ? (
              <View
                testID="history-trend-tooltip"
                pointerEvents="none"
                className="absolute z-10 max-w-36 rounded bg-gray-900 px-2 py-1 dark:bg-gray-100"
                style={{
                  bottom: `${selectedPoint.yPercent}%`,
                  marginBottom: 8,
                  ...(selectedPoint.xPercent > 50
                    ? { right: `${100 - selectedPoint.xPercent}%`, marginRight: 8 }
                    : { left: `${selectedPoint.xPercent}%`, marginLeft: 8 }),
                }}
              >
                <Text className="text-xs font-semibold text-white dark:text-gray-900">
                  {getTrendPointLabel(
                    period === 'month'
                      ? monthLabel(selectedPoint.date)
                      : formatShortDate(selectedPoint.date),
                    formatEnergy(selectedPoint.calories, units),
                    selectedPoint.hasFoodEntries !== false
                  )}
                </Text>
              </View>
            ) : null}
          </View>
        </View>
        <Text className="absolute bottom-1 left-1 text-[9px] text-gray-500 dark:text-gray-400">
          {energyUnitLabel(units)}
        </Text>
        <View className="absolute bottom-1 left-12 right-2 flex-row justify-between">
          <Text className="text-xs text-gray-500 dark:text-gray-400">
            {formatShortDate(data[0]?.date ?? '')}
          </Text>
          <Text className="text-xs text-gray-500 dark:text-gray-400">
            {formatShortDate(data[data.length - 1]?.date ?? '')}
          </Text>
        </View>
      </View>
    </View>
  );
}

export default function HistoryScreen() {
  const { isDark } = useResolvedTheme();
  const today = useMemo(() => localDateString(), []);
  const [period, setPeriod] = useState<TrendPeriod>('week');
  const [calendarAnchor, setCalendarAnchor] = useState(today);
  const [weekAnchor, setWeekAnchor] = useState(today);
  const [monthAnchor, setMonthAnchor] = useState(today);
  const [showPlanningPrompt, setShowPlanningPrompt] = useState(false);
  const [showExportOptions, setShowExportOptions] = useState(false);
  const [exportScope, setExportScope] = useState<ExportScope>('all');
  const [exportStartDate, setExportStartDate] = useState(dateOffset(today, -29));
  const [exportEndDate, setExportEndDate] = useState(today);
  const [copyConfirmation, setCopyConfirmation] = useState<string | null>(null);
  const { historyEntries, historyNutritionTotals, loadHistoryData, getEntriesByDateRange } =
    useDiaryStore();
  const {
    historyEntries: historyBurnEntries,
    historyCalorieTotals: historyBurnCalorieTotals,
    loadHistoryData: loadBurnHistoryData,
  } = useBurnStore();
  const { allFoods, loadFoods, getFoodsByIds } = useFoodStore();
  const { currentTarget, loadCurrentTarget, getTargetForDate } = useTargetsStore();
  const units = usePreferencesStore((state) => state.preferences.units);
  const reduceTargetForNegativeExercise = usePreferencesStore(
    (state) => state.preferences.reduceTargetForNegativeExercise
  );
  const increaseTargetForPositiveExercise = usePreferencesStore(
    (state) => state.preferences.increaseTargetForPositiveExercise
  );
  const brandedDatabaseService = useMemo(() => new BrandedFoodDatabaseService(), []);

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'web') {
        loadFoods();
      }
      loadHistoryData();
      loadBurnHistoryData();
    }, [loadFoods, loadHistoryData, loadBurnHistoryData])
  );

  useEffect(() => {
    if (!copyConfirmation) return;
    const timeout = setTimeout(() => setCopyConfirmation(null), 4000);
    return () => clearTimeout(timeout);
  }, [copyConfirmation]);

  const weeklySummaryDates = useMemo(() => getWeekDateRange(weekAnchor), [weekAnchor]);
  const selectedWeekLabel = weekRangeLabel(weeklySummaryDates);
  const monthlySummaryDates = useMemo(() => getMonthDateRange(monthAnchor), [monthAnchor]);
  const selectedDates = period === 'week' ? weeklySummaryDates : monthlySummaryDates;
  const selectedEndDate = selectedDates[selectedDates.length - 1] ?? today;

  useEffect(() => {
    loadCurrentTarget(selectedEndDate);
  }, [loadCurrentTarget, selectedEndDate]);

  const targetCalories = currentTarget?.calories ?? null;
  const periodDates = useMemo(
    () => getHistoryTrendDateRange(period, monthAnchor, weeklySummaryDates),
    [period, monthAnchor, weeklySummaryDates]
  );
  const monthlyTrendDates = useMemo(() => getMonthlyTrendDates(monthAnchor), [monthAnchor]);
  const monthDates = useMemo(() => getMonthDateRange(calendarAnchor), [calendarAnchor]);
  const nativeHistoryDates = useMemo(
    () =>
      getHistoryDateRangeFromDates(
        [
          ...historyNutritionTotals.map((entry) => entry.date),
          ...historyBurnCalorieTotals.map((entry) => entry.date),
        ],
        today
      ),
    [historyNutritionTotals, historyBurnCalorieTotals, today]
  );
  const historyDates = useMemo(
    () =>
      Platform.OS === 'web'
        ? getHistoryDateRange(historyEntries, today, historyBurnEntries)
        : nativeHistoryDates,
    [historyEntries, historyBurnEntries, nativeHistoryDates, today]
  );
  const periodTotals = useMemo(
    () =>
      Platform.OS === 'web'
        ? calculateDailyTotals(
            historyEntries,
            allFoods,
            historyBurnEntries,
            periodDates,
            (date) => {
              const target = getTargetForDate(date);
              return getGoalExcludedTargetCalories(target);
            }
          )
        : calculateDailyTotalsFromAggregates(
            historyNutritionTotals,
            historyBurnCalorieTotals,
            periodDates
          ),
    [
      historyEntries,
      allFoods,
      historyBurnEntries,
      historyNutritionTotals,
      historyBurnCalorieTotals,
      periodDates,
      getTargetForDate,
    ]
  );
  const monthTotals = useMemo(
    () =>
      Platform.OS === 'web'
        ? calculateDailyTotals(historyEntries, allFoods, historyBurnEntries, monthDates, (date) => {
            const target = getTargetForDate(date);
            return getGoalExcludedTargetCalories(target);
          })
        : calculateDailyTotalsFromAggregates(
            historyNutritionTotals,
            historyBurnCalorieTotals,
            monthDates
          ),
    [
      historyEntries,
      allFoods,
      historyBurnEntries,
      historyNutritionTotals,
      historyBurnCalorieTotals,
      monthDates,
      getTargetForDate,
    ]
  );
  const historyTotals = useMemo(
    () =>
      Platform.OS === 'web'
        ? calculateDailyTotals(
            historyEntries,
            allFoods,
            historyBurnEntries,
            historyDates,
            (date) => {
              const target = getTargetForDate(date);
              return getGoalExcludedTargetCalories(target);
            }
          )
        : calculateDailyTotalsFromAggregates(
            historyNutritionTotals,
            historyBurnCalorieTotals,
            historyDates
          ),
    [
      historyEntries,
      allFoods,
      historyBurnEntries,
      historyNutritionTotals,
      historyBurnCalorieTotals,
      historyDates,
      getTargetForDate,
    ]
  );
  const summary = useMemo(
    () => summarizePeriod(periodTotals, targetCalories),
    [periodTotals, targetCalories]
  );
  const monthlyTrendDailyTotals = useMemo(
    () =>
      period === 'week'
        ? []
        : Platform.OS === 'web'
          ? calculateDailyTotals(
              historyEntries,
              allFoods,
              historyBurnEntries,
              monthlyTrendDates,
              (date) => getGoalExcludedTargetCalories(getTargetForDate(date))
            )
          : calculateDailyTotalsFromAggregates(
              historyNutritionTotals,
              historyBurnCalorieTotals,
              monthlyTrendDates
            ),
    [
      historyEntries,
      allFoods,
      historyBurnEntries,
      historyNutritionTotals,
      historyBurnCalorieTotals,
      monthlyTrendDates,
      getTargetForDate,
      period,
    ]
  );
  const trendSourceTotals = period === 'week' ? periodTotals : monthlyTrendDailyTotals;
  const dailyTrendTotals = useMemo(
    () =>
      trendSourceTotals.map((day) => ({
        ...day,
        calories: getHistoryDayConsumedCalories(day),
      })),
    [trendSourceTotals]
  );
  const dailyTrendTargets = useMemo(
    () =>
      getExerciseAdjustedTargets(
        trendSourceTotals,
        (date) => getTargetForDate(date)?.calories ?? null,
        reduceTargetForNegativeExercise,
        increaseTargetForPositiveExercise
      ),
    [
      getTargetForDate,
      trendSourceTotals,
      reduceTargetForNegativeExercise,
      increaseTargetForPositiveExercise,
    ]
  );
  const monthlyTrend = useMemo(
    () => aggregateMonthlyTrend(monthlyTrendDailyTotals, dailyTrendTargets),
    [monthlyTrendDailyTotals, dailyTrendTargets]
  );
  const trendTotals = period === 'week' ? dailyTrendTotals : monthlyTrend.totals;
  const trendTargets = period === 'week' ? dailyTrendTargets : monthlyTrend.targets;
  const nutritionSummary = useMemo(
    () =>
      Platform.OS === 'web'
        ? summarizeWeeklyNutrition(historyEntries, allFoods, selectedDates, targetCalories)
        : summarizeWeeklyNutritionFromAggregates(
            historyNutritionTotals,
            selectedDates,
            targetCalories
          ),
    [historyEntries, allFoods, historyNutritionTotals, selectedDates, targetCalories]
  );
  const nutritionBarScale = getWeeklyNutritionBarScale(
    nutritionSummary.days.map((day) => day.calories)
  );
  const maxCalendarCalories = Math.max(
    ...monthTotals.map((day) => getHistoryDayConsumedCalories(day)),
    1
  );
  const blankPrefix = new Date(`${monthDates[0]}T00:00:00`).getDay();

  const exportCsv = useCallback(async () => {
    if (
      exportScope === 'range' &&
      (!isValidLocalDateString(exportStartDate) ||
        !isValidLocalDateString(exportEndDate) ||
        exportStartDate > exportEndDate)
    ) {
      Alert.alert(
        'Check date range',
        'Enter valid dates in YYYY-MM-DD format, with start before end.'
      );
      return;
    }

    const totals =
      exportScope === 'all'
        ? historyTotals
        : historyTotals.filter(({ date }) => date >= exportStartDate && date <= exportEndDate);
    const csv = buildHistoryCsv(totals);
    const filename =
      exportScope === 'all'
        ? `calorie-history-${today}.csv`
        : `calorie-history-${exportStartDate}-to-${exportEndDate}.csv`;
    let exportFile: File | null = null;

    try {
      if (Platform.OS === 'web') {
        downloadWebCsv(csv, filename);
        setShowExportOptions(false);
        return;
      }

      exportFile = new File(Paths.cache, filename);
      exportFile.write(csv);
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('Export failed', 'File sharing is not available on this device.');
        return;
      }
      await Sharing.shareAsync(exportFile.uri, {
        mimeType: 'text/csv',
        dialogTitle: 'Export calorie history',
        UTI: 'public.comma-separated-values-text',
      });
      setShowExportOptions(false);
    } catch {
      Alert.alert('Export failed', 'Unable to export history. Please try again.');
    } finally {
      try {
        exportFile?.delete();
      } catch {
        // best-effort cleanup
      }
    }
  }, [exportEndDate, exportScope, exportStartDate, historyTotals, today]);

  const copyPlanningPrompt = useCallback(
    async (detail: PlanningPromptDetail) => {
      const detailOption = PLANNING_PROMPT_DETAIL_OPTIONS.find((option) => option.value === detail);
      if (!detailOption) return;

      try {
        const startDate = dateOffset(today, -(detailOption.days - 1));
        const entries = getEntriesByDateRange(startDate, today);
        const foods = getFoodsByIds(entries.map((entry) => entry.foodId));
        const targetsByDate = new Map(
          [...new Set(entries.map((entry) => entry.date))].map((date) => [
            date,
            getTargetForDate(date),
          ])
        );
        const installedDatabases = brandedDatabaseService.getInstalledDatabases();
        const recentSources = new Set(foods.map((food) => food.source));
        const enabledDataSources = [
          ...foodSourceAttributions
            .filter((source) => source.usage === 'bundled' && source.foodCount > 0)
            .map((source) => `${source.name} (bundled offline foods)`),
          ...installedDatabases.map(
            (database) =>
              `${database.countryName} branded database (${database.source}, ${database.foodCount.toLocaleString('en-US')} foods installed offline)`
          ),
          ...(recentSources.has('openfoodfacts') && installedDatabases.length === 0
            ? ['Open Food Facts']
            : []),
          ...(recentSources.has('user') ? ['User-created foods'] : []),
        ];

        await Clipboard.setStringAsync(
          buildPlanningPrompt({
            detail,
            entries,
            foods,
            targetsByDate,
            enabledDataSources,
          })
        );
        setShowPlanningPrompt(false);
        setCopyConfirmation(`${detailOption.label} AI prompt copied to clipboard`);
      } catch {
        Alert.alert('Copy failed', 'Unable to copy the AI prompt. Please try again.');
      }
    },
    [brandedDatabaseService, getEntriesByDateRange, getFoodsByIds, getTargetForDate, today]
  );

  return (
    <SafeAreaView className="flex-1 bg-gray-50 dark:bg-gray-900" testID="history-screen">
      <ScrollView className="flex-1" contentContainerClassName="p-4 pb-8">
        <View className="mb-5 flex-row items-center justify-between">
          <View>
            <Text className="text-3xl font-bold text-gray-900 dark:text-gray-50">History</Text>
            <Text className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Calories over time
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Export history as CSV"
            className="rounded bg-emerald-600 px-4 py-3"
            onPress={() => setShowExportOptions((visible) => !visible)}
          >
            <Text className="font-semibold text-white">Export CSV</Text>
          </Pressable>
        </View>

        {showExportOptions ? (
          <View className="mb-4 rounded border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
            <Text className="text-lg font-semibold text-gray-900 dark:text-gray-50">
              Export calorie history
            </Text>
            <Text className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              Download daily consumed, exercise, and net calories for a spreadsheet.
            </Text>
            <View className="mt-4 flex-row rounded-xl border border-gray-200 bg-gray-100 p-1 dark:border-gray-600 dark:bg-gray-700">
              {(
                [
                  ['all', 'All data'],
                  ['range', 'Date range'],
                ] as const
              ).map(([value, label]) => (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: exportScope === value }}
                  className={`flex-1 rounded-lg px-3 py-3 ${exportScope === value ? 'bg-emerald-600' : ''}`}
                  onPress={() => setExportScope(value)}
                >
                  <Text
                    className={`text-center font-semibold ${exportScope === value ? 'text-white' : 'text-gray-700 dark:text-gray-200'}`}
                  >
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {exportScope === 'range' ? (
              <View className="mt-4 gap-4">
                <View>
                  <Text className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-200">
                    Start date
                  </Text>
                  <TextInput
                    accessibilityLabel="CSV export start date"
                    autoCapitalize="none"
                    className="rounded-xl border border-gray-300 bg-white px-4 py-3 text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-50"
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={isDark ? '#6b7280' : '#9ca3af'}
                    value={exportStartDate}
                    onChangeText={setExportStartDate}
                  />
                </View>
                <View>
                  <Text className="mb-2 text-sm font-medium text-gray-700 dark:text-gray-200">
                    End date
                  </Text>
                  <TextInput
                    accessibilityLabel="CSV export end date"
                    autoCapitalize="none"
                    className="rounded-xl border border-gray-300 bg-white px-4 py-3 text-gray-900 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-50"
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={isDark ? '#6b7280' : '#9ca3af'}
                    value={exportEndDate}
                    onChangeText={setExportEndDate}
                  />
                </View>
              </View>
            ) : null}

            <View className="mt-4 flex-row gap-3">
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Cancel CSV export"
                className="flex-1 rounded border border-gray-300 px-4 py-3 dark:border-gray-600"
                onPress={() => setShowExportOptions(false)}
              >
                <Text className="text-center font-semibold text-gray-700 dark:text-gray-200">
                  Cancel
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Download calorie history CSV"
                className="flex-1 rounded bg-emerald-600 px-4 py-3"
                onPress={exportCsv}
              >
                <Text className="text-center font-semibold text-white">Download CSV</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {copyConfirmation ? (
          <View
            accessibilityRole="alert"
            className="mb-4 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 dark:border-emerald-800 dark:bg-emerald-950"
          >
            <Text className="font-semibold text-emerald-800 dark:text-emerald-200">
              {copyConfirmation}
            </Text>
            <Text className="mt-1 text-xs text-emerald-700 dark:text-emerald-300">
              Nothing was sent by the app. Paste it into a Chatbot only if you choose to.
            </Text>
          </View>
        ) : null}

        <View className="mb-4 rounded border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
          <Text className="text-lg font-semibold text-gray-900 dark:text-gray-50">
            Plan with your data
          </Text>
          <Text className="mt-1 text-sm leading-5 text-gray-500 dark:text-gray-400">
            Copy recent meals and targets into a ready-to-paste prompt. The app never sends your
            data to a Chatbot.
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open AI prompt options"
            className="mt-4 rounded bg-emerald-600 px-4 py-3"
            onPress={() => setShowPlanningPrompt(true)}
          >
            <Text className="text-center font-semibold text-white">AI Prompt</Text>
          </Pressable>
        </View>

        <View className="mb-4 flex-row rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-1">
          {PERIOD_OPTIONS.map((option) => (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              className={`flex-1 rounded px-3 py-2 ${period === option.value ? 'bg-emerald-600' : 'bg-white dark:bg-gray-800'}`}
              onPress={() => setPeriod(option.value)}
            >
              <Text
                className={`text-center font-semibold ${period === option.value ? 'text-white' : 'text-gray-700 dark:text-gray-200'}`}
              >
                {option.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <View
          className="mb-4 overflow-hidden rounded border border-emerald-200 bg-white dark:border-emerald-800 dark:bg-gray-800"
          testID={
            period === 'week' ? 'history-selected-week-surface' : 'history-selected-month-surface'
          }
        >
          <View
            className="flex-row items-center justify-between border-b border-emerald-200 bg-emerald-50 px-4 py-3 dark:border-emerald-800 dark:bg-emerald-950"
            testID={
              period === 'week' ? 'history-selected-week-header' : 'history-selected-month-header'
            }
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Previous ${period === 'week' ? 'weekly' : 'monthly'} nutrition summary`}
              className="rounded border border-emerald-300 bg-white px-3 py-2 dark:border-emerald-700 dark:bg-gray-800"
              onPress={() =>
                period === 'week'
                  ? setWeekAnchor(dateOffset(weeklySummaryDates[0], -1))
                  : setMonthAnchor(monthOffset(monthAnchor, -1))
              }
            >
              <Text className="font-semibold text-emerald-700 dark:text-emerald-300">Prev</Text>
            </Pressable>
            <View
              accessible
              accessibilityRole="header"
              accessibilityLabel={`Selected ${period}: ${period === 'week' ? selectedWeekLabel : monthLabel(monthAnchor)}`}
              className="items-center px-2"
              testID={
                period === 'week' ? 'history-selected-week-label' : 'history-selected-month-label'
              }
            >
              <Text className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
                Selected {period}
              </Text>
              <Text className="mt-1 text-sm font-semibold text-gray-900 dark:text-gray-50">
                {period === 'week' ? selectedWeekLabel : monthLabel(monthAnchor)}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Next ${period === 'week' ? 'weekly' : 'monthly'} nutrition summary`}
              className="rounded border border-emerald-300 bg-white px-3 py-2 dark:border-emerald-700 dark:bg-gray-800"
              onPress={() =>
                period === 'week'
                  ? setWeekAnchor(dateOffset(weeklySummaryDates[weeklySummaryDates.length - 1], 1))
                  : setMonthAnchor(monthOffset(monthAnchor, 1))
              }
            >
              <Text className="font-semibold text-emerald-700 dark:text-emerald-300">Next</Text>
            </Pressable>
          </View>

          <View
            className="border-b border-emerald-100 bg-white p-4 dark:border-emerald-900 dark:bg-gray-800"
            testID="history-trend-card"
          >
            <Text className="text-lg font-semibold text-gray-900 dark:text-gray-50">Trend</Text>
            <TrendLineChart
              data={trendTotals}
              targets={trendTargets}
              units={units}
              isDark={isDark}
              period={period}
            />
          </View>

          <View
            className="bg-white p-4 dark:bg-gray-800"
            testID={period === 'week' ? 'weekly-nutrition-card' : 'month-nutrition-card'}
          >
            <Text className="mb-4 text-lg font-semibold text-gray-900 dark:text-gray-50">
              {period === 'week' ? 'Weekly' : 'Monthly'} nutrition
            </Text>

            <View className="mb-4 flex-row gap-3">
              <View className="flex-1 rounded border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 p-3">
                <Text className="text-xs text-gray-500 dark:text-gray-400">
                  Average daily calories
                </Text>
                <Text className="mt-1 text-2xl font-bold text-gray-900 dark:text-gray-50">
                  {formatEnergyValue(nutritionSummary.averageCalories, units)}
                </Text>
                <Text className="text-xs text-gray-500 dark:text-gray-400">
                  {formatTargetDifference(nutritionSummary.calorieTargetDifference, units)}
                </Text>
                <Text className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  {period === 'week' ? 'Weekly' : 'Monthly'} intake total:{' '}
                  {formatEnergy(nutritionSummary.totalCalories, units)}
                </Text>
              </View>
              <View className="flex-1 rounded border border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 p-3">
                <Text className="text-xs text-gray-500 dark:text-gray-400">Macro averages</Text>
                <Text className="mt-1 text-sm font-semibold text-gray-900 dark:text-gray-50">
                  P {formatMacroGrams(nutritionSummary.macroAverages.protein)}g · C{' '}
                  {formatMacroGrams(nutritionSummary.macroAverages.carbs)}g · F{' '}
                  {formatMacroGrams(nutritionSummary.macroAverages.fat)}g
                </Text>
                <Text className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  {nutritionSummary.macroPercentages.protein}% protein ·{' '}
                  {nutritionSummary.macroPercentages.carbs}% carbs ·{' '}
                  {nutritionSummary.macroPercentages.fat}% fat
                </Text>
                {currentTarget && finalMacroGrams(currentTarget).protein != null ? (
                  <Text className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                    Current final macros: P{' '}
                    {formatMacroGrams(finalMacroGrams(currentTarget).protein ?? 0)}g · C{' '}
                    {formatMacroGrams(finalMacroGrams(currentTarget).carbs ?? 0)}g · F{' '}
                    {formatMacroGrams(finalMacroGrams(currentTarget).fat ?? 0)}g
                  </Text>
                ) : null}
              </View>
            </View>

            <Text className="mb-2 text-xs text-gray-500 dark:text-gray-400">
              Scale {formatEnergyValue(nutritionBarScale.minCalories, units)}–
              {formatEnergyValue(nutritionBarScale.maxCalories, units)} {energyUnitLabel(units)}
            </Text>
            <ScrollView
              horizontal={period === 'month'}
              className="mb-4"
              showsHorizontalScrollIndicator={false}
            >
              <View
                className="flex-row gap-2"
                style={{ width: period === 'month' ? nutritionSummary.days.length * 26 : '100%' }}
              >
                {nutritionSummary.days.map((day) => (
                  <View key={day.date} className="flex-1">
                    <View
                      testID={`weekly-nutrition-plot-${day.date}`}
                      className="h-28 justify-end overflow-hidden border-b border-gray-100 dark:border-gray-700"
                    >
                      <View
                        testID={`weekly-nutrition-bar-${day.date}`}
                        accessibilityLabel={`${formatShortDate(day.date)} ${formatEnergy(
                          day.calories,
                          units
                        )}`}
                        className="w-full rounded-t bg-emerald-500"
                        style={{
                          height: `${getWeeklyNutritionBarHeightPercent(
                            day.calories,
                            nutritionBarScale.minCalories,
                            nutritionBarScale.maxCalories
                          )}%`,
                          minHeight: 3,
                          opacity: day.calories > 0 ? 1 : 0.2,
                        }}
                      />
                    </View>
                    <Text className="mt-1 text-[10px] font-semibold text-gray-500 dark:text-gray-400">
                      {period === 'month'
                        ? Number(day.date.slice(-2))
                        : new Date(`${day.date}T00:00:00`).toLocaleDateString(undefined, {
                            weekday: 'short',
                          })}
                    </Text>
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>
        </View>

        <View className="mb-4 flex-row gap-3">
          <View className="flex-1 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
            <Text className="text-sm text-gray-500 dark:text-gray-400">Daily average</Text>
            <Text className="mt-1 text-2xl font-bold text-gray-900 dark:text-gray-50">
              {formatEnergyValue(summary.averageCalories, units)}
            </Text>
            <Text className="text-xs text-gray-500 dark:text-gray-400">
              {energyUnitLabel(units)}
            </Text>
          </View>
          <View className="flex-1 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
            <Text className="text-sm text-gray-500 dark:text-gray-400">Target streak</Text>
            <Text className="mt-1 text-2xl font-bold text-gray-900 dark:text-gray-50">
              {summary.streakDays}
            </Text>
            <Text className="text-xs text-gray-500 dark:text-gray-400">days</Text>
          </View>
        </View>

        <View className="mb-4 flex-row gap-3">
          <View className="flex-1 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
            <Text className="text-sm text-gray-500 dark:text-gray-400">Logged days</Text>
            <Text className="mt-1 text-2xl font-bold text-gray-900 dark:text-gray-50">
              {summary.loggedDays}
            </Text>
          </View>
          <View className="flex-1 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
            <Text className="text-sm text-gray-500 dark:text-gray-400">Period total</Text>
            <Text className="mt-1 text-2xl font-bold text-gray-900 dark:text-gray-50">
              {formatEnergy(summary.totalCalories, units)}
            </Text>
          </View>
        </View>

        <View className="rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4">
          <View className="mb-3 flex-row items-center justify-between">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              className="rounded border border-gray-200 dark:border-gray-700 px-3 py-2"
              onPress={() => setCalendarAnchor(dateOffset(monthDates[0], -1))}
            >
              <Text className="font-semibold text-gray-700 dark:text-gray-200">Prev</Text>
            </Pressable>
            <Text className="text-lg font-semibold text-gray-900 dark:text-gray-50">
              {monthLabel(calendarAnchor)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next month"
              className="rounded border border-gray-200 dark:border-gray-700 px-3 py-2"
              onPress={() => setCalendarAnchor(dateOffset(monthDates[monthDates.length - 1], 1))}
            >
              <Text className="font-semibold text-gray-700 dark:text-gray-200">Next</Text>
            </Pressable>
          </View>

          <View className="mb-2 flex-row">
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((day, index) => (
              <Text
                key={`${day}-${index}`}
                className="flex-1 text-center text-xs text-gray-500 dark:text-gray-400"
              >
                {day}
              </Text>
            ))}
          </View>
          <View className="flex-row flex-wrap">
            {Array.from({ length: blankPrefix }).map((_, index) => (
              <View key={`blank-${index}`} className="w-[14.285%] p-1" />
            ))}
            {monthTotals.map((day) => {
              const consumedCalories = getHistoryDayConsumedCalories(day);
              const intensity = Math.min(1, consumedCalories / maxCalendarCalories);
              return (
                <View key={day.date} className="w-[14.285%] p-1">
                  <View
                    testID={`history-month-day-${day.date}`}
                    accessibilityLabel={`${formatShortDate(day.date)} ${formatEnergy(
                      consumedCalories,
                      units
                    )} consumed`}
                    className="aspect-square items-center justify-center rounded border border-gray-100 dark:border-gray-700"
                    style={{
                      backgroundColor:
                        consumedCalories === 0
                          ? isDark
                            ? '#111827'
                            : '#f9fafb'
                          : `rgba(16, 185, 129, ${0.18 + intensity * 0.62})`,
                    }}
                  >
                    <Text className="text-xs font-semibold text-gray-800 dark:text-gray-100">
                      {Number(day.date.slice(-2))}
                    </Text>
                    {consumedCalories > 0 ? (
                      <Text className="mt-0.5 text-[10px] text-gray-700 dark:text-gray-200">
                        {formatEnergyValue(consumedCalories, units)}
                      </Text>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      </ScrollView>
      <PlanningPromptModal
        isDark={isDark}
        onClose={() => setShowPlanningPrompt(false)}
        onCopy={(detail) => void copyPlanningPrompt(detail)}
        visible={showPlanningPrompt}
      />
    </SafeAreaView>
  );
}
