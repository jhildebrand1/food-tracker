import type { FoodEntry, SavedFood, WeightEntry } from '../types/models';
import { addDays, getLogicalDate } from '../utils/dates';
import { createDefaultSettings, type AccountSnapshot } from './db';

/**
 * Creates a small realistic sample dataset for Local Demo Mode (accountId: 'local-demo')
 * up to yesterday so the user sees Trends charts immediately while keeping Today open
 * for the smart morning check-in flow.
 */
export function createDemoSnapshot(): AccountSnapshot {
  const today = getLogicalDate(new Date(), 2);
  const nowIso = new Date().toISOString();

  const savedFoods: SavedFood[] = [
    {
      id: 'sf-eggs',
      name: 'Scrambled Eggs (3 large)',
      defaultServingLabel: '3 eggs',
      calories: 230,
      proteinG: 19,
      carbsG: 2,
      fatG: 16,
      useCount: 7,
      lastUsedAt: nowIso,
      source: 'recent',
    },
    {
      id: 'sf-yogurt',
      name: 'Greek Yogurt + Berries',
      defaultServingLabel: '1 bowl (220g)',
      calories: 210,
      proteinG: 22,
      carbsG: 20,
      fatG: 4,
      useCount: 5,
      lastUsedAt: nowIso,
      source: 'recent',
    },
    {
      id: 'sf-chicken-bowl',
      name: 'Grilled Chicken Rice Bowl',
      defaultServingLabel: '1 bowl',
      calories: 640,
      proteinG: 52,
      carbsG: 66,
      fatG: 18,
      useCount: 4,
      lastUsedAt: nowIso,
      source: 'gemini',
    },
    {
      id: 'sf-salmon',
      name: 'Salmon, Roasted Potatoes & Broccoli',
      defaultServingLabel: '1 plate',
      calories: 690,
      proteinG: 46,
      carbsG: 54,
      fatG: 31,
      useCount: 3,
      lastUsedAt: nowIso,
      source: 'gemini',
    },
    {
      id: 'sf-protein-shake',
      name: 'Whey Protein Shake',
      defaultServingLabel: '1 scoop + water',
      calories: 130,
      proteinG: 25,
      carbsG: 3,
      fatG: 1.5,
      useCount: 6,
      lastUsedAt: nowIso,
      source: 'barcode',
    },
  ];

  const weightValues = [184.2, 183.8, 184.1, 183.4, 182.9, 183.2, 182.6, 182.1];
  const weightLog: WeightEntry[] = weightValues.map((weight, idx) => {
    const logicalDate = addDays(today, -(weightValues.length - idx));
    return {
      logicalDate,
      weight,
      unit: 'lbs',
      loggedAt: `${logicalDate}T08:00:00.000Z`,
      updatedAt: nowIso,
    };
  });

  const foodLog: FoodEntry[] = [];
  for (let offset = 7; offset >= 1; offset -= 1) {
    const day = addDays(today, -offset);
    const items = [savedFoods[0], savedFoods[2], savedFoods[4], savedFoods[3]];
    items.forEach((food, itemIdx) => {
      if (offset % 2 === 0 && itemIdx === 2) return; // vary daily intake naturally
      foodLog.push({
        id: `demo-${day}-${itemIdx}`,
        logicalDate: day,
        loggedAt: `${day}T${String(9 + itemIdx * 4).padStart(2, '0')}:15:00.000Z`,
        name: food.name,
        servingLabel: food.defaultServingLabel,
        multiplier: 1,
        calories: food.calories,
        proteinG: food.proteinG,
        carbsG: food.carbsG,
        fatG: food.fatG,
        source: food.source,
        updatedAt: nowIso,
      });
    });
  }

  return {
    accountId: 'local-demo',
    settings: createDefaultSettings('Demo User'),
    foodLog,
    weightLog,
    savedFoods,
    sheetMeta: null,
    lastSyncedAt: null,
  };
}
