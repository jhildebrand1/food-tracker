import React from 'react';
import { Calendar, ChevronLeft, ChevronRight, AlertTriangle } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { addDays, formatDisplayDate } from '../utils/dates';

export const DateNavigator: React.FC = () => {
  const { selectedDate, setSelectedDate, todayLogical } = useAppState();
  const isToday = selectedDate === todayLogical;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div className="card" style={{ padding: '10px 12px' }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <button
            type="button"
            className="icon-btn"
            aria-label="Previous day"
            onClick={() => setSelectedDate(addDays(selectedDate, -1))}
          >
            <ChevronLeft size={18} />
          </button>

          <div className="row" style={{ gap: 8 }}>
            <Calendar size={16} color="var(--accent-text)" />
            <strong style={{ fontSize: '0.96rem' }}>
              {formatDisplayDate(selectedDate, todayLogical)}
            </strong>
            <input
              type="date"
              aria-label="Choose date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) setSelectedDate(e.target.value);
              }}
              className="input"
              style={{
                width: 'auto',
                minHeight: 32,
                padding: '3px 8px',
                fontSize: '0.82rem',
              }}
            />
          </div>

          <button
            type="button"
            className="icon-btn"
            aria-label="Next day"
            onClick={() => setSelectedDate(addDays(selectedDate, 1))}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      {!isToday && (
        <div className="banner banner-warn">
          <span className="row" style={{ gap: 6 }}>
            <AlertTriangle size={16} />
            <span>
              Viewing {formatDisplayDate(selectedDate, todayLogical)} (not Today)
            </span>
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setSelectedDate(todayLogical)}
          >
            Jump to Today
          </button>
        </div>
      )}
    </div>
  );
};
