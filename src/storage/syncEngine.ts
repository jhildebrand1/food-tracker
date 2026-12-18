import type {
  FoodEntry,
  SavedFood,
  SyncOperation,
  UserSettings,
  WeightEntry,
} from '../types/models';
import {
  applySyncOperationToSheet,
  ensureWorkspaceSheet,
  fetchSheetSnapshot,
  GoogleAuthExpiredError,
  readAppDataGeminiKey,
  writeAppDataGeminiKey,
} from '../services/googleSheets';
import {
  type AccountSnapshot,
  createDefaultSettings,
  enqueueSyncOp,
  getSyncQueue,
  loadLocalGeminiKey,
  loadSnapshot,
  removeSyncOp,
  saveLocalGeminiKey,
  saveSnapshot,
} from './db';

/**
 * Coalesces redundant queued operations for the same entity before hitting Google Sheets
 * (e.g. multiple updates to the same food item or settings while offline).
 */
export function coalesceOperations(
  ops: ReadonlyArray<SyncOperation>,
): SyncOperation[] {
  const byKey = new Map<string, SyncOperation>();
  for (const op of ops) {
    const dedupeKey =
      op.type === 'save_settings'
        ? 'save_settings'
        : op.type === 'upsert_food' || op.type === 'delete_food'
          ? `food:${op.entityId}`
          : op.type === 'upsert_weight' || op.type === 'delete_weight'
            ? `weight:${op.entityId}`
            : `${op.type}:${op.entityId}`;
    byKey.set(dedupeKey, op);
  }
  return Array.from(byKey.values()).sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  );
}

export async function bootstrapGoogleAccount(params: {
  accountId: string;
  defaultDisplayName: string;
  accessToken: string;
}): Promise<{ snapshot: AccountSnapshot; geminiKeySynced?: string }> {
  const { accountId, defaultDisplayName, accessToken } = params;
  const localExisting = await loadSnapshot(accountId);
  const sheetMeta = await ensureWorkspaceSheet(accessToken);

  // Flush any pending local edits first before pulling remote state
  const pendingOps = await getSyncQueue(accountId);
  if (pendingOps.length > 0) {
    for (const op of coalesceOperations(pendingOps)) {
      await applySyncOperationToSheet(accessToken, sheetMeta.spreadsheetId, op);
    }
    for (const op of pendingOps) {
      await removeSyncOp(op.opId);
    }
  }

  const remote = await fetchSheetSnapshot(
    accessToken,
    sheetMeta.spreadsheetId,
    defaultDisplayName,
  );

  let settings = remote.settings;
  if (!remote.hasRemoteSettings) {
    settings =
      localExisting?.settings ?? createDefaultSettings(defaultDisplayName);
    await applySyncOperationToSheet(accessToken, sheetMeta.spreadsheetId, {
      opId: `init-settings-${Date.now()}`,
      type: 'save_settings',
      entityId: 'settings',
      payload: settings,
      createdAt: new Date().toISOString(),
    });
  }

  const snapshot: AccountSnapshot = {
    accountId,
    settings,
    foodLog: remote.foodLog,
    weightLog: remote.weightLog,
    savedFoods: remote.savedFoods,
    sheetMeta,
    lastSyncedAt: new Date().toISOString(),
  };
  await saveSnapshot(snapshot);

  // Sync Gemini API key via hidden Drive AppData if enabled
  let geminiKeySynced: string | undefined;
  if (settings.syncGeminiKeyToDrive) {
    const localKey = loadLocalGeminiKey(accountId);
    const remoteKey = await readAppDataGeminiKey(accessToken).catch(() => null);
    if (!localKey && remoteKey) {
      saveLocalGeminiKey(accountId, remoteKey);
      geminiKeySynced = remoteKey;
    } else if (localKey && localKey !== remoteKey) {
      await writeAppDataGeminiKey(accessToken, localKey).catch(() => undefined);
    }
  }

  return { snapshot, geminiKeySynced };
}

export async function flushPendingSync(params: {
  accountId: string;
  spreadsheetId: string;
  accessToken: string;
}): Promise<{ flushedCount: number }> {
  const { accountId, spreadsheetId, accessToken } = params;
  const rawOps = await getSyncQueue(accountId);
  if (rawOps.length === 0) return { flushedCount: 0 };

  const ops = coalesceOperations(rawOps);
  for (const op of ops) {
    await applySyncOperationToSheet(accessToken, spreadsheetId, op);
  }
  for (const raw of rawOps) {
    await removeSyncOp(raw.opId);
  }

  const snap = await loadSnapshot(accountId);
  if (snap) {
    await saveSnapshot({ ...snap, lastSyncedAt: new Date().toISOString() });
  }
  return { flushedCount: ops.length };
}

export async function queueMutation(
  accountId: string,
  op: Omit<SyncOperation, 'opId' | 'createdAt'>,
): Promise<SyncOperation> {
  const fullOp: SyncOperation = {
    ...op,
    opId: `op-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: new Date().toISOString(),
  };
  await enqueueSyncOp(accountId, fullOp);
  return fullOp;
}

export function isAuthOrOfflineError(err: unknown): 'auth' | 'offline' | 'other' {
  if (err instanceof GoogleAuthExpiredError) return 'auth';
  if (typeof navigator !== 'undefined' && !navigator.onLine) return 'offline';
  if (err instanceof TypeError && /fetch|network/i.test(err.message)) {
    return 'offline';
  }
  return 'other';
}

export function buildUpdatedSavedFoodList(
  current: ReadonlyArray<SavedFood>,
  entry: FoodEntry,
): { list: SavedFood[]; updated: SavedFood } {
  const matchIdx = current.findIndex((sf) => {
    if (entry.barcode && sf.barcode && sf.barcode === entry.barcode) return true;
    return sf.name.toLowerCase() === entry.name.toLowerCase();
  });

  const factor = entry.multiplier > 0 ? entry.multiplier : 1;
  const perServingCalories = Math.round(entry.calories / factor);
  const perServingP = Math.round((entry.proteinG / factor) * 10) / 10;
  const perServingC = Math.round((entry.carbsG / factor) * 10) / 10;
  const perServingF = Math.round((entry.fatG / factor) * 10) / 10;
  const now = new Date().toISOString();

  if (matchIdx >= 0) {
    const existing = current[matchIdx];
    const updated: SavedFood = {
      ...existing,
      useCount: existing.useCount + 1,
      lastUsedAt: now,
      calories: perServingCalories,
      proteinG: perServingP,
      carbsG: perServingC,
      fatG: perServingF,
      defaultServingLabel: entry.servingLabel || existing.defaultServingLabel,
      barcode: entry.barcode || existing.barcode,
    };
    const next = [...current];
    next[matchIdx] = updated;
    return { list: next, updated };
  }

  const created: SavedFood = {
    id: `sf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: entry.name,
    defaultServingLabel: entry.servingLabel || '1 serving',
    calories: perServingCalories,
    proteinG: perServingP,
    carbsG: perServingC,
    fatG: perServingF,
    barcode: entry.barcode,
    useCount: 1,
    lastUsedAt: now,
    source: entry.source,
  };
  return { list: [created, ...current], updated: created };
}

export function upsertWeightInList(
  current: ReadonlyArray<WeightEntry>,
  entry: WeightEntry,
): WeightEntry[] {
  const filtered = current.filter((w) => w.logicalDate !== entry.logicalDate);
  return [...filtered, entry].sort((a, b) =>
    a.logicalDate.localeCompare(b.logicalDate),
  );
}

export function mergeSettings(
  prev: UserSettings,
  patch: Partial<UserSettings>,
): UserSettings {
  const next: UserSettings = {
    ...prev,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  if (next.syncWeeklyFromDaily) {
    next.weeklyLimits = {
      calories: Math.round(next.dailyLimits.calories * 7),
      proteinG: Math.round(next.dailyLimits.proteinG * 7 * 10) / 10,
      carbsG: Math.round(next.dailyLimits.carbsG * 7 * 10) / 10,
      fatG: Math.round(next.dailyLimits.fatG * 7 * 10) / 10,
    };
  }
  return next;
}
