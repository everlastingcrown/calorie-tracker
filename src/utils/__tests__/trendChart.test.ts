import { getTrendChartPoints, getTrendChartSegments } from '../trendChart';

describe('trendChart', () => {
  it('scales points against the larger of calories and target', () => {
    const { maxCalories, points } = getTrendChartPoints(
      [
        { date: '2026-04-01', calories: 0 },
        { date: '2026-04-02', calories: 1000 },
        { date: '2026-04-03', calories: 2000 },
      ],
      2500
    );

    expect(maxCalories).toBe(2500);
    expect(points).toEqual([
      { date: '2026-04-01', calories: 0, xPercent: 0, yPercent: 0 },
      { date: '2026-04-02', calories: 1000, xPercent: 50, yPercent: 40 },
      { date: '2026-04-03', calories: 2000, xPercent: 100, yPercent: 80 },
    ]);
  });

  it('builds pixel-perfect connector segments for non-square charts', () => {
    const { points } = getTrendChartPoints(
      [
        { date: '2026-04-01', calories: 0 },
        { date: '2026-04-02', calories: 1000 },
      ],
      null
    );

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
    const { points } = getTrendChartPoints(
      [
        { date: '2026-04-01', calories: 500 },
        { date: '2026-04-02', calories: 1000 },
      ],
      null
    );

    expect(getTrendChartSegments(points, 0, 150)).toEqual([]);
    expect(getTrendChartSegments(points, 300, 0)).toEqual([]);
  });
});
