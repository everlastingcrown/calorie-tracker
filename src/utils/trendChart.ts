import type { DailyCalorieTarget, DailyCalorieTotal } from './historyTrends';

export interface TrendChartPoint extends DailyCalorieTotal {
  xPercent: number;
  yPercent: number;
}

export interface TrendChartTick {
  calories: number;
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

export function getWeeklyNutritionBarScale(calories: number[]): {
  minCalories: number;
  maxCalories: number;
} {
  const values = calories.filter(Number.isFinite).map((value) => Math.max(0, value));
  const max = Math.max(...values, 0);
  if (max === 0) return { minCalories: 0, maxCalories: 1 };

  const smallest = Math.min(...values);
  const range = max - smallest;
  if (range === 0) return { minCalories: 0, maxCalories: max * 1.1 };
  const padding = range * 0.1;
  return {
    minCalories: Math.max(0, smallest - padding),
    maxCalories: max + padding,
  };
}

export function getWeeklyNutritionBarHeightPercent(
  calories: number,
  minCalories: number,
  maxCalories: number
): number {
  if (!Number.isFinite(calories) || maxCalories <= minCalories) return 0;
  return Math.min(100, Math.max(0, ((calories - minCalories) / (maxCalories - minCalories)) * 100));
}

function getNiceTickStep(maxCalories: number, maxIntervals: number): number {
  const roughStep = maxCalories / maxIntervals;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const normalizedStep = roughStep / magnitude;
  const niceMultiplier =
    normalizedStep <= 1 ? 1 : normalizedStep <= 2 ? 2 : normalizedStep <= 5 ? 5 : 10;
  return niceMultiplier * magnitude;
}

export function getTrendChartTicks(
  minValue: number,
  maxValue: number,
  maxIntervals = 4
): { minCalories: number; maxCalories: number; ticks: TrendChartTick[] } {
  const safeMinValue = Number.isFinite(minValue) ? Math.max(0, minValue) : 0;
  const safeMaxValue = Number.isFinite(maxValue) ? Math.max(safeMinValue + 1, maxValue) : 1;
  const safeMaxIntervals = Math.max(1, Math.floor(maxIntervals));
  const scaleRange = safeMinValue === 0 ? safeMaxValue : safeMaxValue - safeMinValue;
  const step = getNiceTickStep(scaleRange, safeMaxIntervals);
  const minCalories = safeMinValue === 0 ? 0 : Math.floor(safeMinValue / step) * step;
  const maxCalories = Math.ceil(safeMaxValue / step) * step;
  const intervalCount = Math.max(1, Math.round((maxCalories - minCalories) / step));
  const ticks = Array.from({ length: intervalCount + 1 }, (_, index) => ({
    calories: minCalories + index * step,
    yPercent: (index / intervalCount) * 100,
  }));

  return { minCalories, maxCalories, ticks };
}

export function getTrendChartPoints(
  data: DailyCalorieTotal[],
  targets: DailyCalorieTarget[] = []
): {
  minCalories: number;
  maxCalories: number;
  points: TrendChartPoint[];
  targetPoints: TrendChartPoint[];
  ticks: TrendChartTick[];
} {
  const visibleValues = [
    ...data.map((day) => day.calories),
    ...targets.map((target) => target.calories),
  ];
  const minValue = Math.min(...visibleValues);
  const maxValue = Math.max(...visibleValues, 1);
  const { minCalories, maxCalories, ticks } = getTrendChartTicks(minValue, maxValue);
  const calorieRange = Math.max(1, maxCalories - minCalories);
  const pointFor = <T extends DailyCalorieTotal | DailyCalorieTarget>(
    day: T,
    index: number,
    totalPoints: number
  ): T & Pick<TrendChartPoint, 'xPercent' | 'yPercent'> => {
    const xPercent = totalPoints <= 1 ? 0 : (index / (totalPoints - 1)) * 100;
    const yPercent = ((Math.max(minCalories, day.calories) - minCalories) / calorieRange) * 100;
    return { ...day, xPercent, yPercent };
  };
  const points = data.map((day, index) => pointFor(day, index, data.length));
  const targetByDate = new Map(targets.map((target) => [target.date, target]));
  const targetPoints = data.flatMap((day, index) => {
    const target = targetByDate.get(day.date);
    return target ? [pointFor(target, index, data.length)] : [];
  });

  return { minCalories, maxCalories, points, targetPoints, ticks };
}

export function getTrendPointLabel(
  dateLabel: string,
  energyLabel: string,
  hasFoodEntries = true
): string {
  return `${dateLabel} · ${hasFoodEntries ? energyLabel : 'No entries'}`;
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
  chartHeight: number,
  totalDays = points.length
): TrendChartSegment[] {
  if (chartWidth <= 0 || chartHeight <= 0) return [];
  const dayWidth = totalDays > 1 ? chartWidth / (totalDays - 1) : chartWidth;

  return points.flatMap((point, index) => {
    const previous = points[index - 1];
    const next = points[index + 1];
    const x = (point.xPercent / 100) * chartWidth;
    const previousX = previous ? (previous.xPercent / 100) * chartWidth : x;
    const y1 = (point.yPercent / 100) * chartHeight;
    const nextX = next ? (next.xPercent / 100) * chartWidth : x;
    const left = previous ? (previousX + x) / 2 : Math.max(0, x - dayWidth / 2);
    const right = next ? (x + nextX) / 2 : Math.min(chartWidth, x + dayWidth / 2);
    const horizontalSegment: TrendChartSegment = {
      key: `${point.date}-level`,
      left,
      bottom: y1,
      width: Math.max(0, right - left),
      angle: 0,
    };

    if (!next || y1 === (next.yPercent / 100) * chartHeight) return [horizontalSegment];
    const y2 = (next.yPercent / 100) * chartHeight;

    return [
      horizontalSegment,
      {
        key: `${point.date}-${next.date}-change`,
        left: right,
        bottom: y1,
        width: Math.abs(y2 - y1),
        angle: y2 > y1 ? -90 : 90,
      },
    ];
  });
}
