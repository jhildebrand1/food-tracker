import type {
  FoodEntry,
  MacroTotals,
  TdeeProfile,
  UserSettings,
  WeightEntry,
  WeightUnit,
} from '../types/models';
import {
  addDays,
  daysRemainingInWeekInclusive,
  getWeekBounds,
} from './dates';

export const EMPTY_MACROS: MacroTotals = {
  calories: 0,
  proteinG: 0,
  carbsG: 0,
  fatG: 0,
};

export function sumMacros(entries: ReadonlyArray<MacroTotals>): MacroTotals {
  return entries.reduce<MacroTotals>(
    (acc, item) => ({
      calories: Math.round((acc.calories + (Number(item.calories) || 0)) * 10) / 10,
      proteinG: Math.round((acc.proteinG + (Number(item.proteinG) || 0)) * 10) / 10,
      carbsG: Math.round((acc.carbsG + (Number(item.carbsG) || 0)) * 10) / 10,
      fatG: Math.round((acc.fatG + (Number(item.fatG) || 0)) * 10) / 10,
    }),
    { ...EMPTY_MACROS },
  );
}

export function scaleMacros(
  base: MacroTotals,
  multiplier: number,
): MacroTotals {
  const factor = Number.isFinite(multiplier) && multiplier > 0 ? multiplier : 1;
  return {
    calories: Math.round(base.calories * factor),
    proteinG: Math.round(base.proteinG * factor * 10) / 10,
    carbsG: Math.round(base.carbsG * factor * 10) / 10,
    fatG: Math.round(base.fatG * factor * 10) / 10,
  };
}

export function computeRemaining(
  limit: MacroTotals,
  consumed: MacroTotals,
): MacroTotals {
  return {
    calories: Math.round((limit.calories - consumed.calories) * 10) / 10,
    proteinG: Math.round((limit.proteinG - consumed.proteinG) * 10) / 10,
    carbsG: Math.round((limit.carbsG - consumed.carbsG) * 10) / 10,
    fatG: Math.round((limit.fatG - consumed.fatG) * 10) / 10,
  };
}

export interface BudgetSummary {
  dayConsumed: MacroTotals;
  dayRemaining: MacroTotals;
  weekConsumed: MacroTotals;
  weekRemaining: MacroTotals;
  weekDaysLeft: number;
  dailyPaceRemainingCalories: number;
  weekStart: string;
  weekEnd: string;
}

export function computeBudgetSummary(
  foodLog: ReadonlyArray<FoodEntry>,
  referenceDate: string,
  settings: UserSettings,
): BudgetSummary {
  const { start: weekStart, end: weekEnd } = getWeekBounds(
    referenceDate,
    settings.weekStartsOn,
  );
  const dayFoods = foodLog.filter((f) => f.logicalDate === referenceDate);
  const weekFoods = foodLog.filter(
    (f) => f.logicalDate >= weekStart && f.logicalDate <= weekEnd,
  );

  const dayConsumed = sumMacros(dayFoods);
  const weekConsumed = sumMacros(weekFoods);
  const dayRemaining = computeRemaining(settings.dailyLimits, dayConsumed);
  const weekRemaining = computeRemaining(settings.weeklyLimits, weekConsumed);
  const weekDaysLeft = daysRemainingInWeekInclusive(
    referenceDate,
    settings.weekStartsOn,
  );
  const dailyPaceRemainingCalories = Math.round(
    weekRemaining.calories / Math.max(1, weekDaysLeft),
  );

  return {
    dayConsumed,
    dayRemaining,
    weekConsumed,
    weekRemaining,
    weekDaysLeft,
    dailyPaceRemainingCalories,
    weekStart,
    weekEnd,
  };
}

export function convertWeight(
  value: number,
  from: WeightUnit,
  to: WeightUnit,
): number {
  if (from === to) return Math.round(value * 10) / 10;
  const converted = from === 'lbs' ? value * 0.45359237 : value / 0.45359237;
  return Math.round(converted * 10) / 10;
}

export interface WeightPointWithTrend {
  logicalDate: string;
  weight: number;
  trend7d: number;
}

/**
 * Computes raw weights converted to `targetUnit` along with a 7-day rolling average
 * (centered on trailing 7 calendar days up to each entry date).
 */
export function buildWeightSeries(
  weights: ReadonlyArray<WeightEntry>,
  targetUnit: WeightUnit,
): WeightPointWithTrend[] {
  const sorted = [...weights]
    .sort((a, b) => a.logicalDate.localeCompare(b.logicalDate))
    .map((w) => ({
      logicalDate: w.logicalDate,
      weight: convertWeight(w.weight, w.unit, targetUnit),
    }));

  return sorted.map((point, idx) => {
    const windowStart = addDays(point.logicalDate, -6);
    const windowValues: number[] = [];
    for (let i = idx; i >= 0; i -= 1) {
      if (sorted[i].logicalDate < windowStart) break;
      windowValues.push(sorted[i].weight);
    }
    const avg =
      windowValues.reduce((sum, val) => sum + val, 0) /
      Math.max(1, windowValues.length);
    return {
      logicalDate: point.logicalDate,
      weight: point.weight,
      trend7d: Math.round(avg * 10) / 10,
    };
  });
}

const ACTIVITY_MULTIPLIERS: Record<TdeeProfile['activityLevel'], number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

/**
 * Mifflin-St Jeor TDEE estimate + suggested macro split (~30% protein, 40% carbs, 30% fat,
 * clamped to realistic minimum protein per lb of bodyweight).
 */
export function calculateRecommendedLimits(profile: TdeeProfile): {
  bmr: number;
  tdee: number;
  dailyLimits: MacroTotals;
  weeklyLimits: MacroTotals;
} {
  const weightKg = profile.weightLbs * 0.45359237;
  const sexOffset = profile.sex === 'male' ? 5 : -161;
  const bmr = Math.round(
    10 * weightKg + 6.25 * profile.heightCm - 5 * profile.age + sexOffset,
  );
  const tdee = Math.round(
    bmr * ACTIVITY_MULTIPLIERS[profile.activityLevel],
  );
  const targetCalories = Math.max(
    1200,
    Math.round(tdee + profile.goalDeltaCalories),
  );

  // Protein: ~0.8g/lb capped so it stays balanced within calorie target
  const minProteinG = Math.round(profile.weightLbs * 0.75);
  const proteinG = Math.min(
    Math.round((targetCalories * 0.4) / 4),
    Math.max(minProteinG, Math.round((targetCalories * 0.3) / 4)),
  );
  const fatG = Math.round((targetCalories * 0.28) / 9);
  const remainingCals = Math.max(0, targetCalories - proteinG * 4 - fatG * 9);
  const carbsG = Math.round(remainingCals / 4);

  const dailyLimits: MacroTotals = {
    calories: targetCalories,
    proteinG,
    carbsG,
    fatG,
  };
  const weeklyLimits: MacroTotals = {
    calories: targetCalories * 7,
    proteinG: proteinG * 7,
    carbsG: carbsG * 7,
    fatG: fatG * 7,
  };

  return { bmr, tdee, dailyLimits, weeklyLimits };
}

export function macroCaloriePercentages(macros: MacroTotals): {
  proteinPct: number;
  carbsPct: number;
  fatPct: number;
} {
  const pCals = Math.max(0, macros.proteinG) * 4;
  const cCals = Math.max(0, macros.carbsG) * 4;
  const fCals = Math.max(0, macros.fatG) * 9;
  const total = pCals + cCals + fCals;
  if (total <= 0) return { proteinPct: 0, carbsPct: 0, fatPct: 0 };
  const proteinPct = Math.round((pCals / total) * 100);
  const carbsPct = Math.round((cCals / total) * 100);
  const fatPct = Math.max(0, 100 - proteinPct - carbsPct);
  return { proteinPct, carbsPct, fatPct };
}
