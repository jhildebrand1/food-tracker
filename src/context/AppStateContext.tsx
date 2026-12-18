import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  AddEntryMode,
  AppTab,
  FoodCandidate,
  FoodEntry,
  SavedFood,
  SheetMetadata,
  SyncStatus,
  UserIdentity,
  UserSettings,
  WeightEntry,
} from '../types/models';
import {
  clearAccountData,
  createDefaultSettings,
  getSyncQueue,
  loadLocalGeminiKey,
  loadSnapshot,
  loadStoredGoogleClientId,
  loadStoredIdentity,
  saveLocalGeminiKey,
  saveSnapshot,
  saveStoredGoogleClientId,
  saveStoredIdentity,
  type AccountSnapshot,
} from '../storage/db';
import { createDemoSnapshot } from '../storage/demoSeed';
import {
  bootstrapGoogleAccount,
  buildUpdatedSavedFoodList,
  flushPendingSync,
  isAuthOrOfflineError,
  mergeSettings,
  queueMutation,
  upsertWeightInList,
} from '../storage/syncEngine';
import {
  fetchGoogleUserInfo,
  getEffectiveGoogleClientId,
  requestGoogleAccessToken,
  revokeGoogleToken,
} from '../services/googleAuth';
import {
  readAppDataGeminiKey,
  writeAppDataGeminiKey,
} from '../services/googleSheets';
import { getLogicalDate } from '../utils/dates';
import { scaleMacros } from '../utils/nutrition';

export function computeInitialTab(
  foodLog: ReadonlyArray<FoodEntry>,
  todayLogical: string,
): AppTab {
  const hasFoodToday = foodLog.some((f) => f.logicalDate === todayLogical);
  return hasFoodToday ? 'add' : 'today';
}

interface DateGuardPrompt {
  targetDate: string;
  actionLabel: string;
  onConfirm: (chosenDate: string) => void;
  onCancel: () => void;
}

interface AppStateContextValue {
  isBooting: boolean;
  identity: UserIdentity | null;
  googleClientId: string;
  setGoogleClientId: (clientId: string) => void;
  accessToken: string | null;
  sheetMeta: SheetMetadata | null;
  syncStatus: SyncStatus;
  pendingSyncCount: number;
  syncError: string | null;
  lastSyncedAt: string | null;

  settings: UserSettings;
  foodLog: FoodEntry[];
  weightLog: WeightEntry[];
  savedFoods: SavedFood[];
  geminiApiKey: string;
  setGeminiApiKey: (key: string) => Promise<void>;

  todayLogical: string;
  selectedDate: string;
  setSelectedDate: (ymd: string) => void;
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  addMode: AddEntryMode;
  setAddMode: (mode: AddEntryMode) => void;

  signInWithGoogle: () => Promise<void>;
  reconnectGoogle: () => Promise<void>;
  enterDemoMode: () => Promise<void>;
  signOut: () => void;
  syncNow: () => Promise<void>;
  resetDemoData: () => Promise<void>;

  updateSettings: (patch: Partial<UserSettings>) => Promise<void>;
  logFoods: (
    items: Array<{ candidate: FoodCandidate; multiplier?: number }>,
    targetDate?: string,
    skipDateGuard?: boolean,
  ) => Promise<boolean>;
  updateFoodEntry: (entry: FoodEntry) => Promise<void>;
  deleteFoodEntry: (id: string) => Promise<void>;
  logWeight: (
    weight: number,
    targetDate?: string,
    notes?: string,
    skipDateGuard?: boolean,
  ) => Promise<boolean>;
  deleteWeight: (logicalDate: string) => Promise<void>;

  dateGuardPrompt: DateGuardPrompt | null;
  dismissDateGuard: () => void;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [isBooting, setIsBooting] = useState(true);
  const [identity, setIdentity] = useState<UserIdentity | null>(() =>
    loadStoredIdentity(),
  );
  const [googleClientId, setGoogleClientIdState] = useState<string>(() =>
    getEffectiveGoogleClientId(),
  );
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [tokenExpiresAt, setTokenExpiresAt] = useState<number>(0);

  const [settings, setSettings] = useState<UserSettings>(() =>
    createDefaultSettings(),
  );
  const [foodLog, setFoodLog] = useState<FoodEntry[]>([]);
  const [weightLog, setWeightLog] = useState<WeightEntry[]>([]);
  const [savedFoods, setSavedFoods] = useState<SavedFood[]>([]);
  const [sheetMeta, setSheetMeta] = useState<SheetMetadata | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [geminiApiKey, setGeminiApiKeyState] = useState<string>('');

  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [syncError, setSyncError] = useState<string | null>(null);

  const todayLogical = useMemo(
    () => getLogicalDate(new Date(), settings.dayRolloverHour),
    [settings.dayRolloverHour],
  );
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    getLogicalDate(new Date(), 2),
  );
  const [activeTab, setActiveTab] = useState<AppTab>('today');
  const [addMode, setAddMode] = useState<AddEntryMode>('search');
  const [dateGuardPrompt, setDateGuardPrompt] =
    useState<DateGuardPrompt | null>(null);

  const hasAppliedSmartLaunch = useRef(false);
  const snapshotRef = useRef<AccountSnapshot | null>(null);

  const applySnapshotToState = useCallback(
    (snap: AccountSnapshot, allowSmartLaunch = false) => {
      snapshotRef.current = snap;
      setSettings(snap.settings);
      setFoodLog(snap.foodLog);
      setWeightLog(snap.weightLog);
      setSavedFoods(snap.savedFoods);
      setSheetMeta(snap.sheetMeta);
      setLastSyncedAt(snap.lastSyncedAt);

      const logicalToday = getLogicalDate(
        new Date(),
        snap.settings.dayRolloverHour,
      );
      if (allowSmartLaunch && !hasAppliedSmartLaunch.current) {
        hasAppliedSmartLaunch.current = true;
        setSelectedDate(logicalToday);
        setActiveTab(computeInitialTab(snap.foodLog, logicalToday));
      }
    },
    [],
  );

  // Sync theme to document root
  useEffect(() => {
    const root = document.documentElement;
    const applyTheme = () => {
      const resolved =
        settings.theme === 'system'
          ? window.matchMedia('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light'
          : settings.theme;
      root.dataset.theme = resolved;
    };
    applyTheme();
    if (settings.theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', applyTheme);
    return () => mq.removeEventListener('change', applyTheme);
  }, [settings.theme]);

  const refreshQueueCount = useCallback(async (accountId: string) => {
    const queue = await getSyncQueue(accountId);
    setPendingSyncCount(queue.length);
    return queue.length;
  }, []);

  const attemptFlush = useCallback(
    async (
      accountId: string,
      spreadsheetId: string | undefined,
      token: string | null,
    ) => {
      if (!spreadsheetId || !token) {
        await refreshQueueCount(accountId);
        return;
      }
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
        await refreshQueueCount(accountId);
        return;
      }
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        await flushPendingSync({
          accountId,
          spreadsheetId,
          accessToken: token,
        });
        await refreshQueueCount(accountId);
        setLastSyncedAt(new Date().toISOString());
        setSyncStatus('synced');
      } catch (err) {
        const kind = isAuthOrOfflineError(err);
        await refreshQueueCount(accountId);
        if (kind === 'auth') {
          setAccessToken(null);
          setSyncStatus('auth_required');
          setSyncError('Google session expired. Tap Reconnect to sync.');
        } else if (kind === 'offline') {
          setSyncStatus('offline');
        } else {
          setSyncStatus('error');
          setSyncError(
            err instanceof Error ? err.message : 'Failed to sync to Sheets.',
          );
        }
      }
    },
    [refreshQueueCount],
  );

  // Initial boot from stored identity + IndexedDB cache
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (!identity) {
          setIsBooting(false);
          return;
        }
        setGeminiApiKeyState(loadLocalGeminiKey(identity.id));
        const cached = await loadSnapshot(identity.id);
        if (!active) return;

        if (cached) {
          applySnapshotToState(cached, true);
          await refreshQueueCount(identity.id);
          if (!identity.isDemo) {
            setSyncStatus('auth_required');
          }
        } else if (identity.isDemo) {
          const demo = createDemoSnapshot();
          await saveSnapshot(demo);
          if (!active) return;
          applySnapshotToState(demo, true);
        }
      } finally {
        if (active) setIsBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [identity, applySnapshotToState, refreshQueueCount]);

  // Flush queued mutations when coming back online
  useEffect(() => {
    const onOnline = () => {
      if (identity && !identity.isDemo && accessToken && sheetMeta) {
        void attemptFlush(identity.id, sheetMeta.spreadsheetId, accessToken);
      }
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [identity, accessToken, sheetMeta, attemptFlush]);

  const setGoogleClientId = useCallback((clientId: string) => {
    saveStoredGoogleClientId(clientId);
    const effective =
      loadStoredGoogleClientId() ||
      (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ||
      '';
    setGoogleClientIdState(effective);
  }, []);

  const connectWithToken = useCallback(
    async (prompt: '' | 'consent' | 'select_account') => {
      const clientId = getEffectiveGoogleClientId();
      setSyncStatus('syncing');
      setSyncError(null);

      const { accessToken: token, expiresAt } = await requestGoogleAccessToken(
        clientId,
        prompt,
      );
      setAccessToken(token);
      setTokenExpiresAt(expiresAt);

      const user = await fetchGoogleUserInfo(token);
      setIdentity(user);
      saveStoredIdentity(user);

      const localKey = loadLocalGeminiKey(user.id);
      setGeminiApiKeyState(localKey);

      const { snapshot, geminiKeySynced } = await bootstrapGoogleAccount({
        accountId: user.id,
        defaultDisplayName: user.googleName || 'Friend',
        accessToken: token,
      });

      if (geminiKeySynced) {
        setGeminiApiKeyState(geminiKeySynced);
      }

      applySnapshotToState(snapshot, true);
      await refreshQueueCount(user.id);
      setSyncStatus('synced');
    },
    [applySnapshotToState, refreshQueueCount],
  );

  const signInWithGoogle = useCallback(async () => {
    try {
      await connectWithToken('select_account');
    } catch (err) {
      setSyncStatus('error');
      setSyncError(
        err instanceof Error ? err.message : 'Google Sign-In failed.',
      );
      throw err;
    }
  }, [connectWithToken]);

  const reconnectGoogle = useCallback(async () => {
    try {
      await connectWithToken('');
    } catch {
      await connectWithToken('select_account');
    }
  }, [connectWithToken]);

  const enterDemoMode = useCallback(async () => {
    const demoIdentity: UserIdentity = {
      id: 'local-demo',
      googleName: 'Demo User',
      isDemo: true,
    };
    saveStoredIdentity(demoIdentity);
    setIdentity(demoIdentity);
    setAccessToken(null);
    setSyncStatus('idle');
    setSyncError(null);
    setGeminiApiKeyState(loadLocalGeminiKey(demoIdentity.id));

    let snap = await loadSnapshot(demoIdentity.id);
    if (!snap) {
      snap = createDemoSnapshot();
      await saveSnapshot(snap);
    }
    hasAppliedSmartLaunch.current = false;
    applySnapshotToState(snap, true);
  }, [applySnapshotToState]);

  const resetDemoData = useCallback(async () => {
    if (!identity?.isDemo) return;
    await clearAccountData('local-demo');
    const fresh = createDemoSnapshot();
    await saveSnapshot(fresh);
    applySnapshotToState(fresh, false);
  }, [identity, applySnapshotToState]);

  const signOut = useCallback(() => {
    if (accessToken) {
      revokeGoogleToken(accessToken);
    }
    saveStoredIdentity(null);
    setIdentity(null);
    setAccessToken(null);
    setTokenExpiresAt(0);
    setSheetMeta(null);
    setFoodLog([]);
    setWeightLog([]);
    setSavedFoods([]);
    setSettings(createDefaultSettings());
    setPendingSyncCount(0);
    setSyncStatus('idle');
    setSyncError(null);
    hasAppliedSmartLaunch.current = false;
  }, [accessToken]);

  const getValidToken = useCallback(async (): Promise<string | null> => {
    if (!identity || identity.isDemo) return null;
    if (accessToken && Date.now() < tokenExpiresAt) return accessToken;
    return null;
  }, [identity, accessToken, tokenExpiresAt]);

  const syncNow = useCallback(async () => {
    if (!identity || identity.isDemo) return;
    const token = await getValidToken();
    if (!token) {
      await reconnectGoogle();
      return;
    }
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const { snapshot, geminiKeySynced } = await bootstrapGoogleAccount({
        accountId: identity.id,
        defaultDisplayName: identity.googleName || settings.displayName,
        accessToken: token,
      });
      if (geminiKeySynced) setGeminiApiKeyState(geminiKeySynced);
      applySnapshotToState(snapshot, false);
      await refreshQueueCount(identity.id);
      setSyncStatus('synced');
    } catch (err) {
      const kind = isAuthOrOfflineError(err);
      if (kind === 'auth') {
        setAccessToken(null);
        setSyncStatus('auth_required');
        setSyncError('Google session expired. Tap Reconnect.');
      } else if (kind === 'offline') {
        setSyncStatus('offline');
      } else {
        setSyncStatus('error');
        setSyncError(
          err instanceof Error ? err.message : 'Sync failed.',
        );
      }
    }
  }, [
    identity,
    getValidToken,
    reconnectGoogle,
    settings.displayName,
    applySnapshotToState,
    refreshQueueCount,
  ]);

  const persistSnapshotAndSync = useCallback(
    async (nextSnap: AccountSnapshot) => {
      snapshotRef.current = nextSnap;
      await saveSnapshot(nextSnap);
      if (identity && !identity.isDemo) {
        const token = await getValidToken();
        if (token && nextSnap.sheetMeta) {
          void attemptFlush(
            identity.id,
            nextSnap.sheetMeta.spreadsheetId,
            token,
          );
        } else {
          await refreshQueueCount(identity.id);
          setSyncStatus(navigator.onLine ? 'auth_required' : 'offline');
        }
      }
    },
    [identity, getValidToken, attemptFlush, refreshQueueCount],
  );

  const setGeminiApiKey = useCallback(
    async (key: string) => {
      const trimmed = key.trim();
      setGeminiApiKeyState(trimmed);
      if (!identity) return;
      saveLocalGeminiKey(identity.id, trimmed);
      if (
        !identity.isDemo &&
        settings.syncGeminiKeyToDrive &&
        trimmed
      ) {
        const token = await getValidToken();
        if (token) {
          await writeAppDataGeminiKey(token, trimmed).catch(() => undefined);
        }
      }
    },
    [identity, settings.syncGeminiKeyToDrive, getValidToken],
  );

  const updateSettings = useCallback(
    async (patch: Partial<UserSettings>) => {
      if (!identity) return;
      const nextSettings = mergeSettings(settings, patch);
      setSettings(nextSettings);

      if (!identity.isDemo) {
        await queueMutation(identity.id, {
          type: 'save_settings',
          entityId: 'settings',
          payload: nextSettings,
        });
        if (
          patch.syncGeminiKeyToDrive &&
          geminiApiKey &&
          accessToken
        ) {
          void writeAppDataGeminiKey(accessToken, geminiApiKey).catch(
            () => undefined,
          );
        }
      }

      // If turning on Drive sync and we have a local key, also check remote
      if (
        !identity.isDemo &&
        patch.syncGeminiKeyToDrive &&
        !geminiApiKey &&
        accessToken
      ) {
        const remoteKey = await readAppDataGeminiKey(accessToken).catch(
          () => null,
        );
        if (remoteKey) {
          saveLocalGeminiKey(identity.id, remoteKey);
          setGeminiApiKeyState(remoteKey);
        }
      }

      const nextSnap: AccountSnapshot = {
        accountId: identity.id,
        settings: nextSettings,
        foodLog,
        weightLog,
        savedFoods,
        sheetMeta,
        lastSyncedAt,
      };
      await persistSnapshotAndSync(nextSnap);
    },
    [
      identity,
      settings,
      geminiApiKey,
      accessToken,
      foodLog,
      weightLog,
      savedFoods,
      sheetMeta,
      lastSyncedAt,
      persistSnapshotAndSync,
    ],
  );

  const executeLogFoods = useCallback(
    async (
      items: Array<{ candidate: FoodCandidate; multiplier?: number }>,
      chosenDate: string,
    ) => {
      if (!identity || items.length === 0) return;
      const nowIso = new Date().toISOString();
      const newEntries: FoodEntry[] = [];
      let nextSavedFoods = [...savedFoods];
      const updatedSaved: SavedFood[] = [];

      for (const { candidate, multiplier = 1 } of items) {
        const scaled = scaleMacros(candidate, multiplier);
        const entry: FoodEntry = {
          id: `food-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          logicalDate: chosenDate,
          loggedAt: nowIso,
          name: candidate.name.trim() || 'Food',
          servingLabel: candidate.servingLabel || '1 serving',
          multiplier,
          calories: scaled.calories,
          proteinG: scaled.proteinG,
          carbsG: scaled.carbsG,
          fatG: scaled.fatG,
          source: candidate.source,
          barcode: candidate.barcode,
          notes: candidate.notes,
          updatedAt: nowIso,
        };
        newEntries.push(entry);

        if (candidate.source !== 'quick_add') {
          const res = buildUpdatedSavedFoodList(nextSavedFoods, entry);
          nextSavedFoods = res.list;
          updatedSaved.push(res.updated);
        }
      }

      const nextFoodLog = [...foodLog, ...newEntries];
      setFoodLog(nextFoodLog);
      setSavedFoods(nextSavedFoods);

      if (!identity.isDemo) {
        for (const entry of newEntries) {
          await queueMutation(identity.id, {
            type: 'upsert_food',
            entityId: entry.id,
            payload: entry,
          });
        }
        for (const sf of updatedSaved) {
          await queueMutation(identity.id, {
            type: 'upsert_saved_food',
            entityId: sf.id,
            payload: sf,
          });
        }
      }

      await persistSnapshotAndSync({
        accountId: identity.id,
        settings,
        foodLog: nextFoodLog,
        weightLog,
        savedFoods: nextSavedFoods,
        sheetMeta,
        lastSyncedAt,
      });
    },
    [
      identity,
      savedFoods,
      foodLog,
      settings,
      weightLog,
      sheetMeta,
      lastSyncedAt,
      persistSnapshotAndSync,
    ],
  );

  const logFoods = useCallback(
    async (
      items: Array<{ candidate: FoodCandidate; multiplier?: number }>,
      targetDate = selectedDate,
      skipDateGuard = false,
    ): Promise<boolean> => {
      if (items.length === 0) return false;
      if (!skipDateGuard && targetDate !== todayLogical) {
        return new Promise<boolean>((resolve) => {
          setDateGuardPrompt({
            targetDate,
            actionLabel:
              items.length === 1
                ? `Log "${items[0].candidate.name}"`
                : `Log ${items.length} food items`,
            onConfirm: async (chosenDate) => {
              setDateGuardPrompt(null);
              if (chosenDate !== selectedDate) setSelectedDate(chosenDate);
              await executeLogFoods(items, chosenDate);
              resolve(true);
            },
            onCancel: () => {
              setDateGuardPrompt(null);
              resolve(false);
            },
          });
        });
      }
      await executeLogFoods(items, targetDate);
      return true;
    },
    [selectedDate, todayLogical, executeLogFoods],
  );

  const updateFoodEntry = useCallback(
    async (entry: FoodEntry) => {
      if (!identity) return;
      const updatedEntry: FoodEntry = {
        ...entry,
        updatedAt: new Date().toISOString(),
      };
      const nextFoodLog = foodLog.map((f) =>
        f.id === entry.id ? updatedEntry : f,
      );
      setFoodLog(nextFoodLog);

      if (!identity.isDemo) {
        await queueMutation(identity.id, {
          type: 'upsert_food',
          entityId: updatedEntry.id,
          payload: updatedEntry,
        });
      }

      await persistSnapshotAndSync({
        accountId: identity.id,
        settings,
        foodLog: nextFoodLog,
        weightLog,
        savedFoods,
        sheetMeta,
        lastSyncedAt,
      });
    },
    [
      identity,
      foodLog,
      settings,
      weightLog,
      savedFoods,
      sheetMeta,
      lastSyncedAt,
      persistSnapshotAndSync,
    ],
  );

  const deleteFoodEntry = useCallback(
    async (id: string) => {
      if (!identity) return;
      const nextFoodLog = foodLog.filter((f) => f.id !== id);
      setFoodLog(nextFoodLog);

      if (!identity.isDemo) {
        await queueMutation(identity.id, {
          type: 'delete_food',
          entityId: id,
          payload: null,
        });
      }

      await persistSnapshotAndSync({
        accountId: identity.id,
        settings,
        foodLog: nextFoodLog,
        weightLog,
        savedFoods,
        sheetMeta,
        lastSyncedAt,
      });
    },
    [
      identity,
      foodLog,
      settings,
      weightLog,
      savedFoods,
      sheetMeta,
      lastSyncedAt,
      persistSnapshotAndSync,
    ],
  );

  const executeLogWeight = useCallback(
    async (weight: number, chosenDate: string, notes?: string) => {
      if (!identity || !Number.isFinite(weight) || weight <= 0) return;
      const nowIso = new Date().toISOString();
      const entry: WeightEntry = {
        logicalDate: chosenDate,
        weight: Math.round(weight * 10) / 10,
        unit: settings.weightUnit,
        loggedAt: nowIso,
        notes: notes?.trim() || undefined,
        updatedAt: nowIso,
      };
      const nextWeightLog = upsertWeightInList(weightLog, entry);
      setWeightLog(nextWeightLog);

      if (!identity.isDemo) {
        await queueMutation(identity.id, {
          type: 'upsert_weight',
          entityId: entry.logicalDate,
          payload: entry,
        });
      }

      await persistSnapshotAndSync({
        accountId: identity.id,
        settings,
        foodLog,
        weightLog: nextWeightLog,
        savedFoods,
        sheetMeta,
        lastSyncedAt,
      });
    },
    [
      identity,
      settings,
      weightLog,
      foodLog,
      savedFoods,
      sheetMeta,
      lastSyncedAt,
      persistSnapshotAndSync,
    ],
  );

  const logWeight = useCallback(
    async (
      weight: number,
      targetDate = selectedDate,
      notes?: string,
      skipDateGuard = false,
    ): Promise<boolean> => {
      if (!Number.isFinite(weight) || weight <= 0) return false;
      if (!skipDateGuard && targetDate !== todayLogical) {
        return new Promise<boolean>((resolve) => {
          setDateGuardPrompt({
            targetDate,
            actionLabel: `Log weight (${weight} ${settings.weightUnit})`,
            onConfirm: async (chosenDate) => {
              setDateGuardPrompt(null);
              if (chosenDate !== selectedDate) setSelectedDate(chosenDate);
              await executeLogWeight(weight, chosenDate, notes);
              resolve(true);
            },
            onCancel: () => {
              setDateGuardPrompt(null);
              resolve(false);
            },
          });
        });
      }
      await executeLogWeight(weight, targetDate, notes);
      return true;
    },
    [
      selectedDate,
      todayLogical,
      settings.weightUnit,
      executeLogWeight,
    ],
  );

  const deleteWeight = useCallback(
    async (logicalDate: string) => {
      if (!identity) return;
      const nextWeightLog = weightLog.filter(
        (w) => w.logicalDate !== logicalDate,
      );
      setWeightLog(nextWeightLog);

      if (!identity.isDemo) {
        await queueMutation(identity.id, {
          type: 'delete_weight',
          entityId: logicalDate,
          payload: null,
        });
      }

      await persistSnapshotAndSync({
        accountId: identity.id,
        settings,
        foodLog,
        weightLog: nextWeightLog,
        savedFoods,
        sheetMeta,
        lastSyncedAt,
      });
    },
    [
      identity,
      weightLog,
      settings,
      foodLog,
      savedFoods,
      sheetMeta,
      lastSyncedAt,
      persistSnapshotAndSync,
    ],
  );

  const dismissDateGuard = useCallback(() => {
    setDateGuardPrompt((current) => {
      current?.onCancel();
      return null;
    });
  }, []);

  const value: AppStateContextValue = {
    isBooting,
    identity,
    googleClientId,
    setGoogleClientId,
    accessToken,
    sheetMeta,
    syncStatus,
    pendingSyncCount,
    syncError,
    lastSyncedAt,
    settings,
    foodLog,
    weightLog,
    savedFoods,
    geminiApiKey,
    setGeminiApiKey,
    todayLogical,
    selectedDate,
    setSelectedDate,
    activeTab,
    setActiveTab,
    addMode,
    setAddMode,
    signInWithGoogle,
    reconnectGoogle,
    enterDemoMode,
    signOut,
    syncNow,
    resetDemoData,
    updateSettings,
    logFoods,
    updateFoodEntry,
    deleteFoodEntry,
    logWeight,
    deleteWeight,
    dateGuardPrompt,
    dismissDateGuard,
  };

  return (
    <AppStateContext.Provider value={value}>
      {children}
    </AppStateContext.Provider>
  );
};

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used inside AppStateProvider.');
  }
  return ctx;
}
