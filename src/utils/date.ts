export function formatLocalDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function localDateString(date = new Date()): string {
  return formatLocalDate(date);
}

export function isValidLocalDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = parseLocalDate(value);
  return !Number.isNaN(parsed.getTime()) && formatLocalDate(parsed) === value;
}

export function parseLocalDate(date: string): Date {
  return new Date(`${date}T00:00:00`);
}

export function dateOffset(date: string, days: number): string {
  const next = parseLocalDate(date);
  next.setDate(next.getDate() + days);
  return formatLocalDate(next);
}

export function weekStartDate(endDate: string): string {
  return dateOffset(endDate, -6);
}

export function isInWeek(date: string, endDate: string): boolean {
  return date >= weekStartDate(endDate) && date <= endDate;
}
