import {
  dateOffset,
  formatLocalDate,
  isInWeek,
  isValidLocalDateString,
  localDateString,
  parseLocalDate,
  weekStartDate,
} from '../date';

describe('date utilities', () => {
  it('formats local dates as YYYY-MM-DD', () => {
    expect(formatLocalDate(new Date(2026, 3, 8))).toBe('2026-04-08');
    expect(localDateString(new Date(2026, 0, 2))).toBe('2026-01-02');
  });

  it('parses date-only strings at local midnight', () => {
    const date = parseLocalDate('2026-04-08');

    expect(date.getFullYear()).toBe(2026);
    expect(date.getMonth()).toBe(3);
    expect(date.getDate()).toBe(8);
    expect(date.getHours()).toBe(0);
  });

  it('validates strict local date strings', () => {
    expect(isValidLocalDateString('2026-06-23')).toBe(true);
    expect(isValidLocalDateString('2026-6-23')).toBe(false);
    expect(isValidLocalDateString('2026-02-30')).toBe(false);
    expect(isValidLocalDateString('not-a-date')).toBe(false);
  });

  it('offsets local dates across month and year boundaries', () => {
    expect(dateOffset('2026-03-01', -1)).toBe('2026-02-28');
    expect(dateOffset('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('checks rolling seven-day windows ending on the selected date', () => {
    expect(weekStartDate('2026-04-08')).toBe('2026-04-02');
    expect(isInWeek('2026-04-02', '2026-04-08')).toBe(true);
    expect(isInWeek('2026-04-08', '2026-04-08')).toBe(true);
    expect(isInWeek('2026-04-01', '2026-04-08')).toBe(false);
    expect(isInWeek('2026-04-09', '2026-04-08')).toBe(false);
  });
});
