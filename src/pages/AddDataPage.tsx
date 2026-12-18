import React, { Suspense, lazy, useMemo, useState } from 'react';
import {
  Search,
  ScanBarcode,
  Sparkles,
  PlusCircle,
  Check,
  Globe,
} from 'lucide-react';
import type { FoodCandidate, SavedFood } from '../types/models';
import { useAppState } from '../context/AppStateContext';
import { DateNavigator } from '../components/DateNavigator';
import { RemainingBudgetBar } from '../components/RemainingBudgetBar';
import { WeightQuickCard } from '../components/WeightQuickCard';
import { FoodListCard } from '../components/FoodListCard';
import { AskGeminiPanel } from '../components/AskGeminiPanel';

const BarcodeScanner = lazy(() =>
  import('../components/BarcodeScanner').then((m) => ({
    default: m.BarcodeScanner,
  })),
);
import { searchOpenFoodFacts } from '../services/openFoodFacts';
import { scaleMacros } from '../utils/nutrition';

function savedToCandidate(sf: SavedFood): FoodCandidate {
  return {
    id: sf.id,
    name: sf.name,
    servingLabel: sf.defaultServingLabel,
    calories: sf.calories,
    proteinG: sf.proteinG,
    carbsG: sf.carbsG,
    fatG: sf.fatG,
    source: 'recent',
    barcode: sf.barcode,
  };
}

export const AddDataPage: React.FC = () => {
  const {
    foodLog,
    savedFoods,
    selectedDate,
    addMode,
    setAddMode,
    setActiveTab,
    logFoods,
  } = useAppState();

  const [query, setQuery] = useState('');
  const [offResults, setOffResults] = useState<FoodCandidate[]>([]);
  const [searchingOff, setSearchingOff] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [selectedCandidate, setSelectedCandidate] =
    useState<FoodCandidate | null>(null);
  const [multiplier, setMultiplier] = useState(1);
  const [geminiPrefill, setGeminiPrefill] = useState('');

  // Quick Add state
  const [quickName, setQuickName] = useState('');
  const [quickCals, setQuickCals] = useState('');
  const [quickProtein, setQuickProtein] = useState('');
  const [quickCarbs, setQuickCarbs] = useState('');
  const [quickFat, setQuickFat] = useState('');

  const dayFoods = useMemo(
    () => foodLog.filter((f) => f.logicalDate === selectedDate),
    [foodLog, selectedDate],
  );

  const matchingSaved = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...savedFoods].sort((a, b) =>
      b.lastUsedAt.localeCompare(a.lastUsedAt),
    );
    if (!q) return sorted.slice(0, 12);
    return sorted
      .filter((sf) => sf.name.toLowerCase().includes(q))
      .slice(0, 15);
  }, [savedFoods, query]);

  const handleOffSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!query.trim()) return;
    setSearchingOff(true);
    setSearchError(null);
    try {
      const results = await searchOpenFoodFacts(query);
      setOffResults(results);
      if (results.length === 0) {
        setSearchError(
          'No packaged matches found in Open Food Facts. Try Ask Gemini below!',
        );
      }
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : 'Search failed.',
      );
    } finally {
      setSearchingOff(false);
    }
  };

  const handleQuickLogCandidate = async (
    candidate: FoodCandidate,
    mult = 1,
  ) => {
    const saved = await logFoods([{ candidate, multiplier: mult }], selectedDate);
    if (saved) {
      setSelectedCandidate(null);
      setMultiplier(1);
    }
  };

  const handleQuickAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cals = Number(quickCals);
    if (!Number.isFinite(cals) || cals <= 0) return;

    const saved = await logFoods(
      [
        {
          candidate: {
            name: quickName.trim() || 'Quick Add',
            servingLabel: '1 entry',
            calories: Math.round(cals),
            proteinG: Number(quickProtein) || 0,
            carbsG: Number(quickCarbs) || 0,
            fatG: Number(quickFat) || 0,
            source: 'quick_add',
          },
          multiplier: 1,
        },
      ],
      selectedDate,
    );

    if (saved) {
      setQuickName('');
      setQuickCals('');
      setQuickProtein('');
      setQuickCarbs('');
      setQuickFat('');
    }
  };

  const scaledPreview = selectedCandidate
    ? scaleMacros(selectedCandidate, multiplier)
    : null;

  return (
    <>
      <DateNavigator />
      <RemainingBudgetBar compact />
      <WeightQuickCard />

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="segmented" role="tablist" aria-label="Food entry method">
          <button
            type="button"
            role="tab"
            aria-selected={addMode === 'search'}
            className={`seg-btn ${addMode === 'search' ? 'active' : ''}`}
            onClick={() => setAddMode('search')}
          >
            <Search size={15} /> Search
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={addMode === 'barcode'}
            className={`seg-btn ${addMode === 'barcode' ? 'active' : ''}`}
            onClick={() => setAddMode('barcode')}
          >
            <ScanBarcode size={15} /> Barcode
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={addMode === 'gemini'}
            className={`seg-btn ${addMode === 'gemini' ? 'active' : ''}`}
            onClick={() => setAddMode('gemini')}
          >
            <Sparkles size={15} /> Ask Gemini
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={addMode === 'quick'}
            className={`seg-btn ${addMode === 'quick' ? 'active' : ''}`}
            onClick={() => setAddMode('quick')}
          >
            <PlusCircle size={15} /> Quick
          </button>
        </div>

        {addMode === 'search' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <form className="row" onSubmit={(e) => void handleOffSearch(e)}>
              <input
                type="search"
                className="input"
                placeholder="Filter recent foods or search database..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (!e.target.value.trim()) {
                    setOffResults([]);
                    setSearchError(null);
                  }
                }}
              />
              <button
                type="submit"
                className="btn"
                disabled={searchingOff || !query.trim()}
              >
                <Globe size={15} /> {searchingOff ? '...' : 'Search Web'}
              </button>
            </form>

            {query.trim() && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setGeminiPrefill(query.trim());
                  setAddMode('gemini');
                }}
              >
                <Sparkles size={14} /> Estimate &ldquo;{query.trim()}&rdquo; with Ask Gemini
              </button>
            )}

            {selectedCandidate && scaledPreview && (
              <div
                className="card-subtle"
                style={{
                  borderColor: 'var(--accent)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <strong>{selectedCandidate.name}</strong>
                  <span className="tabular" style={{ fontWeight: 700 }}>
                    {scaledPreview.calories} kcal
                  </span>
                </div>
                <div className="small muted">
                  Base: {selectedCandidate.servingLabel} · P {scaledPreview.proteinG}g
                  · C {scaledPreview.carbsG}g · F {scaledPreview.fatG}g
                </div>
                <div className="row-wrap">
                  {[0.5, 1, 1.5, 2].map((mult) => (
                    <button
                      key={mult}
                      type="button"
                      className={`chip ${multiplier === mult ? 'active' : ''}`}
                      onClick={() => setMultiplier(mult)}
                    >
                      {mult}x
                    </button>
                  ))}
                  <input
                    type="number"
                    step="0.25"
                    min="0.1"
                    className="input tabular"
                    style={{ width: 72, minHeight: 30, padding: '2px 6px' }}
                    value={multiplier}
                    onChange={(e) => setMultiplier(Number(e.target.value) || 1)}
                  />
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    style={{ marginLeft: 'auto' }}
                    onClick={() =>
                      void handleQuickLogCandidate(selectedCandidate, multiplier)
                    }
                  >
                    <Check size={14} /> Log
                  </button>
                </div>
              </div>
            )}

            {searchError && <div className="banner banner-info">{searchError}</div>}

            {matchingSaved.length > 0 && (
              <div>
                <div className="small muted" style={{ fontWeight: 700, marginBottom: 6 }}>
                  Recent & Saved Foods
                </div>
                <div className="food-list">
                  {matchingSaved.map((sf) => {
                    const candidate = savedToCandidate(sf);
                    return (
                      <div
                        key={sf.id}
                        className="card-subtle row"
                        style={{ justifyContent: 'space-between' }}
                      >
                        <div
                          style={{ flex: 1, cursor: 'pointer' }}
                          onClick={() => {
                            setSelectedCandidate(candidate);
                            setMultiplier(1);
                          }}
                        >
                          <div style={{ fontWeight: 600 }}>{sf.name}</div>
                          <div className="small muted tabular">
                            {sf.defaultServingLabel} · {Math.round(sf.calories)} kcal · P{' '}
                            {sf.proteinG}g · C {sf.carbsG}g · F {sf.fatG}g
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => void handleQuickLogCandidate(candidate, 1)}
                        >
                          +1x
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {offResults.length > 0 && (
              <div>
                <div className="small muted" style={{ fontWeight: 700, marginBottom: 6 }}>
                  Open Food Facts Results
                </div>
                <div className="food-list">
                  {offResults.map((item, idx) => (
                    <div
                      key={`${item.barcode ?? item.name}-${idx}`}
                      className="card-subtle row"
                      style={{ justifyContent: 'space-between' }}
                    >
                      <div
                        style={{ flex: 1, cursor: 'pointer' }}
                        onClick={() => {
                          setSelectedCandidate(item);
                          setMultiplier(1);
                        }}
                      >
                        <div style={{ fontWeight: 600 }}>{item.name}</div>
                        <div className="small muted tabular">
                          {item.servingLabel} · {item.calories} kcal · P{' '}
                          {item.proteinG}g · C {item.carbsG}g · F {item.fatG}g
                        </div>
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => void handleQuickLogCandidate(item, 1)}
                      >
                        +1x
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {addMode === 'barcode' && (
          <Suspense fallback={<div className="muted">Loading barcode scanner...</div>}>
            <BarcodeScanner
              onSwitchToGemini={(note) => {
                setGeminiPrefill(note);
                setAddMode('gemini');
              }}
            />
          </Suspense>
        )}

        {addMode === 'gemini' && (
          <AskGeminiPanel
            initialPrompt={geminiPrefill}
            onOpenSettings={() => setActiveTab('settings')}
          />
        )}

        {addMode === 'quick' && (
          <form
            onSubmit={(e) => void handleQuickAddSubmit(e)}
            style={{ display: 'flex', flexDirection: 'column', gap: 10 }}
          >
            <div className="field">
              <label htmlFor="quick-name">Label (optional)</label>
              <input
                id="quick-name"
                type="text"
                className="input"
                placeholder="e.g. Afternoon snack or Quick Add"
                value={quickName}
                onChange={(e) => setQuickName(e.target.value)}
              />
            </div>

            <div className="grid-4">
              <div className="field">
                <label htmlFor="quick-cal">Calories *</label>
                <input
                  id="quick-cal"
                  type="number"
                  inputMode="numeric"
                  required
                  className="input tabular"
                  placeholder="350"
                  value={quickCals}
                  onChange={(e) => setQuickCals(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="quick-p">Protein (g)</label>
                <input
                  id="quick-p"
                  type="number"
                  step="0.1"
                  inputMode="decimal"
                  className="input tabular"
                  placeholder="0"
                  value={quickProtein}
                  onChange={(e) => setQuickProtein(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="quick-c">Carbs (g)</label>
                <input
                  id="quick-c"
                  type="number"
                  step="0.1"
                  inputMode="decimal"
                  className="input tabular"
                  placeholder="0"
                  value={quickCarbs}
                  onChange={(e) => setQuickCarbs(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="quick-f">Fat (g)</label>
                <input
                  id="quick-f"
                  type="number"
                  step="0.1"
                  inputMode="decimal"
                  className="input tabular"
                  placeholder="0"
                  value={quickFat}
                  onChange={(e) => setQuickFat(e.target.value)}
                />
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={!quickCals || Number(quickCals) <= 0}
            >
              <Check size={17} /> Quick Log Calories
            </button>
          </form>
        )}
      </div>

      <FoodListCard entries={dayFoods} />
    </>
  );
};
