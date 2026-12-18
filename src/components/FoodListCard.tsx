import React, { useState } from 'react';
import { Pencil, Trash2, Check, X } from 'lucide-react';
import type { FoodEntry } from '../types/models';
import { useAppState } from '../context/AppStateContext';
import { formatTimeShort } from '../utils/dates';
import { scaleMacros } from '../utils/nutrition';

const SOURCE_LABELS: Record<FoodEntry['source'], string> = {
  manual: 'Manual',
  quick_add: 'Quick Add',
  recent: 'Recent',
  search: 'Search',
  barcode: 'Barcode',
  gemini: 'Ask Gemini',
};

export const FoodListCard: React.FC<{
  entries: FoodEntry[];
  title?: string;
  onAddClick?: () => void;
}> = ({ entries, title = 'Logged Foods', onAddClick }) => {
  const { updateFoodEntry, deleteFoodEntry } = useAppState();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<FoodEntry | null>(null);

  const startEdit = (entry: FoodEntry) => {
    setEditingId(entry.id);
    setDraft({ ...entry });
  };

  const applyMultiplierPreset = (mult: number) => {
    if (!draft) return;
    const oldMult = draft.multiplier > 0 ? draft.multiplier : 1;
    const base = {
      calories: draft.calories / oldMult,
      proteinG: draft.proteinG / oldMult,
      carbsG: draft.carbsG / oldMult,
      fatG: draft.fatG / oldMult,
    };
    const scaled = scaleMacros(base, mult);
    setDraft({
      ...draft,
      multiplier: mult,
      calories: scaled.calories,
      proteinG: scaled.proteinG,
      carbsG: scaled.carbsG,
      fatG: scaled.fatG,
    });
  };

  const saveEdit = async () => {
    if (!draft) return;
    await updateFoodEntry(draft);
    setEditingId(null);
    setDraft(null);
  };

  return (
    <div className="card">
      <div className="section-header">
        <h3 className="section-title">
          {title} ({entries.length})
        </h3>
        {onAddClick && (
          <button type="button" className="btn btn-sm btn-primary" onClick={onAddClick}>
            + Add Food
          </button>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="card-subtle muted" style={{ textAlign: 'center', padding: 18 }}>
          Nothing logged for this date yet.
        </div>
      ) : (
        <div className="food-list">
          {entries.map((entry) => {
            const isEditing = editingId === entry.id && draft !== null;
            if (isEditing && draft) {
              return (
                <div key={entry.id} className="food-item">
                  <div className="field">
                    <label>Food Name</label>
                    <input
                      className="input"
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                    />
                  </div>
                  <div className="row-wrap">
                    <span className="small muted">Portion:</span>
                    {[0.5, 1, 1.5, 2].map((mult) => (
                      <button
                        key={mult}
                        type="button"
                        className={`chip ${draft.multiplier === mult ? 'active' : ''}`}
                        onClick={() => applyMultiplierPreset(mult)}
                      >
                        {mult}x
                      </button>
                    ))}
                  </div>
                  <div className="grid-4">
                    <div className="field">
                      <label>Calories</label>
                      <input
                        type="number"
                        className="input tabular"
                        value={draft.calories}
                        onChange={(e) =>
                          setDraft({ ...draft, calories: Number(e.target.value) || 0 })
                        }
                      />
                    </div>
                    <div className="field">
                      <label>Protein (g)</label>
                      <input
                        type="number"
                        step="0.1"
                        className="input tabular"
                        value={draft.proteinG}
                        onChange={(e) =>
                          setDraft({ ...draft, proteinG: Number(e.target.value) || 0 })
                        }
                      />
                    </div>
                    <div className="field">
                      <label>Carbs (g)</label>
                      <input
                        type="number"
                        step="0.1"
                        className="input tabular"
                        value={draft.carbsG}
                        onChange={(e) =>
                          setDraft({ ...draft, carbsG: Number(e.target.value) || 0 })
                        }
                      />
                    </div>
                    <div className="field">
                      <label>Fat (g)</label>
                      <input
                        type="number"
                        step="0.1"
                        className="input tabular"
                        value={draft.fatG}
                        onChange={(e) =>
                          setDraft({ ...draft, fatG: Number(e.target.value) || 0 })
                        }
                      />
                    </div>
                  </div>
                  <div className="row" style={{ justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setEditingId(null);
                        setDraft(null);
                      }}
                    >
                      <X size={14} /> Cancel
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={saveEdit}
                    >
                      <Check size={14} /> Save
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div key={entry.id} className="food-item">
                <div className="food-item-top">
                  <div>
                    <div className="food-name">{entry.name}</div>
                    <div className="small muted">
                      {entry.multiplier !== 1 ? `${entry.multiplier}× ` : ''}
                      {entry.servingLabel} · {SOURCE_LABELS[entry.source]}
                      {entry.loggedAt ? ` · ${formatTimeShort(entry.loggedAt)}` : ''}
                    </div>
                  </div>
                  <div className="food-cals tabular">{Math.round(entry.calories)} kcal</div>
                </div>

                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <div className="row-wrap">
                    <span className="macro-badge tabular">
                      <span className="dot" style={{ background: 'var(--protein)' }} />
                      P {entry.proteinG}g
                    </span>
                    <span className="macro-badge tabular">
                      <span className="dot" style={{ background: 'var(--carbs)' }} />
                      C {entry.carbsG}g
                    </span>
                    <span className="macro-badge tabular">
                      <span className="dot" style={{ background: 'var(--fat)' }} />
                      F {entry.fatG}g
                    </span>
                  </div>
                  <div className="row">
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Edit ${entry.name}`}
                      onClick={() => startEdit(entry)}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Delete ${entry.name}`}
                      onClick={() => void deleteFoodEntry(entry.id)}
                    >
                      <Trash2 size={14} color="var(--danger)" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
