import { describe, expect, it } from 'vitest';
import { createDefaultSettings } from '../storage/db';
import type { FoodEntry, WeightEntry } from '../types/models';
import {
  buildWeightSeries,
  calculateRecommendedLimits,
  computeBudgetSummary,
  convertWeight,
  scaleMacros,
} from './nutrition';

describe('nutrition utilities', () => {
  it('computes daily and weekly remaining calories & macros accurately', () => {
    const settings = createDefaultSettings('Tester');
    settings.dailyLimits = { calories: 2000, proteinG: 150, carbsG: 200, fatG: 65 };
    settings.weeklyLimits = { calories: 14500, proteinG: 1050, carbsG: 1400, fatG: 455 };
    settings.syncWeeklyFromDaily = false;

    const foods: FoodEntry[] = [
      {
        id: '1',
        logicalDate: '2026-12-14', // Mon
        loggedAt: '2026-12-14T12:00:00Z',
        name: 'Mon meal',
        servingLabel: '1 bowl',
        multiplier: 1,
        calories: 2100,
        proteinG: 160,
        carbsG: 200,
        fatG: 70,
        source: 'manual',
        updatedAt: '2026-12-14T12:00:00Z',
      },
      {
        id: '2',
        logicalDate: '2026-12-17', // Thu
        loggedAt: '2026-12-17T12:00:00Z',
        name: 'Thu meal',
        servingLabel: '1 bowl',
        multiplier: 1,
        calories: 1200,
        proteinG: 100,
        carbsG: 110,
        fatG: 35,
        source: 'manual',
        updatedAt: '2026-12-17T12:00:00Z',
      },
    ];

    const budget = computeBudgetSummary(foods, '2026-12-17', settings);
    expect(budget.dayConsumed.calories).toBe(1200);
    expect(budget.dayRemaining.calories).toBe(800);
    expect(budget.dayRemaining.proteinG).toBe(50);

    expect(budget.weekConsumed.calories).toBe(3300);
    expect(budget.weekRemaining.calories).toBe(11200);
    expect(budget.weekDaysLeft).toBe(4); // Thu, Fri, Sat, Sun
    expect(budget.dailyPaceRemainingCalories).toBe(2800);
  });

  it('builds 7-day rolling weight trend and converts units', () => {
    expect(convertWeight(100, 'kg', 'lbs')).toBeCloseTo(220.5, 1);
    const weights: WeightEntry[] = [
      { logicalDate: '2026-12-10', weight: 184, unit: 'lbs', loggedAt: '', updatedAt: '' },
      { logicalDate: '2026-12-12', weight: 182, unit: 'lbs', loggedAt: '', updatedAt: '' },
      { logicalDate: '2026-12-16', weight: 180, unit: 'lbs', loggedAt: '', updatedAt: '' },
      { logicalDate: '2026-12-18', weight: 179, unit: 'lbs', loggedAt: '', updatedAt: '' },
    ];
    const series = buildWeightSeries(weights, 'lbs');
    expect(series).toHaveLength(4);
    expect(series[0].trend7d).toBe(184);
    expect(series[1].trend7d).toBe(183); // avg(184, 182)
    expect(series[2].trend7d).toBe(182); // avg(184, 182, 180)
    // On Dec 18, Dec 10 is outside 7-day trailing window [Dec 12..Dec 18]
    expect(series[3].trend7d).toBe(180.3); // avg(182, 180, 179) = 180.33
  });

  it('scales macros and calculates TDEE limits cleanly', () => {
    const scaled = scaleMacros(
      { calories: 250, proteinG: 20, carbsG: 30, fatG: 8 },
      1.5,
    );
    expect(scaled).toEqual({ calories: 375, proteinG: 30, carbsG: 45, fatG: 12 });

    const rec = calculateRecommendedLimits({
      age: 30,
      sex: 'male',
      heightCm: 178,
      weightLbs: 180,
      activityLevel: 'light',
      goalDeltaCalories: -500,
    });
    expect(rec.tdee).toBeGreaterThan(2100);
    expect(rec.dailyLimits.calories).toBe(rec.tdee - 500);
    expect(rec.weeklyLimits.calories).toBe(rec.dailyLimits.calories * 7);
  });
});
