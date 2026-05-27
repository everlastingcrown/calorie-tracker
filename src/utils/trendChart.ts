import type { DailyCalorieTotal } from './historyTrends';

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

export function getTrendChartPoints(
  data: DailyCalorieTotal[],
  targetCalories: number | null
): { minCalories: number; maxCalories: number; points: TrendChartPoint[] } {
  const minCalories = Math.min(...data.map((day) => day.calories), 0);
  const maxCalories = Math.max(...data.map((day) => day.calories), targetCalories ?? 0, 1);
  const calorieRange = Math.max(1, maxCalories - minCalories);
  const points = data.map((day, index) => {
    const xPercent = data.length <= 1 ? 0 : (index / (data.length - 1)) * 100;
    const yPercent = ((day.calories - minCalories) / calorieRange) * 100;
    return { ...day, xPercent, yPercent };
  });

  return { minCalories, maxCalories, points };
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
