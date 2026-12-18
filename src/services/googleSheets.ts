import type {
  FoodEntry,
  FoodSource,
  SavedFood,
  SheetMetadata,
  SyncOperation,
  UserSettings,
  WeightEntry,
  WeightUnit,
} from '../types/models';
import { createDefaultSettings } from '../storage/db';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';

export const DRIVE_FOLDER_NAME = 'FoodTracker';
export const SPREADSHEET_NAME = 'FoodTracker Data';
const APPDATA_GEMINI_FILE = 'gemini-config.json';

export const TAB_HEADERS = {
  Settings: ['key', 'value', 'updatedAt'],
  FoodLog: [
    'id',
    'logicalDate',
    'loggedAt',
    'name',
    'servingLabel',
    'multiplier',
    'calories',
    'proteinG',
    'carbsG',
    'fatG',
    'source',
    'barcode',
    'notes',
    'updatedAt',
  ],
  WeightLog: ['logicalDate', 'weight', 'unit', 'loggedAt', 'notes', 'updatedAt'],
  SavedFoods: [
    'id',
    'name',
    'defaultServingLabel',
    'calories',
    'proteinG',
    'carbsG',
    'fatG',
    'barcode',
    'useCount',
    'lastUsedAt',
    'source',
  ],
} as const;

export class GoogleAuthExpiredError extends Error {
  constructor(message = 'Google session expired. Please reconnect to sync.') {
    super(message);
    this.name = 'GoogleAuthExpiredError';
  }
}

async function googleFetch(
  url: string,
  accessToken: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401) {
    throw new GoogleAuthExpiredError();
  }
  return res;
}

async function assertOkJson<T>(res: Response, context: string): Promise<T> {
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`${context} failed (${res.status}): ${body || res.statusText}`);
  }
  return (await res.json()) as T;
}

function escapeDriveQuery(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export async function ensureWorkspaceSheet(
  accessToken: string,
): Promise<SheetMetadata> {
  // 1. Find or create FoodTracker folder
  const folderQuery = `name='${escapeDriveQuery(
    DRIVE_FOLDER_NAME,
  )}' and mimeType='application/vnd.google-apps.folder' and trashed=false`;
  const folderListRes = await googleFetch(
    `${DRIVE_API}/files?q=${encodeURIComponent(
      folderQuery,
    )}&fields=files(id,name)&pageSize=5`,
    accessToken,
  );
  const folderList = await assertOkJson<{
    files?: Array<{ id: string; name: string }>;
  }>(folderListRes, 'Drive folder lookup');

  let folderId = folderList.files?.[0]?.id;
  if (!folderId) {
    const createFolderRes = await googleFetch(`${DRIVE_API}/files`, accessToken, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: DRIVE_FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    });
    const createdFolder = await assertOkJson<{ id: string }>(
      createFolderRes,
      'Create Drive folder',
    );
    folderId = createdFolder.id;
  }

  // 2. Find or create FoodTracker Data spreadsheet inside that folder
  const sheetQuery = `name='${escapeDriveQuery(
    SPREADSHEET_NAME,
  )}' and '${escapeDriveQuery(
    folderId,
  )}' in parents and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`;
  const sheetListRes = await googleFetch(
    `${DRIVE_API}/files?q=${encodeURIComponent(
      sheetQuery,
    )}&fields=files(id,name,webViewLink)&pageSize=5`,
    accessToken,
  );
  const sheetList = await assertOkJson<{
    files?: Array<{ id: string; name: string; webViewLink?: string }>;
  }>(sheetListRes, 'Spreadsheet lookup');

  let spreadsheetId = sheetList.files?.[0]?.id;
  let spreadsheetUrl = sheetList.files?.[0]?.webViewLink ?? '';

  if (!spreadsheetId) {
    const createSheetRes = await googleFetch(
      `${DRIVE_API}/files?fields=id,webViewLink`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: SPREADSHEET_NAME,
          mimeType: 'application/vnd.google-apps.spreadsheet',
          parents: [folderId],
        }),
      },
    );
    const createdSheet = await assertOkJson<{
      id: string;
      webViewLink?: string;
    }>(createSheetRes, 'Create spreadsheet');
    spreadsheetId = createdSheet.id;
    spreadsheetUrl =
      createdSheet.webViewLink ||
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
  }

  await ensureTabsAndHeaders(accessToken, spreadsheetId);

  return {
    folderId,
    folderName: DRIVE_FOLDER_NAME,
    spreadsheetId,
    spreadsheetUrl:
      spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
  };
}

async function ensureTabsAndHeaders(
  accessToken: string,
  spreadsheetId: string,
): Promise<void> {
  const metaRes = await googleFetch(
    `${SHEETS_API}/${spreadsheetId}?fields=sheets.properties(sheetId,title)`,
    accessToken,
  );
  const meta = await assertOkJson<{
    sheets?: Array<{ properties: { sheetId: number; title: string } }>;
  }>(metaRes, 'Read spreadsheet metadata');

  const existingSheets = meta.sheets ?? [];
  const existingTitles = new Set(existingSheets.map((s) => s.properties.title));
  const requests: Array<Record<string, unknown>> = [];

  // Rename default Sheet1 to FoodLog if FoodLog doesn't exist yet
  if (!existingTitles.has('FoodLog')) {
    const sheet1 = existingSheets.find((s) => s.properties.title === 'Sheet1');
    if (sheet1) {
      requests.push({
        updateSheetProperties: {
          properties: {
            sheetId: sheet1.properties.sheetId,
            title: 'FoodLog',
          },
          fields: 'title',
        },
      });
      existingTitles.add('FoodLog');
    }
  }

  for (const title of Object.keys(TAB_HEADERS) as Array<
    keyof typeof TAB_HEADERS
  >) {
    if (!existingTitles.has(title)) {
      requests.push({
        addSheet: { properties: { title } },
      });
    }
  }

  if (requests.length > 0) {
    const batchRes = await googleFetch(
      `${SHEETS_API}/${spreadsheetId}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests }),
      },
    );
    await assertOkJson(batchRes, 'Initialize spreadsheet tabs');
  }

  // Ensure headers exist in row 1
  const headerCheckRes = await googleFetch(
    `${SHEETS_API}/${spreadsheetId}/values:batchGet?ranges=Settings!A1:C1&ranges=FoodLog!A1:N1&ranges=WeightLog!A1:F1&ranges=SavedFoods!A1:K1`,
    accessToken,
  );
  const headerCheck = await assertOkJson<{
    valueRanges?: Array<{ values?: string[][] }>;
  }>(headerCheckRes, 'Check sheet headers');

  const tabOrder: Array<keyof typeof TAB_HEADERS> = [
    'Settings',
    'FoodLog',
    'WeightLog',
    'SavedFoods',
  ];
  const updates: Array<{ range: string; values: string[][] }> = [];
  tabOrder.forEach((tab, idx) => {
    const row1 = headerCheck.valueRanges?.[idx]?.values?.[0] ?? [];
    if (row1.length === 0) {
      updates.push({
        range: `${tab}!A1`,
        values: [[...TAB_HEADERS[tab]]],
      });
    }
  });

  if (updates.length > 0) {
    const writeHeadersRes = await googleFetch(
      `${SHEETS_API}/${spreadsheetId}/values:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          valueInputOption: 'USER_ENTERED',
          data: updates,
        }),
      },
    );
    await assertOkJson(writeHeadersRes, 'Write sheet headers');
  }
}

export interface SheetSnapshotData {
  settings: UserSettings;
  hasRemoteSettings: boolean;
  foodLog: FoodEntry[];
  weightLog: WeightEntry[];
  savedFoods: SavedFood[];
}

export async function fetchSheetSnapshot(
  accessToken: string,
  spreadsheetId: string,
  fallbackDisplayName: string,
): Promise<SheetSnapshotData> {
  const res = await googleFetch(
    `${SHEETS_API}/${spreadsheetId}/values:batchGet?ranges=Settings!A2:C&ranges=FoodLog!A2:N&ranges=WeightLog!A2:F&ranges=SavedFoods!A2:K`,
    accessToken,
  );
  const data = await assertOkJson<{
    valueRanges?: Array<{ values?: string[][] }>;
  }>(res, 'Load spreadsheet data');

  const settingsRows = data.valueRanges?.[0]?.values ?? [];
  const foodRows = data.valueRanges?.[1]?.values ?? [];
  const weightRows = data.valueRanges?.[2]?.values ?? [];
  const savedFoodRows = data.valueRanges?.[3]?.values ?? [];

  return {
    settings: parseSettingsRows(settingsRows, fallbackDisplayName),
    hasRemoteSettings: settingsRows.length > 0,
    foodLog: parseFoodRows(foodRows),
    weightLog: parseWeightRows(weightRows),
    savedFoods: parseSavedFoodRows(savedFoodRows),
  };
}

export function serializeFoodRow(entry: FoodEntry): Array<string | number> {
  return [
    entry.id,
    entry.logicalDate,
    entry.loggedAt,
    entry.name,
    entry.servingLabel,
    entry.multiplier,
    entry.calories,
    entry.proteinG,
    entry.carbsG,
    entry.fatG,
    entry.source,
    entry.barcode ?? '',
    entry.notes ?? '',
    entry.updatedAt,
  ];
}

export function parseFoodRows(rows: string[][]): FoodEntry[] {
  return rows
    .filter((r) => Boolean(r[0] && r[1] && r[3]))
    .map((r) => ({
      id: String(r[0]),
      logicalDate: String(r[1]),
      loggedAt: String(r[2] || new Date().toISOString()),
      name: String(r[3]),
      servingLabel: String(r[4] || '1 serving'),
      multiplier: Number(r[5]) || 1,
      calories: Number(r[6]) || 0,
      proteinG: Number(r[7]) || 0,
      carbsG: Number(r[8]) || 0,
      fatG: Number(r[9]) || 0,
      source: (r[10] as FoodSource) || 'manual',
      barcode: r[11] ? String(r[11]) : undefined,
      notes: r[12] ? String(r[12]) : undefined,
      updatedAt: String(r[13] || r[2] || new Date().toISOString()),
    }));
}

export function serializeWeightRow(entry: WeightEntry): Array<string | number> {
  return [
    entry.logicalDate,
    entry.weight,
    entry.unit,
    entry.loggedAt,
    entry.notes ?? '',
    entry.updatedAt,
  ];
}

export function parseWeightRows(rows: string[][]): WeightEntry[] {
  return rows
    .filter((r) => Boolean(r[0] && r[1] !== undefined && r[1] !== ''))
    .map((r) => ({
      logicalDate: String(r[0]),
      weight: Number(r[1]) || 0,
      unit: (r[2] === 'kg' ? 'kg' : 'lbs') as WeightUnit,
      loggedAt: String(r[3] || new Date().toISOString()),
      notes: r[4] ? String(r[4]) : undefined,
      updatedAt: String(r[5] || r[3] || new Date().toISOString()),
    }));
}

export function serializeSavedFoodRow(food: SavedFood): Array<string | number> {
  return [
    food.id,
    food.name,
    food.defaultServingLabel,
    food.calories,
    food.proteinG,
    food.carbsG,
    food.fatG,
    food.barcode ?? '',
    food.useCount,
    food.lastUsedAt,
    food.source,
  ];
}

export function parseSavedFoodRows(rows: string[][]): SavedFood[] {
  return rows
    .filter((r) => Boolean(r[0] && r[1]))
    .map((r) => ({
      id: String(r[0]),
      name: String(r[1]),
      defaultServingLabel: String(r[2] || '1 serving'),
      calories: Number(r[3]) || 0,
      proteinG: Number(r[4]) || 0,
      carbsG: Number(r[5]) || 0,
      fatG: Number(r[6]) || 0,
      barcode: r[7] ? String(r[7]) : undefined,
      useCount: Number(r[8]) || 1,
      lastUsedAt: String(r[9] || new Date().toISOString()),
      source: (r[10] as FoodSource) || 'recent',
    }));
}

export function serializeSettingsRows(settings: UserSettings): string[][] {
  const ts = settings.updatedAt || new Date().toISOString();
  const pairs: Array<[string, string]> = [
    ['displayName', settings.displayName],
    ['weightUnit', settings.weightUnit],
    ['weekStartsOn', settings.weekStartsOn],
    ['dayRolloverHour', String(settings.dayRolloverHour)],
    ['dailyCalories', String(settings.dailyLimits.calories)],
    ['dailyProteinG', String(settings.dailyLimits.proteinG)],
    ['dailyCarbsG', String(settings.dailyLimits.carbsG)],
    ['dailyFatG', String(settings.dailyLimits.fatG)],
    ['weeklyCalories', String(settings.weeklyLimits.calories)],
    ['weeklyProteinG', String(settings.weeklyLimits.proteinG)],
    ['weeklyCarbsG', String(settings.weeklyLimits.carbsG)],
    ['weeklyFatG', String(settings.weeklyLimits.fatG)],
    ['syncWeeklyFromDaily', String(settings.syncWeeklyFromDaily)],
    ['theme', settings.theme],
    ['syncGeminiKeyToDrive', String(settings.syncGeminiKeyToDrive)],
    ['tdeeProfile', settings.tdeeProfile ? JSON.stringify(settings.tdeeProfile) : ''],
  ];
  return pairs.map(([key, value]) => [key, value, ts]);
}

export function parseSettingsRows(
  rows: string[][],
  fallbackDisplayName: string,
): UserSettings {
  const settings = createDefaultSettings(fallbackDisplayName);
  const map = new Map<string, string>();
  let latestUpdated = settings.updatedAt;

  for (const row of rows) {
    if (row[0]) {
      map.set(String(row[0]), row[1] !== undefined ? String(row[1]) : '');
      if (row[2]) latestUpdated = String(row[2]);
    }
  }

  if (map.has('displayName') && map.get('displayName')) {
    settings.displayName = map.get('displayName')!;
  }
  if (map.get('weightUnit') === 'kg' || map.get('weightUnit') === 'lbs') {
    settings.weightUnit = map.get('weightUnit') as WeightUnit;
  }
  if (
    map.get('weekStartsOn') === 'monday' ||
    map.get('weekStartsOn') === 'sunday'
  ) {
    settings.weekStartsOn = map.get('weekStartsOn') as 'monday' | 'sunday';
  }
  if (map.has('dayRolloverHour')) {
    const hr = Number(map.get('dayRolloverHour'));
    if (Number.isFinite(hr) && hr >= 0 && hr <= 6) settings.dayRolloverHour = hr;
  }

  const num = (key: string, fallback: number): number => {
    const parsed = Number(map.get(key));
    return map.has(key) && Number.isFinite(parsed) && parsed >= 0
      ? parsed
      : fallback;
  };

  settings.dailyLimits = {
    calories: num('dailyCalories', settings.dailyLimits.calories),
    proteinG: num('dailyProteinG', settings.dailyLimits.proteinG),
    carbsG: num('dailyCarbsG', settings.dailyLimits.carbsG),
    fatG: num('dailyFatG', settings.dailyLimits.fatG),
  };
  settings.weeklyLimits = {
    calories: num('weeklyCalories', settings.weeklyLimits.calories),
    proteinG: num('weeklyProteinG', settings.weeklyLimits.proteinG),
    carbsG: num('weeklyCarbsG', settings.weeklyLimits.carbsG),
    fatG: num('weeklyFatG', settings.weeklyLimits.fatG),
  };

  if (map.has('syncWeeklyFromDaily')) {
    settings.syncWeeklyFromDaily = map.get('syncWeeklyFromDaily') !== 'false';
  }
  const theme = map.get('theme');
  if (theme === 'system' || theme === 'light' || theme === 'dark') {
    settings.theme = theme;
  }
  if (map.has('syncGeminiKeyToDrive')) {
    settings.syncGeminiKeyToDrive = map.get('syncGeminiKeyToDrive') !== 'false';
  }
  const tdeeRaw = map.get('tdeeProfile');
  if (tdeeRaw) {
    try {
      settings.tdeeProfile = JSON.parse(tdeeRaw);
    } catch {
      // Ignore malformed tdee profile JSON
    }
  }
  settings.updatedAt = latestUpdated;
  return settings;
}

async function findRowNumberByKey(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  keyValue: string,
): Promise<number | null> {
  const res = await googleFetch(
    `${SHEETS_API}/${spreadsheetId}/values/${tabName}!A2:A`,
    accessToken,
  );
  const data = await assertOkJson<{ values?: string[][] }>(
    res,
    `Read ${tabName} index`,
  );
  const rows = data.values ?? [];
  const idx = rows.findIndex((r) => String(r[0] ?? '') === keyValue);
  return idx >= 0 ? idx + 2 : null;
}

async function getSheetNumericId(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
): Promise<number | null> {
  const res = await googleFetch(
    `${SHEETS_API}/${spreadsheetId}?fields=sheets.properties(sheetId,title)`,
    accessToken,
  );
  const data = await assertOkJson<{
    sheets?: Array<{ properties: { sheetId: number; title: string } }>;
  }>(res, 'Get sheet ID');
  return (
    data.sheets?.find((s) => s.properties.title === tabName)?.properties
      .sheetId ?? null
  );
}

async function upsertRowByKey(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  keyValue: string,
  rowValues: Array<string | number>,
): Promise<void> {
  const existingRow = await findRowNumberByKey(
    accessToken,
    spreadsheetId,
    tabName,
    keyValue,
  );
  if (existingRow !== null) {
    const res = await googleFetch(
      `${SHEETS_API}/${spreadsheetId}/values/${tabName}!A${existingRow}?valueInputOption=USER_ENTERED`,
      accessToken,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: [rowValues] }),
      },
    );
    await assertOkJson(res, `Update ${tabName} row`);
  } else {
    const res = await googleFetch(
      `${SHEETS_API}/${spreadsheetId}/values/${tabName}!A1:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
      accessToken,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: [rowValues] }),
      },
    );
    await assertOkJson(res, `Append ${tabName} row`);
  }
}

async function deleteRowByKey(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  keyValue: string,
): Promise<void> {
  const existingRow = await findRowNumberByKey(
    accessToken,
    spreadsheetId,
    tabName,
    keyValue,
  );
  if (existingRow === null) return;
  const sheetId = await getSheetNumericId(accessToken, spreadsheetId, tabName);
  if (sheetId === null) return;

  const res = await googleFetch(
    `${SHEETS_API}/${spreadsheetId}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId,
                dimension: 'ROWS',
                startIndex: existingRow - 1,
                endIndex: existingRow,
              },
            },
          },
        ],
      }),
    },
  );
  await assertOkJson(res, `Delete ${tabName} row`);
}

export async function applySyncOperationToSheet(
  accessToken: string,
  spreadsheetId: string,
  op: SyncOperation,
): Promise<void> {
  switch (op.type) {
    case 'upsert_food': {
      const entry = op.payload as FoodEntry;
      await upsertRowByKey(
        accessToken,
        spreadsheetId,
        'FoodLog',
        entry.id,
        serializeFoodRow(entry),
      );
      return;
    }
    case 'delete_food': {
      await deleteRowByKey(accessToken, spreadsheetId, 'FoodLog', op.entityId);
      return;
    }
    case 'upsert_weight': {
      const entry = op.payload as WeightEntry;
      await upsertRowByKey(
        accessToken,
        spreadsheetId,
        'WeightLog',
        entry.logicalDate,
        serializeWeightRow(entry),
      );
      return;
    }
    case 'delete_weight': {
      await deleteRowByKey(accessToken, spreadsheetId, 'WeightLog', op.entityId);
      return;
    }
    case 'upsert_saved_food': {
      const food = op.payload as SavedFood;
      await upsertRowByKey(
        accessToken,
        spreadsheetId,
        'SavedFoods',
        food.id,
        serializeSavedFoodRow(food),
      );
      return;
    }
    case 'save_settings': {
      const settings = op.payload as UserSettings;
      const rows = serializeSettingsRows(settings);
      const clearRes = await googleFetch(
        `${SHEETS_API}/${spreadsheetId}/values/Settings!A2:C:clear`,
        accessToken,
        { method: 'POST' },
      );
      await assertOkJson(clearRes, 'Clear Settings tab');
      const writeRes = await googleFetch(
        `${SHEETS_API}/${spreadsheetId}/values/Settings!A2?valueInputOption=USER_ENTERED`,
        accessToken,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ values: rows }),
        },
      );
      await assertOkJson(writeRes, 'Write Settings tab');
      return;
    }
  }
}

export async function readAppDataGeminiKey(
  accessToken: string,
): Promise<string | null> {
  const listRes = await googleFetch(
    `${DRIVE_API}/files?spaces=appDataFolder&q=${encodeURIComponent(
      `name='${APPDATA_GEMINI_FILE}'`,
    )}&fields=files(id,name)&pageSize=1`,
    accessToken,
  );
  const list = await assertOkJson<{ files?: Array<{ id: string }> }>(
    listRes,
    'Read AppData Gemini config',
  );
  const fileId = list.files?.[0]?.id;
  if (!fileId) return null;

  const fileRes = await googleFetch(
    `${DRIVE_API}/files/${fileId}?alt=media`,
    accessToken,
  );
  if (!fileRes.ok) return null;
  const payload = (await fileRes.json().catch(() => null)) as {
    apiKey?: string;
  } | null;
  return payload?.apiKey?.trim() || null;
}

export async function writeAppDataGeminiKey(
  accessToken: string,
  apiKey: string,
): Promise<void> {
  const listRes = await googleFetch(
    `${DRIVE_API}/files?spaces=appDataFolder&q=${encodeURIComponent(
      `name='${APPDATA_GEMINI_FILE}'`,
    )}&fields=files(id)&pageSize=1`,
    accessToken,
  );
  const list = await assertOkJson<{ files?: Array<{ id: string }> }>(
    listRes,
    'Lookup AppData Gemini config',
  );
  const existingId = list.files?.[0]?.id;
  const jsonContent = JSON.stringify({ apiKey: apiKey.trim() });

  if (existingId) {
    const patchRes = await googleFetch(
      `${DRIVE_UPLOAD_API}/files/${existingId}?uploadType=media`,
      accessToken,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: jsonContent,
      },
    );
    await assertOkJson(patchRes, 'Update AppData Gemini config');
    return;
  }

  const boundary = 'macroledger_boundary_9381';
  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify({
      name: APPDATA_GEMINI_FILE,
      parents: ['appDataFolder'],
    }),
    `--${boundary}`,
    'Content-Type: application/json',
    '',
    jsonContent,
    `--${boundary}--`,
  ].join('\r\n');

  const createRes = await googleFetch(
    `${DRIVE_UPLOAD_API}/files?uploadType=multipart`,
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    },
  );
  await assertOkJson(createRes, 'Save AppData Gemini config');
}
