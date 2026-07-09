import { formatLocalDate, parseLocalDate } from '@/utils/date';

export interface CalendarMonth {
  label: string;
  leadingBlankCount: number;
  dates: string[];
}

export function monthAnchor(date: string, offset = 0): string {
  const anchor = parseLocalDate(date);
  anchor.setDate(1);
  anchor.setMonth(anchor.getMonth() + offset);
  return formatLocalDate(anchor);
}

export function calendarMonth(anchor: string): CalendarMonth {
  const first = parseLocalDate(monthAnchor(anchor));
  const afterLast = new Date(first);
  afterLast.setMonth(afterLast.getMonth() + 1);

  const dates: string[] = [];
  for (const date = new Date(first); date < afterLast; date.setDate(date.getDate() + 1)) {
    dates.push(formatLocalDate(date));
  }

  return {
    label: first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
    leadingBlankCount: first.getDay(),
    dates,
  };
}
