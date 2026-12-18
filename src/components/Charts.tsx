import React from 'react';
import type { MacroTotals, WeightUnit } from '../types/models';
import type { WeightPointWithTrend } from '../utils/nutrition';
import { formatMonthDay } from '../utils/dates';

export const WeightTrendChart: React.FC<{
  points: WeightPointWithTrend[];
  unit: WeightUnit;
  onSelectDate?: (logicalDate: string) => void;
}> = ({ points, unit, onSelectDate }) => {
  if (points.length === 0) {
    return (
      <div className="card-subtle muted" style={{ textAlign: 'center', padding: 24 }}>
        No weight entries in this period yet.
      </div>
    );
  }

  const width = 640;
  const height = 220;
  const pad = { top: 18, right: 20, bottom: 32, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allVals = points.flatMap((p) => [p.weight, p.trend7d]);
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const spread = Math.max(2, rawMax - rawMin);
  const yMin = Math.floor((rawMin - spread * 0.15) * 10) / 10;
  const yMax = Math.ceil((rawMax + spread * 0.15) * 10) / 10;

  const xFor = (idx: number): number =>
    points.length === 1
      ? pad.left + plotW / 2
      : pad.left + (idx / (points.length - 1)) * plotW;

  const yFor = (val: number): number =>
    pad.top + ((yMax - val) / Math.max(0.1, yMax - yMin)) * plotH;

  const rawPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(p.weight).toFixed(1)}`)
    .join(' ');
  const trendPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(p.trend7d).toFixed(1)}`)
    .join(' ');

  const yTicks = [yMin, (yMin + yMax) / 2, yMax].map((v) => Math.round(v * 10) / 10);
  const labelIndices =
    points.length <= 7
      ? points.map((_, i) => i)
      : [0, Math.floor((points.length - 1) / 2), points.length - 1];

  return (
    <div className="chart-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="chart-svg"
        role="img"
        aria-label={`Weight chart in ${unit}`}
      >
        {yTicks.map((tick) => {
          const y = yFor(tick);
          return (
            <g key={tick}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="var(--border)"
                strokeDasharray="3 4"
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="11"
                fill="var(--text-muted)"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {points.length > 1 && (
          <>
            <path
              d={rawPath}
              fill="none"
              stroke="var(--border)"
              strokeWidth="1.5"
            />
            <path
              d={trendPath}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </>
        )}

        {points.map((p, i) => (
          <g
            key={p.logicalDate}
            className="chart-bar-hit"
            onClick={() => onSelectDate?.(p.logicalDate)}
          >
            <circle
              cx={xFor(i)}
              cy={yFor(p.weight)}
              r="5"
              fill="var(--surface)"
              stroke="var(--accent)"
              strokeWidth="2.5"
            >
              <title>
                {p.logicalDate}: {p.weight} {unit} (7d avg: {p.trend7d} {unit})
              </title>
            </circle>
          </g>
        ))}

        {labelIndices.map((idx) => (
          <text
            key={points[idx].logicalDate}
            x={xFor(idx)}
            y={height - 8}
            textAnchor="middle"
            fontSize="11"
            fill="var(--text-muted)"
          >
            {formatMonthDay(points[idx].logicalDate)}
          </text>
        ))}
      </svg>

      <div className="row-wrap small muted" style={{ justifyContent: 'flex-end', marginTop: 4 }}>
        <span className="row" style={{ gap: 5 }}>
          <span className="dot" style={{ background: 'var(--accent)' }} />
          7-day trend
        </span>
        <span>·</span>
        <span>Circles = daily weigh-ins ({unit}) · tap point for day details</span>
      </div>
    </div>
  );
};

export interface CalorieBarPoint {
  key: string;
  label: string;
  macros: MacroTotals;
  clickableDate?: string;
}

export const CalorieMacroChart: React.FC<{
  bars: CalorieBarPoint[];
  dailyLimitCalories: number;
  showMacroSplit: boolean;
  onSelectBar?: (point: CalorieBarPoint) => void;
}> = ({ bars, dailyLimitCalories, showMacroSplit, onSelectBar }) => {
  if (bars.length === 0) {
    return (
      <div className="card-subtle muted" style={{ textAlign: 'center', padding: 24 }}>
        No food logged in this period yet.
      </div>
    );
  }

  const width = 640;
  const height = 230;
  const pad = { top: 20, right: 16, bottom: 32, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const maxBar = Math.max(...bars.map((b) => b.macros.calories), dailyLimitCalories, 500);
  const yMax = Math.ceil((maxBar * 1.12) / 100) * 100;
  const yFor = (val: number): number =>
    pad.top + ((yMax - val) / Math.max(1, yMax)) * plotH;

  const slotW = plotW / bars.length;
  const barW = Math.min(34, Math.max(6, slotW * 0.66));
  const limitY = yFor(dailyLimitCalories);

  const labelStep = bars.length > 14 ? Math.ceil(bars.length / 7) : 1;

  return (
    <div className="chart-wrap">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="chart-svg"
        role="img"
        aria-label="Calories and macros chart"
      >
        {[0, Math.round(yMax / 2), yMax].map((tick) => {
          const y = yFor(tick);
          return (
            <g key={tick}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke="var(--border)"
                strokeDasharray="3 4"
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="11"
                fill="var(--text-muted)"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {bars.map((bar, idx) => {
          const x = pad.left + idx * slotW + (slotW - barW) / 2;
          const total = bar.macros.calories;
          const topY = yFor(total);
          const barH = Math.max(0, pad.top + plotH - topY);

          const pCals = bar.macros.proteinG * 4;
          const cCals = bar.macros.carbsG * 4;
          const fCals = bar.macros.fatG * 9;
          const macroCalsSum = pCals + cCals + fCals;

          let segments: Array<{ y: number; h: number; color: string }> = [];
          if (showMacroSplit && macroCalsSum > 0 && barH > 0) {
            const pH = (pCals / macroCalsSum) * barH;
            const cH = (cCals / macroCalsSum) * barH;
            const fH = Math.max(0, barH - pH - cH);
            const base = pad.top + plotH;
            segments = [
              { y: base - pH, h: pH, color: 'var(--protein)' },
              { y: base - pH - cH, h: cH, color: 'var(--carbs)' },
              { y: topY, h: fH, color: 'var(--fat)' },
            ];
          } else {
            segments = [
              {
                y: topY,
                h: barH,
                color: total > dailyLimitCalories ? 'var(--danger)' : 'var(--accent)',
              },
            ];
          }

          return (
            <g
              key={bar.key}
              className="chart-bar-hit"
              onClick={() => onSelectBar?.(bar)}
            >
              <rect
                x={x - 2}
                y={pad.top}
                width={barW + 4}
                height={plotH}
                fill="transparent"
              >
                <title>
                  {bar.label}: {Math.round(total)} kcal (P {bar.macros.proteinG}g · C{' '}
                  {bar.macros.carbsG}g · F {bar.macros.fatG}g)
                </title>
              </rect>
              {segments.map((seg, sIdx) => (
                <rect
                  key={sIdx}
                  x={x}
                  y={seg.y}
                  width={barW}
                  height={Math.max(0, seg.h)}
                  rx={sIdx === segments.length - 1 ? 3 : 0}
                  fill={seg.color}
                />
              ))}
              {idx % labelStep === 0 && (
                <text
                  x={x + barW / 2}
                  y={height - 8}
                  textAnchor="middle"
                  fontSize="11"
                  fill="var(--text-muted)"
                >
                  {bar.label}
                </text>
              )}
            </g>
          );
        })}

        {dailyLimitCalories > 0 && dailyLimitCalories <= yMax && (
          <g>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={limitY}
              y2={limitY}
              stroke="var(--warn)"
              strokeWidth="1.5"
              strokeDasharray="6 4"
            />
            <text
              x={width - pad.right}
              y={limitY - 5}
              textAnchor="end"
              fontSize="10"
              fontWeight="700"
              fill="var(--warn)"
            >
              Limit {dailyLimitCalories}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
};
