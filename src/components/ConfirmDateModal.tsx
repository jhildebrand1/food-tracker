import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { formatDisplayDate } from '../utils/dates';

export const ConfirmDateModal: React.FC = () => {
  const { dateGuardPrompt, dismissDateGuard, todayLogical } = useAppState();
  if (!dateGuardPrompt) return null;

  const targetLabel = formatDisplayDate(
    dateGuardPrompt.targetDate,
    todayLogical,
  );

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="date-guard-title"
    >
      <div className="modal-panel">
        <div className="row" style={{ gap: 8, color: 'var(--warn)' }}>
          <AlertTriangle size={20} />
          <h3 id="date-guard-title" className="section-title">
            Are you sure? Not Today
          </h3>
        </div>

        <p style={{ margin: 0, fontSize: '0.94rem' }}>
          <strong>{dateGuardPrompt.actionLabel}</strong> will be recorded under{' '}
          <strong>
            {targetLabel} ({dateGuardPrompt.targetDate})
          </strong>{' '}
          instead of Today ({todayLogical}).
        </p>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            marginTop: 4,
          }}
        >
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => dateGuardPrompt.onConfirm(dateGuardPrompt.targetDate)}
          >
            Save to {targetLabel}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => dateGuardPrompt.onConfirm(todayLogical)}
          >
            Switch to Today & Save
          </button>
          <button
            type="button"
            className="btn"
            onClick={dismissDateGuard}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};
