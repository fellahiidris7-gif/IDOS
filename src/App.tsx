import { useEffect, useState } from 'react';
import { useAppState } from './hooks/useAppState';
import type { NavSection } from './types/os';
import { getTodayDateStr } from './utils/analytics';
import { WorkspaceShell } from './components/WorkspaceShell';
import { AuthModal, MigrationDialog } from './components/AuthSyncModal';
import {
  GlobalSearchModal,
  NotificationsModal,
  QuickCaptureModal,
} from './components/GlobalOverlays';
import { DashboardView } from './views/DashboardView';
import { LifeSystemView } from './views/LifeSystemView';
import { LearningLabView } from './views/LearningLabView';
import { ProjectStudioView } from './views/ProjectStudioView';
import { SecondBrainView } from './views/SecondBrainView';
import { AnalyticsView } from './views/AnalyticsView';
import { AICoachView } from './views/AICoachView';
import { SettingsView } from './views/SettingsView';

export default function App() {
  const { state, saveError, auth, updateState, resetToSeed, wipeAll, replaceState, timer } =
    useAppState();
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [searchOpen, setSearchOpen] = useState(false);
  const [quickCaptureOpen, setQuickCaptureOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  // Global keyboard shortcuts: Cmd/Ctrl+K (Command Palette), Cmd/Ctrl+N (New Item)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const key = e.key.toLowerCase();
      if (key === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }
      if (key === 'n') {
        const target = e.target as HTMLElement | null;
        const isTyping =
          target?.tagName === 'INPUT' ||
          target?.tagName === 'TEXTAREA' ||
          target?.tagName === 'SELECT' ||
          target?.isContentEditable;
        if (!isTyping) {
          e.preventDefault();
          setQuickCaptureOpen((prev) => !prev);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const today = getTodayDateStr();
  const overdueCount = state.tasks.filter(
    (item) => item.status !== 'completed' && item.dueDate && item.dueDate < today
  ).length;

  const toggleTheme = () => {
    updateState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        theme: prev.settings.theme === 'dark' ? 'light' : 'dark',
      },
    }));
  };

  const toggleLanguage = () => {
    updateState((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        language: prev.settings.language === 'en' ? 'ar' : 'en',
      },
    }));
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `idris-os-pre-sync-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <WorkspaceShell
        activeSection={activeSection}
        onNavigate={setActiveSection}
        language={state.settings.language}
        theme={state.settings.theme}
        onToggleTheme={toggleTheme}
        onToggleLanguage={toggleLanguage}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenQuickCapture={() => setQuickCaptureOpen(true)}
        onOpenNotifications={() => setNotificationsOpen(true)}
        onOpenAuth={() => setAuthOpen(true)}
        authEmail={auth.user?.email ?? null}
        syncStatus={auth.syncStatus}
        supabaseConfigured={auth.supabaseConfigured}
        overdueCount={overdueCount}
        timerSecondsLeft={timer.secondsLeft}
        timerRunning={timer.running}
      >
        {saveError && (
          <div className="mb-5 p-3.5 rounded-xl border border-[var(--semantic-danger)]/30 bg-[var(--semantic-danger-soft)] text-xs text-[var(--semantic-danger)]">
            Persistence warning: {saveError}
          </div>
        )}

        {auth.user && auth.syncStatus === 'error' && auth.syncError && (
          <div className="mb-5 p-3.5 rounded-xl border border-[var(--semantic-danger)]/30 bg-[var(--semantic-danger-soft)] text-xs text-[var(--semantic-danger)] flex items-center justify-between gap-3">
            <span>Cloud sync error: {auth.syncError} (changes are safely cached locally)</span>
            <button
              type="button"
              onClick={() => void auth.manualSyncNow()}
              className="underline font-medium shrink-0 cursor-pointer"
            >
              Retry Sync
            </button>
          </div>
        )}

        {auth.user && auth.syncStatus === 'offline' && (
          <div className="mb-5 p-3.5 rounded-xl border border-[var(--semantic-warning)]/30 bg-[var(--semantic-warning-soft)] text-xs text-[var(--semantic-warning)]">
            Offline mode active: your edits are saved in local cache and will sync automatically when you reconnect.
          </div>
        )}

        {activeSection === 'dashboard' && (
          <DashboardView
            state={state}
            onUpdate={updateState}
            onNavigate={setActiveSection}
            onOpenQuickCapture={() => setQuickCaptureOpen(true)}
            timer={timer}
          />
        )}
        {activeSection === 'life' && (
          <LifeSystemView state={state} onUpdate={updateState} timer={timer} />
        )}
        {activeSection === 'learning' && (
          <LearningLabView state={state} onUpdate={updateState} />
        )}
        {activeSection === 'projects' && (
          <ProjectStudioView state={state} onUpdate={updateState} />
        )}
        {activeSection === 'knowledge' && (
          <SecondBrainView state={state} onUpdate={updateState} />
        )}
        {activeSection === 'analytics' && (
          <AnalyticsView state={state} onUpdate={updateState} />
        )}
        {activeSection === 'ai_coach' && (
          <AICoachView
            state={state}
            onUpdate={updateState}
            accessToken={auth.accessToken}
          />
        )}
        {activeSection === 'settings' && (
          <SettingsView
            state={state}
            onUpdate={updateState}
            onResetSeed={resetToSeed}
            onWipeAll={wipeAll}
            onImportState={replaceState}
            authEmail={auth.user?.email ?? null}
            syncStatus={auth.syncStatus}
            syncError={auth.syncError}
            lastSyncedAt={auth.lastSyncedAt}
            onOpenAuth={() => setAuthOpen(true)}
            onManualSync={auth.manualSyncNow}
            onRestorePreSyncBackup={auth.restorePreSyncBackup}
          />
        )}
      </WorkspaceShell>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        supabaseConfigured={auth.supabaseConfigured}
        misconfiguredReason={auth.misconfiguredReason}
        authUser={auth.user}
        syncStatus={auth.syncStatus}
        syncError={auth.syncError}
        lastSyncedAt={auth.lastSyncedAt}
        onManualSync={auth.manualSyncNow}
      />

      <MigrationDialog
        open={Boolean(auth.pendingMigration)}
        localState={state}
        remoteState={auth.pendingMigration?.remoteState ?? null}
        hasExistingCloudData={Boolean(auth.pendingMigration?.hasExistingCloudData)}
        migrating={auth.migrating}
        error={auth.syncError}
        onResolve={auth.resolveMigration}
        onExportLocalBackup={handleExportBackup}
      />

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        state={state}
        onNavigate={setActiveSection}
        onOpenQuickCapture={() => setQuickCaptureOpen(true)}
        onToggleTheme={toggleTheme}
        onToggleLanguage={toggleLanguage}
        theme={state.settings.theme}
      />

      <QuickCaptureModal
        open={quickCaptureOpen}
        onClose={() => setQuickCaptureOpen(false)}
        state={state}
        onUpdate={updateState}
      />

      <NotificationsModal
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        state={state}
        onNavigate={setActiveSection}
      />
    </>
  );
}
