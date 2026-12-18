import { describe, expect, it } from 'vitest';
import { parseGeminiFoodResponse } from './gemini';
import { normalizeOffProduct } from './openFoodFacts';
import {
  parseFoodRows,
  parseSavedFoodRows,
  parseSettingsRows,
  parseWeightRows,
  serializeFoodRow,
  serializeSavedFoodRow,
  serializeSettingsRows,
  serializeWeightRow,
} from './googleSheets';
import { createDefaultSettings } from '../storage/db';
import { coalesceOperations } from '../storage/syncEngine';

describe('API parsers & Google Sheets serialization', () => {
  it('normalizes Open Food Facts serving vs 100g products', () => {
    const withServing = normalizeOffProduct(
      {
        code: '0123456',
        product_name: 'Greek Yogurt',
        brands: 'Chobani, Other',
        serving_size: '150g',
        nutriments: {
          'energy-kcal_serving': 120,
          proteins_serving: 14,
          carbohydrates_serving: 6,
          fat_serving: 4,
        },
      },
      'barcode',
    );
    expect(withServing).toMatchObject({
      name: 'Chobani — Greek Yogurt',
      servingLabel: '150g',
      calories: 120,
      proteinG: 14,
      carbsG: 6,
      fatG: 4,
      barcode: '0123456',
    });

    const fallback100g = normalizeOffProduct(
      {
        code: '999',
        product_name: 'Rolled Oats',
        nutriments: {
          energy_100g: 1580,
          proteins_100g: 13.5,
          carbohydrates_100g: 66,
          fat_100g: 7,
        },
      },
      'search',
    );
    expect(fallback100g?.servingLabel).toBe('100g');
    expect(fallback100g?.calories).toBe(Math.round(1580 / 4.184));
  });

  it('parses fenced or plain Gemini JSON responses into multi-item drafts', () => {
    const fenced = `\`\`\`json
    {
      "items": [
        {
          "name": "Scrambled Eggs",
          "servingLabel": "2 large",
          "calories": 180,
          "proteinG": 12.4,
          "carbsG": 1.2,
          "fatG": 13.5,
          "assumptions": "cooked with 1 tsp oil"
        },
        {
          "name": "Sourdough Toast",
          "servingLabel": "1 slice",
          "calories": 130,
          "proteinG": 4,
          "carbsG": 25,
          "fatG": 1
        }
      ]
    }
    \`\`\``;
    const parsed = parseGeminiFoodResponse(fenced);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].selected).toBe(true);
    expect(parsed[0].calories).toBe(180);
    expect(parsed[1].name).toBe('Sourdough Toast');
  });

  it('round-trips settings, food rows, weight rows, and saved foods for Google Sheets', () => {
    const settings = createDefaultSettings('Jordan');
    settings.weightUnit = 'kg';
    settings.syncWeeklyFromDaily = false;
    settings.weeklyLimits.calories = 15000;
    const serializedSettings = serializeSettingsRows(settings);
    const parsedSettings = parseSettingsRows(serializedSettings, 'Fallback');
    expect(parsedSettings.displayName).toBe('Jordan');
    expect(parsedSettings.weightUnit).toBe('kg');
    expect(parsedSettings.weeklyLimits.calories).toBe(15000);

    const food = {
      id: 'f-1',
      logicalDate: '2026-12-17',
      loggedAt: '2026-12-17T12:00:00Z',
      name: 'Chicken Bowl',
      servingLabel: '1 bowl',
      multiplier: 1.5,
      calories: 600,
      proteinG: 50,
      carbsG: 60,
      fatG: 16,
      source: 'gemini' as const,
      updatedAt: '2026-12-17T12:00:00Z',
    };
    const [parsedFood] = parseFoodRows([serializeFoodRow(food).map(String)]);
    expect(parsedFood).toMatchObject(food);

    const weight = {
      logicalDate: '2026-12-17',
      weight: 181.4,
      unit: 'lbs' as const,
      loggedAt: '2026-12-17T08:00:00Z',
      updatedAt: '2026-12-17T08:00:00Z',
    };
    const [parsedWeight] = parseWeightRows([serializeWeightRow(weight).map(String)]);
    expect(parsedWeight).toMatchObject(weight);

    const saved = {
      id: 'sf-1',
      name: 'Protein Shake',
      defaultServingLabel: '1 scoop',
      calories: 130,
      proteinG: 25,
      carbsG: 3,
      fatG: 1.5,
      useCount: 4,
      lastUsedAt: '2026-12-17T10:00:00Z',
      source: 'barcode' as const,
    };
    const [parsedSaved] = parseSavedFoodRows([serializeSavedFoodRow(saved).map(String)]);
    expect(parsedSaved).toMatchObject(saved);
  });

  it('coalesces duplicate offline queue operations by entity', () => {
    const ops = coalesceOperations([
      {
        opId: '1',
        type: 'upsert_food',
        entityId: 'food-a',
        payload: { v: 1 },
        createdAt: '2026-12-17T10:00:00Z',
      },
      {
        opId: '2',
        type: 'upsert_food',
        entityId: 'food-a',
        payload: { v: 2 },
        createdAt: '2026-12-17T10:01:00Z',
      },
      {
        opId: '3',
        type: 'delete_food',
        entityId: 'food-b',
        payload: null,
        createdAt: '2026-12-17T10:02:00Z',
      },
    ]);
    expect(ops).toHaveLength(2);
    expect(ops[0].opId).toBe('2');
    expect(ops[1].opId).toBe('3');
  });
});
