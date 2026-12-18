import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { TrendsRange } from '../types/models';
import { useAppState } from '../context/AppStateContext';
import {
  addDays,
  addMonths,
  addYears,
  formatDisplayDate,
  formatMonthDay,
  formatShortDayLabel,
  getMonthBounds,
  getWeekBounds,
  getYearBounds,
} from '../utils/dates';
import {
  buildWeightSeries,
  macroCaloriePercentages,
  sumMacros,
} from '../utils/nutrition';
import {
  CalorieMacroChart,
  WeightTrendChart,
  type CalorieBarPoint,
} from '../components/Charts';
import { DayDetailDrawer } from '../components/DayDetailDrawer';

export const TrendsPage: React.FC = () => {
  const { foodLog, weightLog, settings, todayLogical } = useAppState();
  const [range, setRange] = useState<TrendsRange>('week');
  const [anchorDate, setAnchorDate] = useState<string>(todayLogical);
  const [showMacroSplit, setShowMacroSplit] = useState(true);
  const [detailDate, setDetailDate] = useState<string | null>(null);

  const shiftPeriod = (dir: -1 | 1) => {
    if (range === 'day') setAnchorDate((d) => addDays(d, dir));
    else if (range === 'week') setAnchorDate((d) => addDays(d, dir * 7));
    else if (range === 'month') setAnchorDate((d) => addMonths(d, dir));
    else setAnchorDate((d) => addYears(d, dir));
  };

  const fullWeightSeries = useMemo(
    () => buildWeightSeries(weightLog, settings.weightUnit),
    [weightLog, settings.weightUnit],
  );

  const periodData = useMemo(() => {
    if (range === 'day') {
      const dayFoods = foodLog.filter((f) => f.logicalDate === anchorDate);
      const dayMacros = sumMacros(dayFoods);
      return {
        label: `${formatDisplayDate(anchorDate, todayLogical)} (${anchorDate})`,
        start: anchorDate,
        end: anchorDate,
        bars: [] as CalorieBarPoint[],
        totalMacros: dayMacros,
        loggedDaysCount: dayFoods.length > 0 ? 1 : 0,
        dayFoods,
      };
    }

    if (range === 'week') {
      const wb = getWeekBounds(anchorDate, settings.weekStartsOn);
      const bars: CalorieBarPoint[] = wb.days.map((d) => ({
        key: d,
        label: formatShortDayLabel(d),
        macros: sumMacros(foodLog.filter((f) => f.logicalDate === d)),
        clickableDate: d,
      }));
      const loggedDays = bars.filter((b) => b.macros.calories > 0);
      return {
        label: `${formatMonthDay(wb.start)} – ${formatMonthDay(wb.end)}`,
        start: wb.start,
        end: wb.end,
        bars,
        totalMacros: sumMacros(bars.map((b) => b.macros)),
        loggedDaysCount: loggedDays.length,
        dayFoods: [],
      };
    }

    if (range === 'month') {
      const mb = getMonthBounds(anchorDate);
      const bars: CalorieBarPoint[] = mb.days.map((d) => ({
        key: d,
        label: String(Number(d.slice(8))),
        macros: sumMacros(foodLog.filter((f) => f.logicalDate === d)),
        clickableDate: d,
      }));
      const loggedDays = bars.filter((b) => b.macros.calories > 0);
      return {
        label: mb.label,
        start: mb.start,
        end: mb.end,
        bars,
        totalMacros: sumMacros(bars.map((b) => b.macros)),
        loggedDaysCount: loggedDays.length,
        dayFoods: [],
      };
    }

    const yb = getYearBounds(anchorDate);
    const bars: CalorieBarPoint[] = yb.months.map((m) => {
      const monthEntries = foodLog.filter(
        (f) => f.logicalDate >= m.start && f.logicalDate <= m.end,
      );
      const distinctDays = new Set(monthEntries.map((f) => f.logicalDate)).size;
      const sum = sumMacros(monthEntries);
      const div = Math.max(1, distinctDays);
      return {
        key: m.monthKey,
        label: m.label,
        macros: {
          calories: Math.round(sum.calories / div),
          proteinG: Math.round((sum.proteinG / div) * 10) / 10,
          carbsG: Math.round((sum.carbsG / div) * 10) / 10,
          fatG: Math.round((sum.fatG / div) * 10) / 10,
        },
        clickableDate: `${m.monthKey}-01`,
      };
    });
    const yearEntries = foodLog.filter(
      (f) => f.logicalDate >= yb.start && f.logicalDate <= yb.end,
    );
    return {
      label: String(yb.year),
      start: yb.start,
      end: yb.end,
      bars,
      totalMacros: sumMacros(yearEntries),
      loggedDaysCount: new Set(yearEntries.map((f) => f.logicalDate)).size,
      dayFoods: [],
    };
  }, [range, anchorDate, foodLog, settings.weekStartsOn, todayLogical]);

  const filteredWeightSeries = useMemo(() => {
    if (range === 'day') {
      // Show trailing 14 days ending at anchorDate for context on Day view
      const start = addDays(anchorDate, -13);
      return fullWeightSeries.filter(
        (p) => p.logicalDate >= start && p.logicalDate <= anchorDate,
      );
    }
    return fullWeightSeries.filter(
      (p) => p.logicalDate >= periodData.start && p.logicalDate <= periodData.end,
    );
  }, [fullWeightSeries, range, anchorDate, periodData.start, periodData.end]);

  const weightDelta =
    filteredWeightSeries.length >= 2
      ? Math.round(
          (filteredWeightSeries[filteredWeightSeries.length - 1].weight -
            filteredWeightSeries[0].weight) *
            10,
        ) / 10
      : null;

  const avgDailyCalories =
    periodData.loggedDaysCount > 0
      ? Math.round(periodData.totalMacros.calories / periodData.loggedDaysCount)
      : 0;
  const macroPct = macroCaloriePercentages(periodData.totalMacros);

  return (
    <>
      <div className="segmented" role="tablist" aria-label="Trends timeframe">
        {(['day', 'week', 'month', 'year'] as TrendsRange[]).map((r) => (
          <button
            key={r}
            type="button"
            role="tab"
            aria-selected={range === r}
            className={`seg-btn ${range === r ? 'active' : ''}`}
            onClick={() => setRange(r)}
          >
            {r[0].toUpperCase() + r.slice(1)}
          </button>
        ))}
      </div>

      <div className="card" style={{ padding: '10px 12px' }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <button
            type="button"
            className="icon-btn"
            aria-label="Previous period"
            onClick={() => shiftPeriod(-1)}
          >
            <ChevronLeft size={18} />
          </button>
          <div className="row" style={{ gap: 8 }}>
            <strong>{periodData.label}</strong>
            {anchorDate !== todayLogical && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setAnchorDate(todayLogical)}
              >
                Today
              </button>
            )}
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Next period"
            onClick={() => shiftPeriod(1)}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      <div className="grid-4">
        <div className="card">
          <div className="small muted">Avg Daily Intake</div>
          <div className="tabular" style={{ fontSize: '1.2rem', fontWeight: 800 }}>
            {avgDailyCalories} kcal
          </div>
          <div className="small muted tabular">
            {periodData.loggedDaysCount} logged day{periodData.loggedDaysCount === 1 ? '' : 's'}
          </div>
        </div>
        <div className="card">
          <div className="small muted">Latest Weight</div>
          <div className="tabular" style={{ fontSize: '1.2rem', fontWeight: 800 }}>
            {filteredWeightSeries.length > 0
              ? `${filteredWeightSeries[filteredWeightSeries.length - 1].weight} ${settings.weightUnit}`
              : '—'}
          </div>
          <div className="small muted tabular">
            {weightDelta !== null
              ? `${weightDelta > 0 ? `+${weightDelta}` : weightDelta} ${settings.weightUnit} in range`
              : 'Need 2+ weigh-ins'}
          </div>
        </div>
        <div className="card">
          <div className="small muted">Macro Calorie Split</div>
          <div className="tabular" style={{ fontSize: '0.96rem', fontWeight: 700, marginTop: 4 }}>
            P {macroPct.proteinPct}% · C {macroPct.carbsPct}% · F {macroPct.fatPct}%
          </div>
        </div>
        <div className="card">
          <div className="small muted">Total Logged</div>
          <div className="tabular" style={{ fontSize: '1.05rem', fontWeight: 800 }}>
            {Math.round(periodData.totalMacros.calories).toLocaleString()} kcal
          </div>
          <div className="small muted tabular">
            P {Math.round(periodData.totalMacros.proteinG)}g · C{' '}
            {Math.round(periodData.totalMacros.carbsG)}g · F{' '}
            {Math.round(periodData.totalMacros.fatG)}g
          </div>
        </div>
      </div>

      {/* Weight Chart */}
      <div className="card">
        <div className="section-header">
          <h3 className="section-title">
            Weight Trend ({settings.weightUnit})
            {range === 'day' ? ' — Last 14 Days' : ''}
          </h3>
        </div>
        <WeightTrendChart
          points={filteredWeightSeries}
          unit={settings.weightUnit}
          onSelectDate={(d) => setDetailDate(d)}
        />
      </div>

      {/* Calories & Macros Chart or Day Breakdown */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="section-header" style={{ marginBottom: 0 }}>
          <h3 className="section-title">
            {range === 'year'
              ? 'Average Daily Calories & Macros by Month'
              : 'Calories & Macros'}
          </h3>
          {range !== 'day' && (
            <div className="row">
              <button
                type="button"
                className={`chip ${!showMacroSplit ? 'active' : ''}`}
                onClick={() => setShowMacroSplit(false)}
              >
                Total
              </button>
              <button
                type="button"
                className={`chip ${showMacroSplit ? 'active' : ''}`}
                onClick={() => setShowMacroSplit(true)}
              >
                Macro Split
              </button>
            </div>
          )}
        </div>

        {range === 'day' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="row-wrap">
              <span className="macro-badge tabular">
                <span className="dot" style={{ background: 'var(--protein)' }} />
                Protein {periodData.totalMacros.proteinG}g ({macroPct.proteinPct}%)
              </span>
              <span className="macro-badge tabular">
                <span className="dot" style={{ background: 'var(--carbs)' }} />
                Carbs {periodData.totalMacros.carbsG}g ({macroPct.carbsPct}%)
              </span>
              <span className="macro-badge tabular">
                <span className="dot" style={{ background: 'var(--fat)' }} />
                Fat {periodData.totalMacros.fatG}g ({macroPct.fatPct}%)
              </span>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setDetailDate(anchorDate)}
            >
              Inspect Day Details ({periodData.dayFoods.length} items)
            </button>
          </div>
        ) : (
          <>
            <CalorieMacroChart
              bars={periodData.bars}
              dailyLimitCalories={settings.dailyLimits.calories}
              showMacroSplit={showMacroSplit}
              onSelectBar={(bar) => {
                if (range === 'year' && bar.clickableDate) {
                  setAnchorDate(bar.clickableDate);
                  setRange('month');
                } else if (bar.clickableDate) {
                  setDetailDate(bar.clickableDate);
                }
              }}
            />
            {showMacroSplit && (
              <div className="row-wrap small muted" style={{ justifyContent: 'space-between' }}>
                <div className="row-wrap">
                  <span className="row" style={{ gap: 4 }}>
                    <span className="dot" style={{ background: 'var(--protein)' }} />
                    Protein
                  </span>
                  <span className="row" style={{ gap: 4 }}>
                    <span className="dot" style={{ background: 'var(--carbs)' }} />
                    Carbs
                  </span>
                  <span className="row" style={{ gap: 4 }}>
                    <span className="dot" style={{ background: 'var(--fat)' }} />
                    Fat
                  </span>
                </div>
                <span>
                  {range === 'year'
                    ? 'Tap any month to drill into daily bars'
                    : 'Tap any bar to view macro & food breakdown'}
                </span>
              </div>
            )}
          </>
        )}
      </div>

      <DayDetailDrawer
        logicalDate={detailDate}
        onClose={() => setDetailDate(null)}
      />
    </>
  );
};
