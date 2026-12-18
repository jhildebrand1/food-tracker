import React from 'react';
import { X, Pencil } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { formatDisplayDate } from '../utils/dates';
import {
  convertWeight,
  macroCaloriePercentages,
  sumMacros,
} from '../utils/nutrition';

export const DayDetailDrawer: React.FC<{
  logicalDate: string | null;
  onClose: () => void;
}> = ({ logicalDate, onClose }) => {
  const {
    foodLog,
    weightLog,
    settings,
    todayLogical,
    setSelectedDate,
    setActiveTab,
  } = useAppState();

  if (!logicalDate) return null;

  const dayFoods = foodLog.filter((f) => f.logicalDate === logicalDate);
  const totals = sumMacros(dayFoods);
  const pct = macroCaloriePercentages(totals);
  const dayWeight = weightLog.find((w) => w.logicalDate === logicalDate);
  const convertedWeight = dayWeight
    ? convertWeight(dayWeight.weight, dayWeight.unit, settings.weightUnit)
    : null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-panel">
        <div className="section-header" style={{ marginBottom: 0 }}>
          <div>
            <h3 className="section-title">
              {formatDisplayDate(logicalDate, todayLogical)}
            </h3>
            <div className="small muted">{logicalDate}</div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="grid-2">
          <div className="card-subtle">
            <div className="small muted">Calories</div>
            <div className="tabular" style={{ fontSize: '1.25rem', fontWeight: 800 }}>
              {Math.round(totals.calories)} kcal
            </div>
            <div className="small muted tabular">
              Goal: {settings.dailyLimits.calories} kcal
            </div>
          </div>
          <div className="card-subtle">
            <div className="small muted">Weight</div>
            <div className="tabular" style={{ fontSize: '1.25rem', fontWeight: 800 }}>
              {convertedWeight !== null
                ? `${convertedWeight} ${settings.weightUnit}`
                : '—'}
            </div>
          </div>
        </div>

        <div className="row-wrap">
          <span className="macro-badge tabular">
            <span className="dot" style={{ background: 'var(--protein)' }} />
            Protein {totals.proteinG}g ({pct.proteinPct}%)
          </span>
          <span className="macro-badge tabular">
            <span className="dot" style={{ background: 'var(--carbs)' }} />
            Carbs {totals.carbsG}g ({pct.carbsPct}%)
          </span>
          <span className="macro-badge tabular">
            <span className="dot" style={{ background: 'var(--fat)' }} />
            Fat {totals.fatG}g ({pct.fatPct}%)
          </span>
        </div>

        <div className="food-list">
          {dayFoods.length === 0 ? (
            <div className="card-subtle muted">No food logged on this date.</div>
          ) : (
            dayFoods.map((item) => (
              <div
                key={item.id}
                className="card-subtle row"
                style={{ justifyContent: 'space-between' }}
              >
                <div>
                  <div style={{ fontWeight: 600 }}>{item.name}</div>
                  <div className="small muted">
                    {item.multiplier !== 1 ? `${item.multiplier}× ` : ''}
                    {item.servingLabel} · P {item.proteinG}g · C {item.carbsG}g · F{' '}
                    {item.fatG}g
                  </div>
                </div>
                <strong className="tabular">{Math.round(item.calories)} kcal</strong>
              </div>
            ))
          )}
        </div>

        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setSelectedDate(logicalDate);
              setActiveTab('add');
              onClose();
            }}
          >
            <Pencil size={15} /> Edit This Day
          </button>
        </div>
      </div>
    </div>
  );
};
