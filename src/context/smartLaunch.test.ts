import { describe, expect, it } from 'vitest';
import { computeInitialTab } from './AppStateContext';
import type { FoodEntry } from '../types/models';

describe('smart launch routing', () => {
  const sampleEntry: FoodEntry = {
    id: 'f1',
    logicalDate: '2026-12-17',
    loggedAt: '2026-12-17T09:00:00Z',
    name: 'Eggs',
    servingLabel: '2 eggs',
    multiplier: 1,
    calories: 150,
    proteinG: 12,
    carbsG: 1,
    fatG: 10,
    source: 'manual',
    updatedAt: '2026-12-17T09:00:00Z',
  };

  it('opens Today dashboard when no food has been logged today yet', () => {
    expect(computeInitialTab([sampleEntry], '2026-12-18')).toBe('today');
    expect(computeInitialTab([], '2026-12-17')).toBe('today');
  });

  it('opens Add Data straight away once food is logged for today', () => {
    expect(computeInitialTab([sampleEntry], '2026-12-17')).toBe('add');
  });
});
