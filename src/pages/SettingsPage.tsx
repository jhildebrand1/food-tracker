import React, { useEffect, useState } from 'react';
import {
  Calculator,
  Check,
  Download,
  ExternalLink,
  Key,
  LogOut,
  RefreshCw,
  RotateCcw,
  User,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { testGeminiApiKey } from '../services/gemini';
import { TdeeCalculatorModal } from '../components/TdeeCalculatorModal';
import { convertWeight } from '../utils/nutrition';

export const SettingsPage: React.FC = () => {
  const {
    identity,
    settings,
    weightLog,
    foodLog,
    sheetMeta,
    syncStatus,
    pendingSyncCount,
    geminiApiKey,
    setGeminiApiKey,
    googleClientId,
    setGoogleClientId,
    updateSettings,
    syncNow,
    signInWithGoogle,
    signOut,
    resetDemoData,
  } = useAppState();

  const [displayName, setDisplayName] = useState(settings.displayName);
  const [dailyCals, setDailyCals] = useState(String(settings.dailyLimits.calories));
  const [dailyP, setDailyP] = useState(String(settings.dailyLimits.proteinG));
  const [dailyC, setDailyC] = useState(String(settings.dailyLimits.carbsG));
  const [dailyF, setDailyF] = useState(String(settings.dailyLimits.fatG));

  const [weeklyCals, setWeeklyCals] = useState(String(settings.weeklyLimits.calories));
  const [weeklyP, setWeeklyP] = useState(String(settings.weeklyLimits.proteinG));
  const [weeklyC, setWeeklyC] = useState(String(settings.weeklyLimits.carbsG));
  const [weeklyF, setWeeklyF] = useState(String(settings.weeklyLimits.fatG));
  const [syncWeekly, setSyncWeekly] = useState(settings.syncWeeklyFromDaily);

  const [geminiInput, setGeminiInput] = useState(geminiApiKey);
  const [geminiTestResult, setGeminiTestResult] = useState<string | null>(null);
  const [clientIdInput, setClientIdInput] = useState(googleClientId);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [showTdeeModal, setShowTdeeModal] = useState(false);

  useEffect(() => {
    setDisplayName(settings.displayName);
    setDailyCals(String(settings.dailyLimits.calories));
    setDailyP(String(settings.dailyLimits.proteinG));
    setDailyC(String(settings.dailyLimits.carbsG));
    setDailyF(String(settings.dailyLimits.fatG));
    setWeeklyCals(String(settings.weeklyLimits.calories));
    setWeeklyP(String(settings.weeklyLimits.proteinG));
    setWeeklyC(String(settings.weeklyLimits.carbsG));
    setWeeklyF(String(settings.weeklyLimits.fatG));
    setSyncWeekly(settings.syncWeeklyFromDaily);
  }, [settings]);

  useEffect(() => {
    setGeminiInput(geminiApiKey);
  }, [geminiApiKey]);

  const flashSaved = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(null), 2500);
  };

  const handleSaveProfileAndLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    const dLimits = {
      calories: Math.max(0, Number(dailyCals) || 2000),
      proteinG: Math.max(0, Number(dailyP) || 0),
      carbsG: Math.max(0, Number(dailyC) || 0),
      fatG: Math.max(0, Number(dailyF) || 0),
    };
    const wLimits = syncWeekly
      ? {
          calories: dLimits.calories * 7,
          proteinG: dLimits.proteinG * 7,
          carbsG: dLimits.carbsG * 7,
          fatG: dLimits.fatG * 7,
        }
      : {
          calories: Math.max(0, Number(weeklyCals) || dLimits.calories * 7),
          proteinG: Math.max(0, Number(weeklyP) || 0),
          carbsG: Math.max(0, Number(weeklyC) || 0),
          fatG: Math.max(0, Number(weeklyF) || 0),
        };

    await updateSettings({
      displayName: displayName.trim() || identity?.googleName || 'Friend',
      dailyLimits: dLimits,
      weeklyLimits: wLimits,
      syncWeeklyFromDaily: syncWeekly,
    });
    flashSaved('Profile & limits saved.');
  };

  const handleTestGeminiKey = async () => {
    const key = geminiInput.trim();
    if (!key) return;
    setGeminiTestResult('Testing key...');
    await setGeminiApiKey(key);
    const ok = await testGeminiApiKey(key);
    setGeminiTestResult(
      ok
        ? 'Gemini key verified and saved!'
        : 'Key check failed — double check your Google AI Studio API key.',
    );
  };

  const handleUnitToggle = async (newUnit: 'lbs' | 'kg') => {
    if (newUnit === settings.weightUnit) return;
    await updateSettings({ weightUnit: newUnit });
    flashSaved(`Weight unit switched to ${newUnit}.`);
  };

  const exportJson = () => {
    const blob = new Blob(
      [JSON.stringify({ settings, weightLog, foodLog }, null, 2)],
      { type: 'application/json' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `macroledger-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCsv = () => {
    const escapeCsv = (val: unknown) =>
      `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = [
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
    ];
    const rows = foodLog.map((f) =>
      [
        f.logicalDate,
        f.loggedAt,
        f.name,
        f.servingLabel,
        f.multiplier,
        f.calories,
        f.proteinG,
        f.carbsG,
        f.fatG,
        f.source,
      ]
        .map(escapeCsv)
        .join(','),
    );
    const blob = new Blob([[headers.join(','), ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `macroledger-foodlog-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const latestWeight = [...weightLog].sort((a, b) =>
    b.logicalDate.localeCompare(a.logicalDate),
  )[0];

  return (
    <>
      {savedNotice && <div className="banner banner-info">{savedNotice}</div>}

      {/* Account & Google Sheets */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="section-header" style={{ marginBottom: 0 }}>
          <div className="row" style={{ gap: 8 }}>
            <User size={18} color="var(--accent-text)" />
            <h3 className="section-title">Account & Google Sheet Sync</h3>
          </div>
          <span className="small muted">
            {identity?.isDemo ? 'Local Demo Mode' : syncStatus}
            {pendingSyncCount > 0 ? ` (${pendingSyncCount} queued)` : ''}
          </span>
        </div>

        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div className="row" style={{ gap: 10 }}>
            {identity?.pictureUrl && (
              <img
                src={identity.pictureUrl}
                alt={settings.displayName}
                style={{ width: 40, height: 40, borderRadius: '999px' }}
              />
            )}
            <div>
              <div style={{ fontWeight: 700 }}>{settings.displayName}</div>
              <div className="small muted">
                {identity?.isDemo
                  ? 'Stored only in this browser until you sign in with Google'
                  : identity?.email || identity?.googleName}
              </div>
            </div>
          </div>

          <div className="row-wrap">
            {!identity?.isDemo && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => void syncNow()}
              >
                <RefreshCw size={14} /> Sync Now
              </button>
            )}
            {sheetMeta?.spreadsheetUrl && (
              <a
                href={sheetMeta.spreadsheetUrl}
                target="_blank"
                rel="noreferrer"
                className="btn btn-sm"
                style={{ textDecoration: 'none' }}
              >
                <ExternalLink size={14} /> Open Sheet
              </a>
            )}
            {identity?.isDemo && (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => {
                  if (googleClientId) {
                    void signInWithGoogle();
                  } else {
                    signOut();
                  }
                }}
              >
                Connect Google Account
              </button>
            )}
            <button type="button" className="btn btn-sm" onClick={signOut}>
              <LogOut size={14} /> Sign Out
            </button>
          </div>
        </div>

        {identity?.isDemo && (
          <div className="row">
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void resetDemoData()}
            >
              <RotateCcw size={14} /> Reset Sample Demo Data
            </button>
          </div>
        )}
      </div>

      {/* Display Name + Daily & Weekly Limits */}
      <form
        className="card"
        onSubmit={(e) => void handleSaveProfileAndLimits(e)}
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        <div className="section-header" style={{ marginBottom: 0 }}>
          <h3 className="section-title">Profile & Calorie / Macro Limits</h3>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowTdeeModal(true)}
          >
            <Calculator size={14} /> Suggest Limits (TDEE)
          </button>
        </div>

        <div className="field">
          <label htmlFor="display-name">Display Name</label>
          <input
            id="display-name"
            type="text"
            className="input"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
          />
        </div>

        <div className="small muted" style={{ fontWeight: 700 }}>
          Daily Limits
        </div>
        <div className="grid-4">
          <div className="field">
            <label>Calories (kcal)</label>
            <input
              type="number"
              className="input tabular"
              value={dailyCals}
              onChange={(e) => setDailyCals(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Protein (g)</label>
            <input
              type="number"
              className="input tabular"
              value={dailyP}
              onChange={(e) => setDailyP(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Carbs (g)</label>
            <input
              type="number"
              className="input tabular"
              value={dailyC}
              onChange={(e) => setDailyC(e.target.value)}
            />
          </div>
          <div className="field">
            <label>Fat (g)</label>
            <input
              type="number"
              className="input tabular"
              value={dailyF}
              onChange={(e) => setDailyF(e.target.value)}
            />
          </div>
        </div>

        <label className="row" style={{ cursor: 'pointer', fontSize: '0.88rem' }}>
          <input
            type="checkbox"
            checked={syncWeekly}
            onChange={(e) => setSyncWeekly(e.target.checked)}
          />
          <span>Auto-calculate Weekly Limits as 7× Daily Limits</span>
        </label>

        {!syncWeekly && (
          <>
            <div className="small muted" style={{ fontWeight: 700 }}>
              Weekly Limits (independent override)
            </div>
            <div className="grid-4">
              <div className="field">
                <label>Weekly kcal</label>
                <input
                  type="number"
                  className="input tabular"
                  value={weeklyCals}
                  onChange={(e) => setWeeklyCals(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Weekly P (g)</label>
                <input
                  type="number"
                  className="input tabular"
                  value={weeklyP}
                  onChange={(e) => setWeeklyP(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Weekly C (g)</label>
                <input
                  type="number"
                  className="input tabular"
                  value={weeklyC}
                  onChange={(e) => setWeeklyC(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Weekly F (g)</label>
                <input
                  type="number"
                  className="input tabular"
                  value={weeklyF}
                  onChange={(e) => setWeeklyF(e.target.value)}
                />
              </div>
            </div>
          </>
        )}

        <button type="submit" className="btn btn-primary">
          <Check size={16} /> Save Profile & Limits
        </button>
      </form>

      {/* Ask Gemini Credentials */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="row" style={{ gap: 8 }}>
          <Key size={18} color="var(--accent-text)" />
          <h3 className="section-title">Ask Gemini API Key</h3>
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          Create a free key at Google AI Studio (<code>aistudio.google.com</code>
          ). Stored locally in your browser (never in Git).
        </p>

        <div className="row">
          <input
            type="password"
            className="input"
            placeholder="AIza..."
            value={geminiInput}
            onChange={(e) => setGeminiInput(e.target.value)}
          />
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleTestGeminiKey()}
          >
            Save & Test
          </button>
        </div>

        {geminiTestResult && (
          <div className="small" style={{ color: 'var(--accent-text)', fontWeight: 600 }}>
            {geminiTestResult}
          </div>
        )}

        <label className="row" style={{ cursor: 'pointer', fontSize: '0.86rem' }}>
          <input
            type="checkbox"
            checked={settings.syncGeminiKeyToDrive}
            onChange={(e) =>
              void updateSettings({ syncGeminiKeyToDrive: e.target.checked })
            }
          />
          <span>
            Sync Gemini key privately across devices using hidden Google Drive
            AppData
          </span>
        </label>
      </div>

      {/* Preferences & OAuth Client ID */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h3 className="section-title">Preferences & Setup</h3>

        <div className="grid-2">
          <div className="field">
            <label>Weight Unit</label>
            <select
              className="select"
              value={settings.weightUnit}
              onChange={(e) =>
                void handleUnitToggle(e.target.value as 'lbs' | 'kg')
              }
            >
              <option value="lbs">Pounds (lbs)</option>
              <option value="kg">Kilograms (kg)</option>
            </select>
          </div>
          <div className="field">
            <label>Week Starts On</label>
            <select
              className="select"
              value={settings.weekStartsOn}
              onChange={(e) =>
                void updateSettings({
                  weekStartsOn: e.target.value as 'monday' | 'sunday',
                })
              }
            >
              <option value="monday">Monday</option>
              <option value="sunday">Sunday</option>
            </select>
          </div>
          <div className="field">
            <label>Day Rollover Hour</label>
            <select
              className="select"
              value={settings.dayRolloverHour}
              onChange={(e) =>
                void updateSettings({ dayRolloverHour: Number(e.target.value) })
              }
            >
              <option value={0}>12:00 AM (Midnight)</option>
              <option value={1}>1:00 AM</option>
              <option value={2}>2:00 AM (Default)</option>
              <option value={3}>3:00 AM</option>
              <option value={4}>4:00 AM</option>
            </select>
          </div>
          <div className="field">
            <label>Theme</label>
            <select
              className="select"
              value={settings.theme}
              onChange={(e) =>
                void updateSettings({
                  theme: e.target.value as 'system' | 'light' | 'dark',
                })
              }
            >
              <option value="system">Auto (System)</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>
        </div>

        <div className="field">
          <label>Google OAuth Client ID (browser override)</label>
          <div className="row">
            <input
              type="text"
              className="input"
              placeholder="123456789-xxxx.apps.googleusercontent.com"
              value={clientIdInput}
              onChange={(e) => setClientIdInput(e.target.value)}
            />
            <button
              type="button"
              className="btn"
              onClick={() => {
                setGoogleClientId(clientIdInput);
                flashSaved('Google OAuth Client ID updated.');
              }}
            >
              Save
            </button>
          </div>
        </div>

        <div className="row-wrap">
          <button type="button" className="btn" onClick={exportJson}>
            <Download size={15} /> Export JSON
          </button>
          <button type="button" className="btn" onClick={exportCsv}>
            <Download size={15} /> Export Food CSV
          </button>
          {latestWeight && (
            <span className="small muted">
              Latest recorded weight:{' '}
              {convertWeight(
                latestWeight.weight,
                latestWeight.unit,
                settings.weightUnit,
              )}{' '}
              {settings.weightUnit}
            </span>
          )}
        </div>
      </div>

      {showTdeeModal && (
        <TdeeCalculatorModal
          initialProfile={settings.tdeeProfile}
          latestWeight={latestWeight}
          weightUnit={settings.weightUnit}
          onClose={() => setShowTdeeModal(false)}
          onApply={(res) => {
            setShowTdeeModal(false);
            setDailyCals(String(res.dailyLimits.calories));
            setDailyP(String(res.dailyLimits.proteinG));
            setDailyC(String(res.dailyLimits.carbsG));
            setDailyF(String(res.dailyLimits.fatG));
            setWeeklyCals(String(res.weeklyLimits.calories));
            setWeeklyP(String(res.weeklyLimits.proteinG));
            setWeeklyC(String(res.weeklyLimits.carbsG));
            setWeeklyF(String(res.weeklyLimits.fatG));
            void updateSettings({
              tdeeProfile: res.profile,
              dailyLimits: res.dailyLimits,
              weeklyLimits: res.weeklyLimits,
            });
            flashSaved('Recommended TDEE limits applied!');
          }}
        />
      )}
    </>
  );
};
