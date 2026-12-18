import React from 'react';
import {
  LayoutDashboard,
  PlusCircle,
  TrendingUp,
  Settings,
  Cloud,
  CloudOff,
  RefreshCw,
  Sun,
  Moon,
} from 'lucide-react';
import { AppStateProvider, useAppState } from './context/AppStateContext';
import { WelcomePage } from './pages/WelcomePage';
import { TodayPage } from './pages/TodayPage';
import { AddDataPage } from './pages/AddDataPage';
import { TrendsPage } from './pages/TrendsPage';
import { SettingsPage } from './pages/SettingsPage';
import { ConfirmDateModal } from './components/ConfirmDateModal';

const AppShell: React.FC = () => {
  const {
    isBooting,
    identity,
    activeTab,
    setActiveTab,
    syncStatus,
    pendingSyncCount,
    syncError,
    reconnectGoogle,
    syncNow,
    settings,
    updateSettings,
  } = useAppState();

  if (isBooting) {
    return (
      <div className="welcome-wrap">
        <div className="muted">Loading MacroLedger...</div>
      </div>
    );
  }

  if (!identity) {
    return <WelcomePage />;
  }

  const toggleTheme = () => {
    const isDark = document.documentElement.dataset.theme === 'dark';
    void updateSettings({ theme: isDark ? 'light' : 'dark' });
  };

  const renderSyncPill = () => {
    if (identity.isDemo) {
      return (
        <button
          type="button"
          className="sync-pill"
          onClick={() => setActiveTab('settings')}
        >
          Demo Mode
        </button>
      );
    }
    if (syncStatus === 'auth_required') {
      return (
        <button
          type="button"
          className="sync-pill is-warn"
          onClick={() => void reconnectGoogle()}
        >
          <RefreshCw size={13} /> Reconnect
        </button>
      );
    }
    if (syncStatus === 'offline') {
      return (
        <button
          type="button"
          className="sync-pill is-warn"
          onClick={() => void syncNow()}
        >
          <CloudOff size={13} /> Offline ({pendingSyncCount})
        </button>
      );
    }
    if (syncStatus === 'error') {
      return (
        <button
          type="button"
          className="sync-pill is-error"
          onClick={() => void syncNow()}
        >
          <RefreshCw size={13} /> Sync Error
        </button>
      );
    }
    if (syncStatus === 'syncing') {
      return (
        <span className="sync-pill">
          <RefreshCw size={13} /> Syncing...
        </span>
      );
    }
    return (
      <button
        type="button"
        className="sync-pill is-ok"
        onClick={() => void syncNow()}
      >
        <Cloud size={13} /> Synced
      </button>
    );
  };

  const navItems = [
    { id: 'today' as const, label: 'Today', icon: LayoutDashboard },
    { id: 'add' as const, label: 'Add Data', icon: PlusCircle },
    { id: 'trends' as const, label: 'Trends', icon: TrendingUp },
    { id: 'settings' as const, label: 'Settings', icon: Settings },
  ];

  const isDark =
    settings.theme === 'dark' ||
    (settings.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-header-inner">
          <div className="brand">
            <div className="brand-mark">M</div>
            <span>MacroLedger</span>
          </div>

          <nav className="desktop-nav" aria-label="Primary navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`nav-btn ${activeTab === item.id ? 'active' : ''}`}
                  onClick={() => setActiveTab(item.id)}
                >
                  <Icon size={16} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="header-meta">
            {renderSyncPill()}
            <button
              type="button"
              className="icon-btn"
              aria-label="Toggle Light/Dark theme"
              onClick={toggleTheme}
            >
              {isDark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </div>
      </header>

      <main className="app-main">
        {syncError && syncStatus === 'error' && (
          <div className="banner banner-danger">
            <span>{syncError}</span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void syncNow()}
            >
              Retry
            </button>
          </div>
        )}

        {activeTab === 'today' && <TodayPage />}
        {activeTab === 'add' && <AddDataPage />}
        {activeTab === 'trends' && <TrendsPage />}
        {activeTab === 'settings' && <SettingsPage />}
      </main>

      <nav className="mobile-nav" aria-label="Mobile navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={`nav-btn ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              <Icon size={18} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <ConfirmDateModal />
    </div>
  );
};

export const App: React.FC = () => (
  <AppStateProvider>
    <AppShell />
  </AppStateProvider>
);

export default App;
