import { describe, expect, it } from 'vitest';
import {
  addDays,
  addMonths,
  daysRemainingInWeekInclusive,
  formatDisplayDate,
  getLogicalDate,
  getMonthBounds,
  getWeekBounds,
  getYearBounds,
} from './dates';

describe('dates utilities', () => {
  it('treats times before 2:00 AM as previous logical day', () => {
    const lateNight = new Date(2026, 11, 17, 1, 45, 0); // Dec 17 1:45 AM
    expect(getLogicalDate(lateNight, 2)).toBe('2026-12-16');

    const atRollover = new Date(2026, 11, 17, 2, 0, 0); // Dec 17 2:00 AM
    expect(getLogicalDate(atRollover, 2)).toBe('2026-12-17');
  });

  it('computes Monday-start and Sunday-start week bounds accurately', () => {
    // 2026-12-17 is a Thursday
    const mondayWeek = getWeekBounds('2026-12-17', 'monday');
    expect(mondayWeek.start).toBe('2026-12-14');
    expect(mondayWeek.end).toBe('2026-12-20');
    expect(mondayWeek.days).toHaveLength(7);

    const sundayWeek = getWeekBounds('2026-12-17', 'sunday');
    expect(sundayWeek.start).toBe('2026-12-13');
    expect(sundayWeek.end).toBe('2026-12-19');
  });

  it('handles Sunday correctly in Monday-start weeks', () => {
    // 2026-12-20 is a Sunday
    const mondayWeek = getWeekBounds('2026-12-20', 'monday');
    expect(mondayWeek.start).toBe('2026-12-14');
    expect(mondayWeek.end).toBe('2026-12-20');
    expect(daysRemainingInWeekInclusive('2026-12-20', 'monday')).toBe(1);
    expect(daysRemainingInWeekInclusive('2026-12-17', 'monday')).toBe(4);
  });

  it('handles month and year boundaries cleanly', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');

    const month = getMonthBounds('2024-02-10'); // leap year
    expect(month.days).toHaveLength(29);
    expect(month.start).toBe('2024-02-01');
    expect(month.end).toBe('2024-02-29');

    const year = getYearBounds('2026-06-15');
    expect(year.months).toHaveLength(12);
    expect(year.start).toBe('2026-01-01');
    expect(year.end).toBe('2026-12-31');
  });

  it('formats Today / Yesterday / Tomorrow labels', () => {
    expect(formatDisplayDate('2026-12-17', '2026-12-17')).toBe('Today');
    expect(formatDisplayDate('2026-12-16', '2026-12-17')).toBe('Yesterday');
    expect(formatDisplayDate('2026-12-18', '2026-12-17')).toBe('Tomorrow');
  });
});
