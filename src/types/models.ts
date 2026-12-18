export type WeightUnit = 'lbs' | 'kg';
export type WeekStartDay = 'monday' | 'sunday';
export type ThemeMode = 'system' | 'light' | 'dark';

export type FoodSource =
  | 'manual'
  | 'quick_add'
  | 'recent'
  | 'search'
  | 'barcode'
  | 'gemini';

export interface MacroTotals {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface FoodEntry extends MacroTotals {
  id: string;
  logicalDate: string; // YYYY-MM-DD (respecting dayRolloverHour)
  loggedAt: string; // ISO-8601 timestamp
  name: string;
  servingLabel: string;
  multiplier: number;
  source: FoodSource;
  barcode?: string;
  notes?: string;
  updatedAt: string;
}

export interface WeightEntry {
  logicalDate: string; // YYYY-MM-DD
  weight: number;
  unit: WeightUnit;
  loggedAt: string;
  notes?: string;
  updatedAt: string;
}

export interface SavedFood extends MacroTotals {
  id: string;
  name: string;
  defaultServingLabel: string;
  barcode?: string;
  useCount: number;
  lastUsedAt: string;
  source: FoodSource;
}

export interface TdeeProfile {
  age: number;
  sex: 'male' | 'female';
  heightCm: number;
  weightLbs: number;
  activityLevel: 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
  goalDeltaCalories: number;
}

export interface UserSettings {
  displayName: string;
  weightUnit: WeightUnit;
  weekStartsOn: WeekStartDay;
  dayRolloverHour: number;
  dailyLimits: MacroTotals;
  weeklyLimits: MacroTotals;
  syncWeeklyFromDaily: boolean;
  theme: ThemeMode;
  syncGeminiKeyToDrive: boolean;
  tdeeProfile?: TdeeProfile;
  updatedAt: string;
}

export interface UserIdentity {
  id: string; // Google `sub` or 'local-demo'
  email?: string;
  googleName?: string;
  pictureUrl?: string;
  isDemo: boolean;
}

export interface SheetMetadata {
  folderId: string;
  folderName: string;
  spreadsheetId: string;
  spreadsheetUrl: string;
}

export type SyncOperationType =
  | 'upsert_food'
  | 'delete_food'
  | 'upsert_weight'
  | 'delete_weight'
  | 'upsert_saved_food'
  | 'save_settings';

export interface SyncOperation {
  opId: string;
  type: SyncOperationType;
  entityId: string;
  payload: unknown;
  createdAt: string;
}

export type SyncStatus =
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'auth_required'
  | 'error';

export type AppTab = 'today' | 'add' | 'trends' | 'settings';
export type AddEntryMode = 'search' | 'barcode' | 'gemini' | 'quick';
export type TrendsRange = 'day' | 'week' | 'month' | 'year';

export interface FoodCandidate extends MacroTotals {
  id?: string;
  name: string;
  servingLabel: string;
  source: FoodSource;
  barcode?: string;
  notes?: string;
  brand?: string;
}

export interface GeminiDraftItem extends FoodCandidate {
  tempId: string;
  selected: boolean;
  assumptions?: string;
}
