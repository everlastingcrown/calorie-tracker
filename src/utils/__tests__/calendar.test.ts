import { calendarMonth, monthAnchor } from '@/utils/calendar';

describe('calendar month', () => {
  it('builds every date and leading weekday space for the selected month', () => {
    expect(calendarMonth('2026-02-19')).toMatchObject({
      leadingBlankCount: 0,
      dates: expect.arrayContaining(['2026-02-01', '2026-02-28']),
    });
    expect(calendarMonth('2026-02-19').dates).toHaveLength(28);
  });

  it('moves between months without skipping from a late-month selection', () => {
    expect(monthAnchor('2026-03-31', -1)).toBe('2026-02-01');
    expect(monthAnchor('2026-01-31', 1)).toBe('2026-02-01');
  });
});
