import React from 'react';
import { useAppState } from '../context/AppStateContext';
import { computeBudgetSummary } from '../utils/nutrition';

function formatRemain(val: number, unit: string): { text: string; isOver: boolean } {
  const rounded = unit === 'kcal' ? Math.round(val) : Math.round(val * 10) / 10;
  if (rounded < 0) {
    return {
      text: `${Math.abs(rounded)}${unit === 'kcal' ? '' : unit} over`,
      isOver: true,
    };
  }
  return {
    text: `${rounded}${unit === 'kcal' ? '' : unit} left`,
    isOver: false,
  };
}

interface MeterRowProps {
  label: string;
  consumed: number;
  limit: number;
  weeklyRemaining: number;
  unit: string;
  color: string;
}

const MeterRow: React.FC<MeterRowProps> = ({
  label,
  consumed,
  limit,
  weeklyRemaining,
  unit,
  color,
}) => {
  const pct = limit > 0 ? Math.min(100, Math.round((consumed / limit) * 100)) : 0;
  const dayRem = formatRemain(limit - consumed, unit);
  const weekRem = formatRemain(weeklyRemaining, unit);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <div
        className="row"
        style={{ justifyContent: 'space-between', fontSize: '0.84rem' }}
      >
        <span className="row" style={{ gap: 6, fontWeight: 600 }}>
          <span className="dot" style={{ background: color }} />
          {label}
        </span>
        <span className="tabular">
          <strong>{Math.round(consumed * 10) / 10}</strong> / {limit}
          {unit === 'kcal' ? ' kcal' : 'g'} ·{' '}
          <span style={{ color: dayRem.isOver ? 'var(--danger)' : 'var(--accent-text)', fontWeight: 700 }}>
            {dayRem.text}
          </span>
        </span>
      </div>
      <div className="progress-track">
        <div
          className={`progress-fill ${dayRem.isOver ? 'is-over' : ''}`}
          style={{
            width: `${pct}%`,
            background: dayRem.isOver ? undefined : color,
          }}
        />
      </div>
      <div className="small muted tabular" style={{ textAlign: 'right' }}>
        Week:{' '}
        <span style={{ color: weekRem.isOver ? 'var(--danger)' : 'var(--text-muted)', fontWeight: 600 }}>
          {weekRem.text}
        </span>
      </div>
    </div>
  );
};

export const RemainingBudgetBar: React.FC<{ compact?: boolean }> = ({
  compact = false,
}) => {
  const { foodLog, selectedDate, settings } = useAppState();
  const budget = computeBudgetSummary(foodLog, selectedDate, settings);
  const calDayRem = formatRemain(budget.dayRemaining.calories, 'kcal');
  const calWeekRem = formatRemain(budget.weekRemaining.calories, 'kcal');

  if (compact) {
    return (
      <div className="card" style={{ padding: '10px 12px' }}>
        <div
          className="row"
          style={{ justifyContent: 'space-between', marginBottom: 6 }}
        >
          <div>
            <div className="small muted">Today Left</div>
            <div
              className="tabular"
              style={{
                fontWeight: 800,
                fontSize: '1.15rem',
                color: calDayRem.isOver ? 'var(--danger)' : 'var(--accent-text)',
              }}
            >
              {calDayRem.text === '0 left' ? '0 kcal left' : `${calDayRem.text.replace(' left', ' kcal left').replace(' over', ' kcal over')}`}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="small muted">
              Week Left ({budget.weekDaysLeft}d left)
            </div>
            <div
              className="tabular"
              style={{
                fontWeight: 700,
                fontSize: '0.96rem',
                color: calWeekRem.isOver ? 'var(--danger)' : 'var(--text)',
              }}
            >
              {calWeekRem.text} kcal · ~{budget.dailyPaceRemainingCalories}/day
            </div>
          </div>
        </div>
        <div className="row-wrap" style={{ justifyContent: 'space-between' }}>
          <span className="macro-badge tabular">
            <span className="dot" style={{ background: 'var(--protein)' }} />
            P {Math.round(budget.dayRemaining.proteinG)}g left
          </span>
          <span className="macro-badge tabular">
            <span className="dot" style={{ background: 'var(--carbs)' }} />
            C {Math.round(budget.dayRemaining.carbsG)}g left
          </span>
          <span className="macro-badge tabular">
            <span className="dot" style={{ background: 'var(--fat)' }} />
            F {Math.round(budget.dayRemaining.fatG)}g left
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="grid-2">
        <div className="card-subtle">
          <div className="small muted">Daily Remaining</div>
          <div
            className="tabular"
            style={{
              fontSize: '1.45rem',
              fontWeight: 800,
              color: calDayRem.isOver ? 'var(--danger)' : 'var(--accent-text)',
            }}
          >
            {calDayRem.text}
          </div>
          <div className="small muted tabular">
            {Math.round(budget.dayConsumed.calories)} / {settings.dailyLimits.calories} kcal
          </div>
        </div>

        <div className="card-subtle">
          <div className="small muted">Weekly Remaining</div>
          <div
            className="tabular"
            style={{
              fontSize: '1.45rem',
              fontWeight: 800,
              color: calWeekRem.isOver ? 'var(--danger)' : 'var(--text)',
            }}
          >
            {calWeekRem.text}
          </div>
          <div className="small muted tabular">
            {Math.round(budget.weekConsumed.calories)} / {settings.weeklyLimits.calories} kcal (~{budget.dailyPaceRemainingCalories}/day)
          </div>
        </div>
      </div>

      <MeterRow
        label="Calories"
        consumed={budget.dayConsumed.calories}
        limit={settings.dailyLimits.calories}
        weeklyRemaining={budget.weekRemaining.calories}
        unit="kcal"
        color="var(--accent)"
      />
      <MeterRow
        label="Protein"
        consumed={budget.dayConsumed.proteinG}
        limit={settings.dailyLimits.proteinG}
        weeklyRemaining={budget.weekRemaining.proteinG}
        unit="g"
        color="var(--protein)"
      />
      <MeterRow
        label="Carbs"
        consumed={budget.dayConsumed.carbsG}
        limit={settings.dailyLimits.carbsG}
        weeklyRemaining={budget.weekRemaining.carbsG}
        unit="g"
        color="var(--carbs)"
      />
      <MeterRow
        label="Fat"
        consumed={budget.dayConsumed.fatG}
        limit={settings.dailyLimits.fatG}
        weeklyRemaining={budget.weekRemaining.fatG}
        unit="g"
        color="var(--fat)"
      />
    </div>
  );
};
