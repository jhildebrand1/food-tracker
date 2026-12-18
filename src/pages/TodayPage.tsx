import React from 'react';
import { ScanBarcode, Search, Sparkles, PlusCircle } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { DateNavigator } from '../components/DateNavigator';
import { WeightQuickCard } from '../components/WeightQuickCard';
import { RemainingBudgetBar } from '../components/RemainingBudgetBar';
import { FoodListCard } from '../components/FoodListCard';
import {
  formatShortDayLabel,
  getWeekBounds,
} from '../utils/dates';
import { computeBudgetSummary, sumMacros } from '../utils/nutrition';

export const TodayPage: React.FC = () => {
  const {
    settings,
    foodLog,
    weightLog,
    selectedDate,
    setSelectedDate,
    todayLogical,
    setActiveTab,
    setAddMode,
  } = useAppState();

  const dayFoods = foodLog.filter((f) => f.logicalDate === selectedDate);
  const hasFoodToday = foodLog.some((f) => f.logicalDate === todayLogical);
  const budget = computeBudgetSummary(foodLog, selectedDate, settings);
  const weekBounds = getWeekBounds(selectedDate, settings.weekStartsOn);

  const jumpToAdd = (mode: 'search' | 'barcode' | 'gemini' | 'quick') => {
    setAddMode(mode);
    setActiveTab('add');
  };

  return (
    <>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.2rem' }}>
            {!hasFoodToday && selectedDate === todayLogical
              ? `Good morning, ${settings.displayName}`
              : `${settings.displayName}'s Overview`}
          </h2>
          <div className="small muted">
            {!hasFoodToday && selectedDate === todayLogical
              ? 'Start with your morning weigh-in or quick-check this week.'
              : `Logical day rolls over at ${settings.dayRolloverHour}:00 AM`}
          </div>
        </div>
      </div>

      <DateNavigator />

      <WeightQuickCard prominent={!hasFoodToday} />

      {/* Quick Week Recap */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="section-header" style={{ marginBottom: 0 }}>
          <h3 className="section-title">Quick Week Recap</h3>
          <span className="small muted tabular">
            {Math.round(budget.weekConsumed.calories)} /{' '}
            {settings.weeklyLimits.calories} kcal
          </span>
        </div>

        <div className="week-strip">
          {weekBounds.days.map((day) => {
            const cals = sumMacros(
              foodLog.filter((f) => f.logicalDate === day),
            ).calories;
            const hasWeight = weightLog.some((w) => w.logicalDate === day);
            const pct =
              settings.dailyLimits.calories > 0
                ? Math.min(
                    100,
                    Math.round((cals / settings.dailyLimits.calories) * 100),
                  )
                : 0;
            const isOver = cals > settings.dailyLimits.calories;
            return (
              <button
                key={day}
                type="button"
                className={`week-cell ${day === selectedDate ? 'is-today' : ''}`}
                onClick={() => setSelectedDate(day)}
              >
                <span className="small" style={{ fontWeight: 700 }}>
                  {formatShortDayLabel(day)}
                </span>
                <div className="progress-track" style={{ height: 5 }}>
                  <div
                    className={`progress-fill ${isOver ? 'is-over' : ''}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="small muted tabular">
                  {cals > 0 ? Math.round(cals) : '—'}
                </span>
                <span className="small" style={{ color: hasWeight ? 'var(--accent-text)' : 'var(--border)' }}>
                  {hasWeight ? '● wt' : '○'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Fast Log Shortcuts */}
      <div className="grid-4">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => jumpToAdd('search')}
        >
          <Search size={16} /> Search / Recent
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => jumpToAdd('barcode')}
        >
          <ScanBarcode size={16} /> Barcode
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => jumpToAdd('gemini')}
        >
          <Sparkles size={16} /> Ask Gemini
        </button>
        <button
          type="button"
          className="btn"
          onClick={() => jumpToAdd('quick')}
        >
          <PlusCircle size={16} /> Quick Add
        </button>
      </div>

      <RemainingBudgetBar />

      <FoodListCard
        entries={dayFoods}
        onAddClick={() => jumpToAdd('search')}
      />
    </>
  );
};
