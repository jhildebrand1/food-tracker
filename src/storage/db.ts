import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  FoodEntry,
  SavedFood,
  SheetMetadata,
  SyncOperation,
  UserIdentity,
  UserSettings,
  WeightEntry,
} from '../types/models';

export interface AccountSnapshot {
  accountId: string;
  settings: UserSettings;
  foodLog: FoodEntry[];
  weightLog: WeightEntry[];
  savedFoods: SavedFood[];
  sheetMeta: SheetMetadata | null;
  lastSyncedAt: string | null;
}

export interface QueuedSyncOperation extends SyncOperation {
  accountId: string;
}

interface MacroLedgerDB extends DBSchema {
  snapshots: {
    key: string;
    value: AccountSnapshot;
  };
  syncQueue: {
    key: string;
    value: QueuedSyncOperation;
    indexes: { byAccount: string };
  };
}

const DB_NAME = 'macroledger-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<MacroLedgerDB>> | null = null;

function getDb(): Promise<IDBPDatabase<MacroLedgerDB>> {
  if (!dbPromise) {
    dbPromise = openDB<MacroLedgerDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('snapshots')) {
          db.createObjectStore('snapshots', { keyPath: 'accountId' });
        }
        if (!db.objectStoreNames.contains('syncQueue')) {
          const store = db.createObjectStore('syncQueue', { keyPath: 'opId' });
          store.createIndex('byAccount', 'accountId', { unique: false });
        }
      },
    });
  }
  return dbPromise;
}

export function createDefaultSettings(displayName = 'Friend'): UserSettings {
  const now = new Date().toISOString();
  return {
    displayName,
    weightUnit: 'lbs',
    weekStartsOn: 'monday',
    dayRolloverHour: 2,
    dailyLimits: {
      calories: 2000,
      proteinG: 150,
      carbsG: 200,
      fatG: 65,
    },
    weeklyLimits: {
      calories: 14000,
      proteinG: 1050,
      carbsG: 1400,
      fatG: 455,
    },
    syncWeeklyFromDaily: true,
    theme: 'system',
    syncGeminiKeyToDrive: true,
    updatedAt: now,
  };
}

export async function loadSnapshot(
  accountId: string,
): Promise<AccountSnapshot | undefined> {
  const db = await getDb();
  return db.get('snapshots', accountId);
}

export async function saveSnapshot(snapshot: AccountSnapshot): Promise<void> {
  const db = await getDb();
  await db.put('snapshots', snapshot);
}

export async function clearAccountData(accountId: string): Promise<void> {
  const db = await getDb();
  await db.delete('snapshots', accountId);
  const ops = await getSyncQueue(accountId);
  const tx = db.transaction('syncQueue', 'readwrite');
  for (const op of ops) {
    await tx.store.delete(op.opId);
  }
  await tx.done;
}

export async function enqueueSyncOp(
  accountId: string,
  op: SyncOperation,
): Promise<void> {
  const db = await getDb();
  await db.put('syncQueue', { ...op, accountId });
}

export async function getSyncQueue(
  accountId: string,
): Promise<QueuedSyncOperation[]> {
  const db = await getDb();
  const ops = await db.getAllFromIndex('syncQueue', 'byAccount', accountId);
  return ops.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function removeSyncOp(opId: string): Promise<void> {
  const db = await getDb();
  await db.delete('syncQueue', opId);
}

const SESSION_KEY = 'macroledger.activeIdentity';
const CLIENT_ID_KEY = 'macroledger.googleClientId';
const GEMINI_KEY_PREFIX = 'macroledger.geminiKey.';

export function loadStoredIdentity(): UserIdentity | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as UserIdentity) : null;
  } catch {
    return null;
  }
}

export function saveStoredIdentity(identity: UserIdentity | null): void {
  try {
    if (!identity) {
      localStorage.removeItem(SESSION_KEY);
    } else {
      localStorage.setItem(SESSION_KEY, JSON.stringify(identity));
    }
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function loadStoredGoogleClientId(): string {
  try {
    return localStorage.getItem(CLIENT_ID_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export function saveStoredGoogleClientId(clientId: string): void {
  try {
    const trimmed = clientId.trim();
    if (!trimmed) {
      localStorage.removeItem(CLIENT_ID_KEY);
    } else {
      localStorage.setItem(CLIENT_ID_KEY, trimmed);
    }
  } catch {
    // Ignore storage failures
  }
}

export function loadLocalGeminiKey(accountId: string): string {
  try {
    return (
      localStorage.getItem(`${GEMINI_KEY_PREFIX}${accountId}`)?.trim() ?? ''
    );
  } catch {
    return '';
  }
}

export function saveLocalGeminiKey(accountId: string, apiKey: string): void {
  try {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      localStorage.removeItem(`${GEMINI_KEY_PREFIX}${accountId}`);
    } else {
      localStorage.setItem(`${GEMINI_KEY_PREFIX}${accountId}`, trimmed);
    }
  } catch {
    // Ignore storage failures
  }
}
