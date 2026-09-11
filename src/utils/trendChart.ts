import type { DailyCalorieTarget, DailyCalorieTotal } from './historyTrends';

export interface TrendChartPoint extends DailyCalorieTotal {
  xPercent: number;
  yPercent: number;
}

export interface TrendChartSegment {
  key: string;
  left: number;
  bottom: number;
  width: number;
  angle: number;
}

export interface TrendSeriesStyle {
  backgroundColor: string;
  height: number;
}

export function getTrendSeriesStyle(
  series: 'actual' | 'target',
  isDark: boolean
): TrendSeriesStyle {
  if (series === 'target') {
    return {
      backgroundColor: isDark ? '#fbbf24' : '#d97706',
      height: 1,
    };
  }

  return {
    backgroundColor: '#10b981',
    height: 2,
  };
}

export function getWeeklyNutritionBarHeightPercent(calories: number, maxCalories: number): number {
  if (!Number.isFinite(calories) || !Number.isFinite(maxCalories) || maxCalories <= 0) return 0;
  return Math.min(100, Math.max(0, (calories / maxCalories) * 100));
}

export function getTrendChartPoints(
  data: DailyCalorieTotal[],
  targets: DailyCalorieTarget[] = []
): {
  minCalories: number;
  maxCalories: number;
  points: TrendChartPoint[];
  targetPoints: TrendChartPoint[];
} {
  const minCalories = 0;
  const maxCalories = Math.max(
    ...data.map((day) => day.calories),
    ...targets.map((target) => target.calories),
    1
  );
  const calorieRange = Math.max(1, maxCalories - minCalories);
  const pointFor = <T extends DailyCalorieTotal | DailyCalorieTarget>(
    day: T,
    index: number,
    totalPoints: number
  ): T & Pick<TrendChartPoint, 'xPercent' | 'yPercent'> => {
    const xPercent = totalPoints <= 1 ? 0 : (index / (totalPoints - 1)) * 100;
    const yPercent = (Math.max(minCalories, day.calories) / calorieRange) * 100;
    return { ...day, xPercent, yPercent };
  };
  const points = data.map((day, index) => pointFor(day, index, data.length));
  const targetByDate = new Map(targets.map((target) => [target.date, target]));
  const targetPoints = data.flatMap((day, index) => {
    const target = targetByDate.get(day.date);
    return target ? [pointFor(target, index, data.length)] : [];
  });

  return { minCalories, maxCalories, points, targetPoints };
}

export function getTrendPointLabel(
  dateLabel: string,
  energyLabel: string,
  hasFoodEntries = true
): string {
  return `${dateLabel} · ${hasFoodEntries ? energyLabel : 'No entries'}`;
}

export function getTrendPointComparisonLabel(
  dateLabel: string,
  actualEnergyLabel: string,
  targetEnergyLabel: string | null,
  hasFoodEntries = true
): string {
  const actualLabel = getTrendPointLabel(
    dateLabel,
    `Your calories ${actualEnergyLabel}`,
    hasFoodEntries
  );
  return targetEnergyLabel === null
    ? actualLabel
    : `${actualLabel} · Calorie target ${targetEnergyLabel}`;
}

export function getTrendChartSegments(
  points: TrendChartPoint[],
  chartWidth: number,
  chartHeight: number
): TrendChartSegment[] {
  if (chartWidth <= 0 || chartHeight <= 0) return [];

  return points.slice(0, -1).map((point, index) => {
    const next = points[index + 1];
    const x1 = (point.xPercent / 100) * chartWidth;
    const y1 = (point.yPercent / 100) * chartHeight;
    const x2 = (next.xPercent / 100) * chartWidth;
    const y2 = (next.yPercent / 100) * chartHeight;
    const dx = x2 - x1;
    const dy = y2 - y1;

    return {
      key: `${point.date}-${next.date}`,
      left: x1,
      bottom: y1,
      width: Math.sqrt(dx * dx + dy * dy),
      angle: Math.atan2(-dy, dx) * (180 / Math.PI),
    };
  });
}

export function getTrendChartStepSegments(
  points: TrendChartPoint[],
  chartWidth: number,
  chartHeight: number
): TrendChartSegment[] {
  if (chartWidth <= 0 || chartHeight <= 0) return [];

  return points.slice(0, -1).flatMap((point, index) => {
    const next = points[index + 1];
    const x1 = (point.xPercent / 100) * chartWidth;
    const y1 = (point.yPercent / 100) * chartHeight;
    const x2 = (next.xPercent / 100) * chartWidth;
    const y2 = (next.yPercent / 100) * chartHeight;
    const key = `${point.date}-${next.date}`;
    const horizontalSegment: TrendChartSegment = {
      key: `${key}-level`,
      left: x1,
      bottom: y1,
      width: Math.max(0, x2 - x1),
      angle: 0,
    };

    if (y1 === y2) return [horizontalSegment];

    return [
      horizontalSegment,
      {
        key: `${key}-change`,
        left: x2,
        bottom: y1,
        width: Math.abs(y2 - y1),
        angle: y2 > y1 ? -90 : 90,
      },
    ];
  });
}
