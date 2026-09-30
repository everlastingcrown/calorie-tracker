import {
  getTrendChartPoints,
  getTrendChartSegments,
  getTrendChartStepSegments,
  getTrendChartTicks,
  getTrendPointLabel,
  getTrendSeriesStyle,
  getWeeklyNutritionBarScale,
  getWeeklyNutritionBarHeightPercent,
} from '../trendChart';

describe('trendChart', () => {
  it('scales points against the larger of calories and target', () => {
    const { maxCalories, points } = getTrendChartPoints(
      [
        { date: '2026-04-01', calories: 0, consumedCalories: 0, burnedCalories: 0 },
        { date: '2026-04-02', calories: 1000, consumedCalories: 1000, burnedCalories: 0 },
        { date: '2026-04-03', calories: 2000, consumedCalories: 2000, burnedCalories: 0 },
      ],
      [
        { date: '2026-04-01', calories: 2500 },
        { date: '2026-04-02', calories: 2600 },
        { date: '2026-04-03', calories: 2500 },
      ]
    );

    expect(maxCalories).toBe(3000);
    expect(points).toEqual([
      {
        date: '2026-04-01',
        calories: 0,
        consumedCalories: 0,
        burnedCalories: 0,
        xPercent: 0,
        yPercent: 0,
      },
      {
        date: '2026-04-02',
        calories: 1000,
        consumedCalories: 1000,
        burnedCalories: 0,
        xPercent: 50,
        yPercent: (1000 / 3000) * 100,
      },
      {
        date: '2026-04-03',
        calories: 2000,
        consumedCalories: 2000,
        burnedCalories: 0,
        xPercent: 100,
        yPercent: (2000 / 3000) * 100,
      },
    ]);
  });

  it('builds a readable numeric scale for the visible calorie range', () => {
    expect(getTrendChartTicks(0, 2000)).toEqual({
      minCalories: 0,
      maxCalories: 2000,
      ticks: [
        { calories: 0, yPercent: 0 },
        { calories: 500, yPercent: 25 },
        { calories: 1000, yPercent: 50 },
        { calories: 1500, yPercent: 75 },
        { calories: 2000, yPercent: 100 },
      ],
    });
    const roundedScale = getTrendChartTicks(0, 2600);
    expect(roundedScale.maxCalories).toBe(3000);
    expect(roundedScale.ticks.map((tick) => tick.calories)).toEqual([0, 1000, 2000, 3000]);
    expect(roundedScale.ticks.map((tick) => tick.yPercent)).toEqual([
      0,
      expect.closeTo(100 / 3, 5),
      expect.closeTo(200 / 3, 5),
      100,
    ]);

    expect(getTrendChartTicks(1800, 2200)).toEqual({
      minCalories: 1800,
      maxCalories: 2200,
      ticks: [
        { calories: 1800, yPercent: 0 },
        { calories: 1900, yPercent: 25 },
        { calories: 2000, yPercent: 50 },
        { calories: 2100, yPercent: 75 },
        { calories: 2200, yPercent: 100 },
      ],
    });
  });

  it('pins the chart floor to zero and clamps negative points to it', () => {
    const { minCalories, maxCalories, points } = getTrendChartPoints([
      { date: '2026-04-01', calories: -200, consumedCalories: 0, burnedCalories: 200 },
      { date: '2026-04-02', calories: 300, consumedCalories: 500, burnedCalories: 200 },
    ]);

    expect(minCalories).toBe(0);
    expect(maxCalories).toBe(300);
    expect(points.map((point) => point.yPercent)).toEqual([0, 100]);
  });

  it('builds pixel-perfect connector segments for non-square charts', () => {
    const { points } = getTrendChartPoints([
      { date: '2026-04-01', calories: 0, consumedCalories: 0, burnedCalories: 0 },
      { date: '2026-04-02', calories: 1000, consumedCalories: 1000, burnedCalories: 0 },
    ]);

    expect(getTrendChartSegments(points, 300, 150)).toEqual([
      {
        key: '2026-04-01-2026-04-02',
        left: 0,
        bottom: 0,
        width: expect.closeTo(335.4101966249685, 5),
        angle: expect.closeTo(-26.565051177078, 5),
      },
    ]);
  });

  it('does not render connectors until the chart has been measured', () => {
    const { points } = getTrendChartPoints([
      { date: '2026-04-01', calories: 500, consumedCalories: 500, burnedCalories: 0 },
      { date: '2026-04-02', calories: 1000, consumedCalories: 1000, burnedCalories: 0 },
    ]);

    expect(getTrendChartSegments(points, 0, 150)).toEqual([]);
    expect(getTrendChartSegments(points, 300, 0)).toEqual([]);
  });

  it('positions a per-day target line using each adjusted target', () => {
    const { targetPoints } = getTrendChartPoints(
      [
        { date: '2026-04-01', calories: 1800 },
        { date: '2026-04-02', calories: 2200 },
      ],
      [
        { date: '2026-04-01', calories: 2000 },
        { date: '2026-04-02', calories: 2400 },
      ]
    );

    expect(
      targetPoints.map(({ date, calories, yPercent }) => ({ date, calories, yPercent }))
    ).toEqual([
      { date: '2026-04-01', calories: 2000, yPercent: (200 / 600) * 100 },
      { date: '2026-04-02', calories: 2400, yPercent: 100 },
    ]);
  });

  it('steps to a changed target on its effective day', () => {
    const { targetPoints } = getTrendChartPoints(
      [
        { date: '2026-04-01', calories: 1800 },
        { date: '2026-04-02', calories: 0, hasFoodEntries: false },
        { date: '2026-04-03', calories: 2200 },
      ],
      [
        { date: '2026-04-01', calories: 2000 },
        { date: '2026-04-02', calories: 2000 },
        { date: '2026-04-03', calories: 2400 },
      ]
    );

    expect(getTrendChartStepSegments(targetPoints, 300, 120)).toEqual([
      {
        key: '2026-04-01-level',
        left: 0,
        bottom: expect.closeTo(80, 5),
        width: 75,
        angle: 0,
      },
      {
        key: '2026-04-02-level',
        left: 75,
        bottom: expect.closeTo(80, 5),
        width: 150,
        angle: 0,
      },
      {
        key: '2026-04-02-2026-04-03-change',
        left: 225,
        bottom: expect.closeTo(80, 5),
        width: expect.closeTo(16, 5),
        angle: -90,
      },
      {
        key: '2026-04-03-level',
        left: 225,
        bottom: 96,
        width: 75,
        angle: 0,
      },
    ]);
  });

  it('holds each daily target through its day, including an exercise offset on an empty day', () => {
    const dates = ['2026-04-01', '2026-04-02', '2026-04-03', '2026-04-04'];
    const data = dates.map((date) => ({ date, calories: 0, hasFoodEntries: false }));
    const targets = [2000, 2400, 2000, 2200].map((calories, index) => ({
      date: dates[index],
      calories,
    }));
    const { targetPoints } = getTrendChartPoints(data, targets);
    const segments = getTrendChartStepSegments(targetPoints, 300, 120);

    expect(segments.filter((segment) => segment.key.endsWith('-level'))).toEqual([
      {
        key: `${dates[0]}-level`,
        left: 0,
        bottom: expect.closeTo(80, 5),
        width: expect.closeTo(50, 5),
        angle: 0,
      },
      {
        key: `${dates[1]}-level`,
        left: expect.closeTo(50, 5),
        bottom: 96,
        width: expect.closeTo(100, 5),
        angle: 0,
      },
      {
        key: `${dates[2]}-level`,
        left: expect.closeTo(150, 5),
        bottom: expect.closeTo(80, 5),
        width: expect.closeTo(100, 5),
        angle: 0,
      },
      {
        key: `${dates[3]}-level`,
        left: expect.closeTo(250, 5),
        bottom: 88,
        width: expect.closeTo(50, 5),
        angle: 0,
      },
    ]);
    expect(segments.filter((segment) => segment.key.endsWith('-change'))).toHaveLength(3);
  });

  it('shows a target that starts late in the range for the full plotted day', () => {
    const dates = ['2026-04-01', '2026-04-02', '2026-04-03', '2026-04-04'];
    const { points, targetPoints } = getTrendChartPoints(
      dates.map((date) => ({ date, calories: 0, hasFoodEntries: false })),
      [{ date: '2026-04-03', calories: 2000 }]
    );

    expect(getTrendChartStepSegments(targetPoints, 300, 120, points.length)).toEqual([
      { key: '2026-04-03-level', left: expect.closeTo(150, 5), bottom: 120, width: 100, angle: 0 },
    ]);
  });

  it('builds the exact-value label used by logged-day dot tooltips', () => {
    expect(getTrendPointLabel('Apr 2', '1,842 kcal')).toBe('Apr 2 · 1,842 kcal');
    expect(getTrendPointLabel('Apr 2', '0 kcal', true)).toBe('Apr 2 · 0 kcal');
  });

  it('makes empty-day dot tooltips explicit instead of showing zero calories', () => {
    expect(getTrendPointLabel('Apr 2', '0 kcal', false)).toBe('Apr 2 · No entries');
  });

  it.each([false, true])('keeps the target series distinct when dark mode is %s', (isDark) => {
    const actual = getTrendSeriesStyle('actual', isDark);
    const target = getTrendSeriesStyle('target', isDark);

    expect(target.backgroundColor).not.toBe(actual.backgroundColor);
    expect(target.height).toBeLessThan(actual.height);
  });

  it('scales varying weekly bars across the available height', () => {
    const scale = getWeeklyNutritionBarScale([1800, 1900, 2100, 2400]);
    expect(scale).toEqual({ minCalories: 1740, maxCalories: 2460 });
    expect(
      getWeeklyNutritionBarHeightPercent(1800, scale.minCalories, scale.maxCalories)
    ).toBeCloseTo(8.33, 1);
    expect(
      getWeeklyNutritionBarHeightPercent(2400, scale.minCalories, scale.maxCalories)
    ).toBeCloseTo(91.67, 1);
    expect(getWeeklyNutritionBarHeightPercent(5000, scale.minCalories, scale.maxCalories)).toBe(
      100
    );
    expect(getWeeklyNutritionBarHeightPercent(-200, scale.minCalories, scale.maxCalories)).toBe(0);
  });

  it('keeps identical and zero calorie weeks visible', () => {
    expect(getWeeklyNutritionBarScale(Array(7).fill(2000))).toEqual({
      minCalories: 0,
      maxCalories: 2200,
    });
    expect(getWeeklyNutritionBarScale(Array(7).fill(0))).toEqual({
      minCalories: 0,
      maxCalories: 1,
    });
    expect(getWeeklyNutritionBarHeightPercent(2000, 0, 2200)).toBeCloseTo(90.9, 1);
    expect(getWeeklyNutritionBarHeightPercent(0, 0, 1)).toBe(0);
  });
});
