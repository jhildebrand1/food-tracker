import type { WeekStartDay } from '../types/models';

const PAD = (n: number): string => String(n).padStart(2, '0');

export function formatLocalYmd(date: Date): string {
  return `${date.getFullYear()}-${PAD(date.getMonth() + 1)}-${PAD(date.getDate())}`;
}

export function parseLocalYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

/**
 * Returns the logical date (YYYY-MM-DD) for a timestamp.
 * Hours before `rolloverHour` (default 2 AM) belong to the previous calendar day.
 */
export function getLogicalDate(
  now: Date = new Date(),
  rolloverHour = 2,
): string {
  const effective = new Date(now.getTime());
  if (effective.getHours() < rolloverHour) {
    effective.setDate(effective.getDate() - 1);
  }
  return formatLocalYmd(effective);
}

export function addDays(ymd: string, deltaDays: number): string {
  const dt = parseLocalYmd(ymd);
  dt.setDate(dt.getDate() + deltaDays);
  return formatLocalYmd(dt);
}

export function addMonths(ymd: string, deltaMonths: number): string {
  const dt = parseLocalYmd(ymd);
  const originalDay = dt.getDate();
  dt.setDate(1);
  dt.setMonth(dt.getMonth() + deltaMonths);
  const daysInTargetMonth = new Date(
    dt.getFullYear(),
    dt.getMonth() + 1,
    0,
  ).getDate();
  dt.setDate(Math.min(originalDay, daysInTargetMonth));
  return formatLocalYmd(dt);
}

export function addYears(ymd: string, deltaYears: number): string {
  return addMonths(ymd, deltaYears * 12);
}

export function getWeekBounds(
  ymd: string,
  weekStartsOn: WeekStartDay = 'monday',
): { start: string; end: string; days: string[] } {
  const dt = parseLocalYmd(ymd);
  const dayOfWeek = dt.getDay(); // 0=Sun..6=Sat
  const startOffset =
    weekStartsOn === 'monday' ? (dayOfWeek === 0 ? -6 : 1 - dayOfWeek) : -dayOfWeek;
  const start = addDays(ymd, startOffset);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  return { start, end: days[6], days };
}

export function getMonthBounds(ymd: string): {
  start: string;
  end: string;
  days: string[];
  label: string;
} {
  const dt = parseLocalYmd(ymd);
  const year = dt.getFullYear();
  const month = dt.getMonth();
  const totalDays = new Date(year, month + 1, 0).getDate();
  const days = Array.from({ length: totalDays }, (_, i) =>
    formatLocalYmd(new Date(year, month, i + 1, 12, 0, 0, 0)),
  );
  const label = dt.toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });
  return { start: days[0], end: days[days.length - 1], days, label };
}

export interface MonthSlice {
  monthKey: string; // YYYY-MM
  label: string;
  start: string;
  end: string;
  daysCount: number;
}

export function getYearBounds(ymd: string): {
  year: number;
  start: string;
  end: string;
  months: MonthSlice[];
} {
  const year = parseLocalYmd(ymd).getFullYear();
  const months: MonthSlice[] = Array.from({ length: 12 }, (_, m) => {
    const daysCount = new Date(year, m + 1, 0).getDate();
    const start = `${year}-${PAD(m + 1)}-01`;
    const end = `${year}-${PAD(m + 1)}-${PAD(daysCount)}`;
    const label = new Date(year, m, 1, 12).toLocaleDateString(undefined, {
      month: 'short',
    });
    return { monthKey: `${year}-${PAD(m + 1)}`, label, start, end, daysCount };
  });
  return {
    year,
    start: `${year}-01-01`,
    end: `${year}-12-31`,
    months,
  };
}

export function daysRemainingInWeekInclusive(
  ymd: string,
  weekStartsOn: WeekStartDay = 'monday',
): number {
  const { days } = getWeekBounds(ymd, weekStartsOn);
  const idx = days.indexOf(ymd);
  return idx >= 0 ? days.length - idx : 1;
}

export function formatDisplayDate(
  ymd: string,
  todayLogical: string,
  includeWeekday = true,
): string {
  if (ymd === todayLogical) return 'Today';
  if (ymd === addDays(todayLogical, -1)) return 'Yesterday';
  if (ymd === addDays(todayLogical, 1)) return 'Tomorrow';
  const dt = parseLocalYmd(ymd);
  return dt.toLocaleDateString(undefined, {
    weekday: includeWeekday ? 'short' : undefined,
    month: 'short',
    day: 'numeric',
    year:
      dt.getFullYear() !== parseLocalYmd(todayLogical).getFullYear()
        ? 'numeric'
        : undefined,
  });
}

export function formatShortDayLabel(ymd: string): string {
  return parseLocalYmd(ymd).toLocaleDateString(undefined, {
    weekday: 'short',
  });
}

export function formatMonthDay(ymd: string): string {
  return parseLocalYmd(ymd).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function formatTimeShort(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  return dt.toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}
