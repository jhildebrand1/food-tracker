import React, { useState } from 'react';
import { LogIn, Sparkles, ShieldCheck, Settings2 } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';

export const WelcomePage: React.FC = () => {
  const {
    signInWithGoogle,
    enterDemoMode,
    googleClientId,
    setGoogleClientId,
    syncError,
  } = useAppState();
  const [showClientIdBox, setShowClientIdBox] = useState(!googleClientId);
  const [clientIdInput, setClientIdInput] = useState(googleClientId);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setLocalError(null);
    if (clientIdInput.trim() !== googleClientId) {
      setGoogleClientId(clientIdInput.trim());
    }
    if (!clientIdInput.trim() && !googleClientId) {
      setLocalError(
        'Paste your Google OAuth Client ID first (see README / docs/GOOGLE_SETUP.md), or start in Local Demo Mode below.',
      );
      setShowClientIdBox(true);
      return;
    }
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="welcome-wrap">
      <div className="card welcome-card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="row" style={{ gap: 10 }}>
          <div className="brand-mark" style={{ width: 38, height: 38, fontSize: '1.05rem' }}>
            M
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '1.25rem' }}>MacroLedger</h1>
            <div className="muted small">
              Simple food, macro & weight tracker on your own Google Sheet
            </div>
          </div>
        </div>

        <div className="card-subtle" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="row" style={{ gap: 8, fontSize: '0.86rem' }}>
            <ShieldCheck size={16} color="var(--accent-text)" />
            <span>
              Saves strictly inside a dedicated <strong>FoodTracker</strong> Drive
              folder — never touches your other Sheets.
            </span>
          </div>
          <div className="row" style={{ gap: 8, fontSize: '0.86rem' }}>
            <Sparkles size={16} color="var(--accent-text)" />
            <span>
              Log via barcode scan, search, quick add, or <strong>Ask Gemini</strong>{' '}
              (photo + text).
            </span>
          </div>
        </div>

        {(localError || syncError) && (
          <div className="banner banner-danger">{localError || syncError}</div>
        )}

        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={() => void handleGoogleLogin()}
        >
          <LogIn size={17} />
          {busy ? 'Connecting to Google...' : 'Sign in with Google'}
        </button>

        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => void enterDemoMode()}
        >
          Try Local Demo Mode (no Google login needed)
        </button>

        <div>
          <button
            type="button"
            className="btn btn-sm"
            style={{ width: '100%' }}
            onClick={() => setShowClientIdBox((v) => !v)}
          >
            <Settings2 size={14} />
            {showClientIdBox ? 'Hide Google Client ID Setup' : 'Configure Google OAuth Client ID'}
          </button>

          {showClientIdBox && (
            <div className="field" style={{ marginTop: 10 }}>
              <label htmlFor="oauth-client-id">
                Google OAuth Web Client ID (from Google Cloud Console)
              </label>
              <input
                id="oauth-client-id"
                type="text"
                className="input"
                placeholder="123456789-xxxx.apps.googleusercontent.com"
                value={clientIdInput}
                onChange={(e) => setClientIdInput(e.target.value)}
              />
              <span className="small muted">
                See <code>README.md</code> or <code>docs/GOOGLE_SETUP.md</code> for
                the 5-minute free setup.
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
