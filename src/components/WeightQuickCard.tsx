import React, { useEffect, useState } from 'react';
import { Scale, Check, Pencil } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { convertWeight } from '../utils/nutrition';
import { formatDisplayDate } from '../utils/dates';

export const WeightQuickCard: React.FC<{ prominent?: boolean }> = ({
  prominent = false,
}) => {
  const {
    weightLog,
    selectedDate,
    todayLogical,
    settings,
    logWeight,
  } = useAppState();

  const existing = weightLog.find((w) => w.logicalDate === selectedDate);
  const previous = [...weightLog]
    .filter((w) => w.logicalDate < selectedDate)
    .sort((a, b) => b.logicalDate.localeCompare(a.logicalDate))[0];

  const existingConverted = existing
    ? convertWeight(existing.weight, existing.unit, settings.weightUnit)
    : null;
  const previousConverted = previous
    ? convertWeight(previous.weight, previous.unit, settings.weightUnit)
    : null;

  const [isEditing, setIsEditing] = useState(!existing);
  const [inputValue, setInputValue] = useState(
    existingConverted !== null
      ? String(existingConverted)
      : previousConverted !== null
        ? String(previousConverted)
        : '',
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setIsEditing(!existing);
    setInputValue(
      existingConverted !== null
        ? String(existingConverted)
        : previousConverted !== null
          ? String(previousConverted)
          : '',
    );
  }, [selectedDate, existing, existingConverted, previousConverted]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(inputValue);
    if (!Number.isFinite(num) || num <= 0) return;
    setSaving(true);
    try {
      const saved = await logWeight(num, selectedDate);
      if (saved) setIsEditing(false);
    } finally {
      setSaving(false);
    }
  };

  if (existing && !isEditing && existingConverted !== null) {
    const delta =
      previousConverted !== null
        ? Math.round((existingConverted - previousConverted) * 10) / 10
        : null;

    return (
      <div className="card" style={{ padding: '12px 14px' }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="row" style={{ gap: 10 }}>
            <Scale size={18} color="var(--accent-text)" />
            <div>
              <div className="small muted">
                Weight ({formatDisplayDate(selectedDate, todayLogical)})
              </div>
              <div className="row" style={{ gap: 8 }}>
                <strong className="tabular" style={{ fontSize: '1.1rem' }}>
                  {existingConverted} {settings.weightUnit}
                </strong>
                {delta !== null && (
                  <span className="small muted tabular">
                    ({delta > 0 ? `+${delta}` : delta} vs prev)
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setIsEditing(true)}
          >
            <Pencil size={14} /> Edit
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      className="card"
      onSubmit={handleSave}
      style={{
        borderColor: prominent ? 'var(--accent)' : undefined,
        background: prominent ? 'var(--surface)' : undefined,
      }}
    >
      <div className="section-header" style={{ marginBottom: 6 }}>
        <div className="row" style={{ gap: 8 }}>
          <Scale size={18} color="var(--accent-text)" />
          <h3 className="section-title">
            {prominent
              ? `Good morning — log ${formatDisplayDate(selectedDate, todayLogical)}'s weight`
              : `Log weight (${formatDisplayDate(selectedDate, todayLogical)})`}
          </h3>
        </div>
        {previousConverted !== null && (
          <span className="small muted tabular">
            Last: {previousConverted} {settings.weightUnit}
          </span>
        )}
      </div>

      <div className="row" style={{ gap: 8 }}>
        <input
          type="number"
          step="0.1"
          min="20"
          max="999"
          inputMode="decimal"
          aria-label={`Weight in ${settings.weightUnit}`}
          placeholder={`e.g. ${previousConverted ?? 180.0}`}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          className="input tabular"
          style={{ fontSize: '1.1rem', fontWeight: 700 }}
        />
        <span className="muted" style={{ fontWeight: 700 }}>
          {settings.weightUnit}
        </span>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={saving || !inputValue || Number(inputValue) <= 0}
        >
          <Check size={16} /> Save
        </button>
        {existing && (
          <button
            type="button"
            className="btn"
            onClick={() => setIsEditing(false)}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
};
