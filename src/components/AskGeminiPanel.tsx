import React, { useEffect, useState } from 'react';
import { Sparkles, Camera, Upload, X, Check, RefreshCw, Key } from 'lucide-react';
import type { GeminiDraftItem } from '../types/models';
import { useAppState } from '../context/AppStateContext';
import { estimateFoodWithGemini } from '../services/gemini';
import { compressImageToBase64 } from '../utils/image';

export const AskGeminiPanel: React.FC<{
  initialPrompt?: string;
  onOpenSettings: () => void;
  onLogged?: () => void;
}> = ({ initialPrompt = '', onOpenSettings, onLogged }) => {
  const { geminiApiKey, setGeminiApiKey, logFoods, selectedDate } = useAppState();
  const [promptText, setPromptText] = useState(initialPrompt);
  const [inlineKey, setInlineKey] = useState('');
  const [photo, setPhoto] = useState<{
    base64: string;
    mimeType: string;
    previewUrl: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [draftItems, setDraftItems] = useState<GeminiDraftItem[]>([]);
  const [refinementText, setRefinementText] = useState('');

  useEffect(() => {
    if (initialPrompt) setPromptText(initialPrompt);
  }, [initialPrompt]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    try {
      const compressed = await compressImageToBase64(file);
      setPhoto(compressed);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to process selected image.',
      );
    }
  };

  const runEstimate = async (isRefinement = false) => {
    if (!geminiApiKey) return;
    if (!isRefinement && !promptText.trim() && !photo) {
      setErrorMsg('Describe your food and/or attach a photo first.');
      return;
    }
    if (isRefinement && !refinementText.trim()) return;

    setLoading(true);
    setErrorMsg(null);
    try {
      const items = await estimateFoodWithGemini({
        apiKey: geminiApiKey,
        text: promptText,
        imageBase64: photo?.base64,
        imageMimeType: photo?.mimeType,
        previousItems: isRefinement ? draftItems : undefined,
        refinementNote: isRefinement ? refinementText : undefined,
      });
      setDraftItems(items);
      if (isRefinement) setRefinementText('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Ask Gemini failed to estimate.',
      );
    } finally {
      setLoading(false);
    }
  };

  const updateItem = (
    tempId: string,
    patch: Partial<GeminiDraftItem>,
  ) => {
    setDraftItems((prev) =>
      prev.map((item) => (item.tempId === tempId ? { ...item, ...patch } : item)),
    );
  };

  const handleLogSelected = async () => {
    const chosen = draftItems.filter((i) => i.selected);
    if (chosen.length === 0) return;
    const saved = await logFoods(
      chosen.map((item) => ({ candidate: item, multiplier: 1 })),
      selectedDate,
    );
    if (saved) {
      setDraftItems([]);
      setPromptText('');
      setPhoto(null);
      setRefinementText('');
      onLogged?.();
    }
  };

  const selectedTotals = draftItems
    .filter((i) => i.selected)
    .reduce(
      (acc, i) => ({
        calories: acc.calories + i.calories,
        proteinG: acc.proteinG + i.proteinG,
        carbsG: acc.carbsG + i.carbsG,
        fatG: acc.fatG + i.fatG,
      }),
      { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 },
    );

  if (!geminiApiKey) {
    return (
      <div className="card-subtle" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="row" style={{ gap: 8 }}>
          <Key size={18} color="var(--accent-text)" />
          <strong>Add your Gemini API Key to use Ask Gemini</strong>
        </div>
        <p className="muted small" style={{ margin: 0 }}>
          Grab a free API key from Google AI Studio (instructions in README) and
          paste it below or in Settings. It stays private in your browser/Drive
          AppData and is never stored in Git.
        </p>
        <div className="row">
          <input
            type="password"
            placeholder="Paste Gemini API key (AIza...)"
            value={inlineKey}
            onChange={(e) => setInlineKey(e.target.value)}
            className="input"
          />
          <button
            type="button"
            className="btn btn-primary"
            disabled={!inlineKey.trim()}
            onClick={() => void setGeminiApiKey(inlineKey)}
          >
            Save Key
          </button>
        </div>
        <button type="button" className="btn btn-sm" onClick={onOpenSettings}>
          Open Settings
        </button>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="row-wrap">
        <label className="btn" style={{ flex: 1 }}>
          <Camera size={16} /> Take Photo
          <input
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: 'none' }}
            onChange={(e) => void handlePhotoChange(e)}
          />
        </label>
        <label className="btn" style={{ flex: 1 }}>
          <Upload size={16} /> Upload Photo
          <input
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => void handlePhotoChange(e)}
          />
        </label>
      </div>

      {photo && (
        <div
          className="row"
          style={{
            justifyContent: 'space-between',
            background: 'var(--surface-subtle)',
            padding: 8,
            borderRadius: 'var(--radius-sm)',
          }}
        >
          <div className="row">
            <img
              src={photo.previewUrl}
              alt="Meal preview"
              style={{
                width: 56,
                height: 56,
                objectFit: 'cover',
                borderRadius: 8,
              }}
            />
            <span className="small muted">Photo ready for Gemini</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Remove photo"
            onClick={() => setPhoto(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div className="field">
        <label htmlFor="gemini-food-input">
          Describe what you ate (photo optional)
        </label>
        <textarea
          id="gemini-food-input"
          className="textarea"
          placeholder='e.g. "2 scrambled eggs, 2 strips bacon, sourdough toast with butter" or "Chipotle chicken bowl with guac, ate 3/4"'
          value={promptText}
          onChange={(e) => setPromptText(e.target.value)}
        />
      </div>

      <button
        type="button"
        className="btn btn-primary"
        disabled={loading || (!promptText.trim() && !photo)}
        onClick={() => void runEstimate(false)}
      >
        <Sparkles size={16} />
        {loading ? 'Estimating with Gemini...' : 'Estimate Calories & Macros'}
      </button>

      {errorMsg && <div className="banner banner-danger">{errorMsg}</div>}

      {draftItems.length > 0 && (
        <div className="card" style={{ borderColor: 'var(--accent)', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="section-header" style={{ marginBottom: 0 }}>
            <h4 className="section-title">Review & Edit Estimate</h4>
            <span className="tabular small" style={{ fontWeight: 700 }}>
              {Math.round(selectedTotals.calories)} kcal · P{' '}
              {Math.round(selectedTotals.proteinG)}g · C{' '}
              {Math.round(selectedTotals.carbsG)}g · F{' '}
              {Math.round(selectedTotals.fatG)}g
            </span>
          </div>

          <div className="food-list">
            {draftItems.map((item) => (
              <div key={item.tempId} className="card-subtle" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <label className="row" style={{ flex: 1, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={item.selected}
                      onChange={(e) =>
                        updateItem(item.tempId, { selected: e.target.checked })
                      }
                    />
                    <input
                      className="input"
                      style={{ minHeight: 34, fontWeight: 600 }}
                      value={item.name}
                      onChange={(e) =>
                        updateItem(item.tempId, { name: e.target.value })
                      }
                    />
                  </label>
                </div>

                <div className="grid-2">
                  <input
                    className="input"
                    style={{ minHeight: 32, fontSize: '0.82rem' }}
                    aria-label="Serving size"
                    value={item.servingLabel}
                    onChange={(e) =>
                      updateItem(item.tempId, { servingLabel: e.target.value })
                    }
                  />
                  {item.assumptions && (
                    <div className="small muted" style={{ alignSelf: 'center' }}>
                      {item.assumptions}
                    </div>
                  )}
                </div>

                <div className="grid-4">
                  <div className="field">
                    <label>kcal</label>
                    <input
                      type="number"
                      className="input tabular"
                      style={{ minHeight: 34 }}
                      value={item.calories}
                      onChange={(e) =>
                        updateItem(item.tempId, {
                          calories: Number(e.target.value) || 0,
                        })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Protein (g)</label>
                    <input
                      type="number"
                      step="0.1"
                      className="input tabular"
                      style={{ minHeight: 34 }}
                      value={item.proteinG}
                      onChange={(e) =>
                        updateItem(item.tempId, {
                          proteinG: Number(e.target.value) || 0,
                        })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Carbs (g)</label>
                    <input
                      type="number"
                      step="0.1"
                      className="input tabular"
                      style={{ minHeight: 34 }}
                      value={item.carbsG}
                      onChange={(e) =>
                        updateItem(item.tempId, {
                          carbsG: Number(e.target.value) || 0,
                        })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Fat (g)</label>
                    <input
                      type="number"
                      step="0.1"
                      className="input tabular"
                      style={{ minHeight: 34 }}
                      value={item.fatG}
                      onChange={(e) =>
                        updateItem(item.tempId, {
                          fatG: Number(e.target.value) || 0,
                        })
                      }
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="row">
            <input
              type="text"
              className="input"
              placeholder='Refine: e.g. "half portion, no butter"'
              value={refinementText}
              onChange={(e) => setRefinementText(e.target.value)}
            />
            <button
              type="button"
              className="btn"
              disabled={loading || !refinementText.trim()}
              onClick={() => void runEstimate(true)}
            >
              <RefreshCw size={15} /> Refine
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            disabled={!draftItems.some((i) => i.selected)}
            onClick={() => void handleLogSelected()}
          >
            <Check size={17} /> Log Selected ({draftItems.filter((i) => i.selected).length})
          </button>
        </div>
      )}
    </div>
  );
};
