import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  Plus,
  Bell,
  Menu,
  X,
  Sun,
  Moon,
  Languages,
  Cloud,
  CloudOff,
  Loader2,
  AlertTriangle,
  Sparkles,
  Settings,
  User,
  LayoutDashboard,
  HeartPulse,
  GraduationCap,
  FolderKanban,
  Brain,
  BarChart3,
} from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';
import type { Language, NavSection, ThemeMode } from '../types/os';
import type { SyncLifecycleState } from '../services/storage';
import { t } from '../i18n/translations';

interface WorkspaceShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  language: Language;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onToggleLanguage: () => void;
  onOpenSearch: () => void;
  onOpenQuickCapture: () => void;
  onOpenNotifications: () => void;
  onOpenAuth: () => void;
  authEmail?: string | null;
  syncStatus: SyncLifecycleState;
  supabaseConfigured: boolean;
  overdueCount: number;
  timerSecondsLeft: number;
  timerRunning: boolean;
  children: React.ReactNode;
}

const PRIMARY_NAV: Array<{ id: NavSection; key: string }> = [
  { id: 'dashboard', key: 'nav_dashboard' },
  { id: 'life', key: 'nav_life' },
  { id: 'learning', key: 'nav_learning' },
  { id: 'projects', key: 'nav_projects' },
  { id: 'knowledge', key: 'nav_knowledge' },
  { id: 'analytics', key: 'nav_analytics' },
];

const NAV_ICONS = {
  dashboard: LayoutDashboard,
  life: HeartPulse,
  learning: GraduationCap,
  projects: FolderKanban,
  knowledge: Brain,
  analytics: BarChart3,
  ai_coach: Sparkles,
  settings: Settings,
};

export function WorkspaceShell({
  activeSection,
  onNavigate,
  language,
  theme,
  onToggleTheme,
  onToggleLanguage,
  onOpenSearch,
  onOpenQuickCapture,
  onOpenNotifications,
  onOpenAuth,
  authEmail,
  syncStatus,
  supabaseConfigured,
  overdueCount,
  timerSecondsLeft,
  timerRunning,
  children,
}: WorkspaceShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [accountMenuOpen]);

  const mins = String(Math.floor(timerSecondsLeft / 60)).padStart(2, '0');
  const secs = String(timerSecondsLeft % 60).padStart(2, '0');

  const syncLabel =
    syncStatus === 'synced'
      ? t(language, 'sync_synced')
      : syncStatus === 'syncing'
      ? t(language, 'sync_syncing')
      : syncStatus === 'loading'
      ? t(language, 'sync_loading')
      : syncStatus === 'offline'
      ? t(language, 'sync_offline')
      : syncStatus === 'error'
      ? t(language, 'sync_error')
      : syncStatus === 'needs_migration'
      ? t(language, 'sync_migrate')
      : t(language, 'sync_local');

  const renderSyncIcon = () => {
    if (syncStatus === 'syncing' || syncStatus === 'loading') {
      return <Loader2 className="w-3.5 h-3.5 text-[var(--accent-primary)] animate-spin shrink-0" />;
    }
    if (syncStatus === 'error') {
      return <AlertTriangle className="w-3.5 h-3.5 text-[var(--semantic-danger)] shrink-0" />;
    }
    if (syncStatus === 'offline') {
      return <CloudOff className="w-3.5 h-3.5 text-[var(--semantic-warning)] shrink-0" />;
    }
    if (authEmail) {
      return <Cloud className="w-3.5 h-3.5 text-[var(--semantic-success)] shrink-0" />;
    }
    return <CloudOff className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />;
  };

  return (
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen flex flex-col text-[var(--text-primary)]">
      {/* Persistent Top Navigation */}
      <header className="sticky top-0 z-30 h-14 border-b glass">
        <div className="max-w-[1280px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sm:gap-8">
          {/* Zone 1: Brand */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={t(language, 'open_menu')}
              className="lg:hidden p-2 -ms-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('dashboard')}
              className="font-display text-base font-bold tracking-tight text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-md px-1"
            >
              {t(language, 'brand')}
            </button>
          </div>

          {/* Zone 2: Primary Systems Navigation */}
          <nav
            aria-label="Primary Navigation"
            className="hidden lg:flex items-center gap-1 overflow-x-auto"
          >
            {PRIMARY_NAV.map((item) => {
              const isActive = activeSection === item.id;
              const Icon = NAV_ICONS[item.id];
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-label={t(language, item.key)}
                  title={t(language, item.key)}
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] rounded-lg ${
                    isActive
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="nav-pill"
                      aria-hidden="true"
                      className="absolute inset-0 rounded-lg bg-[var(--accent-soft)]"
                      transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                    />
                  )}
                  <Icon className="relative w-4 h-4" />
                  <span className={`relative ${isActive ? '' : 'hidden xl:inline'}`}>{t(language, item.key)}</span>
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Utilities & Shortcuts */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {timerRunning && (
              <button
                type="button"
                onClick={() => onNavigate('life')}
                aria-label={t(language, 'focus_active')}
                className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg bg-[var(--semantic-success-soft)] text-[var(--semantic-success)] text-xs font-mono tabular-nums font-medium whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{mins}:{secs}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenSearch}
              aria-label={t(language, 'command_palette')}
              className="h-8 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-primary)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{t(language, 'search_btn')}</span>
              <kbd
                dir="ltr"
                className="hidden xl:inline-block font-sans text-[11px] leading-none text-[var(--text-muted)] shrink-0"
              >
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={onOpenQuickCapture}
              aria-label={t(language, 'quick_capture')}
              title={`${t(language, 'quick_capture')} (⌘N)`}
              className="h-8 w-8 rounded-lg bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] hover:bg-[var(--btn-primary-hover)] transition-colors flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
            >
              <Plus className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onOpenNotifications}
              aria-label={t(language, 'notifications')}
              title={t(language, 'notifications')}
              className="hidden sm:inline-flex h-8 px-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors items-center gap-1 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
            >
              <Bell className="w-4 h-4" />
              {overdueCount > 0 && (
                <span className="text-[11px] font-mono tabular-nums font-semibold text-[var(--semantic-danger)]">
                  {overdueCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('ai_coach')}
              aria-label={t(language, 'nav_ai_coach')}
              title={t(language, 'nav_ai_coach')}
              className={`hidden sm:inline-flex h-8 px-2.5 rounded-lg text-xs font-medium transition-colors items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] ${
                activeSection === 'ai_coach'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">{t(language, 'nav_ai_coach')}</span>
            </button>

            {/* Profile / Appearance / Settings Menu */}
            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                aria-label={t(language, 'account_menu')}
                aria-expanded={accountMenuOpen}
                className={`h-8 w-8 rounded-lg border transition-colors flex items-center justify-center shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] ${
                  activeSection === 'settings' || accountMenuOpen
                    ? 'border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-primary)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <User className="w-4 h-4" />
              </button>

              {accountMenuOpen && (
                <div className="absolute end-0 mt-2 w-64 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] shadow-2xl p-2 z-50 space-y-1">
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('settings');
                      setAccountMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Settings className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                      <span>{t(language, 'nav_settings')}</span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onToggleTheme();
                      setAccountMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      {theme === 'dark' ? (
                        <Sun className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                      ) : (
                        <Moon className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                      )}
                      <span>
                        {theme === 'dark' ? t(language, 'switch_to_light') : t(language, 'switch_to_dark')}
                      </span>
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onToggleLanguage();
                      setAccountMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <Languages className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                      <span>
                        {language === 'en' ? t(language, 'switch_to_ar') : t(language, 'switch_to_en')}
                      </span>
                    </span>
                  </button>

                  <div className="my-1 border-t border-[var(--border-subtle)]" />

                  <button
                    type="button"
                    onClick={() => {
                      onOpenAuth();
                      setAccountMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {renderSyncIcon()}
                      <span className="truncate">
                        {authEmail
                          ? authEmail
                          : supabaseConfigured
                          ? t(language, 'cloud_sync')
                          : t(language, 'local_mode_label')}
                      </span>
                    </span>
                    <span className="text-[11px] font-mono shrink-0">{syncLabel}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Navigation Sheet */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-72 max-w-[82vw] h-full bg-[var(--surface-primary)] border-e border-[var(--border-subtle)] z-50 flex flex-col">
            <div className="px-5 h-14 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <span className="font-display text-base font-bold tracking-tight text-[var(--text-primary)]">
                {t(language, 'brand')}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label={t(language, 'close_menu')}
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Mobile Navigation">
              {[
                ...PRIMARY_NAV,
                { id: 'ai_coach' as NavSection, key: 'nav_ai_coach' },
                { id: 'settings' as NavSection, key: 'nav_settings' },
              ].map((item) => {
                const isActive = activeSection === item.id;
                const Icon = NAV_ICONS[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      {t(language, item.key)}
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  onOpenNotifications();
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
              >
                <span>{t(language, 'notifications')}</span>
                {overdueCount > 0 && (
                  <span className="text-xs font-mono tabular-nums text-[var(--semantic-danger)]">
                    {overdueCount}
                  </span>
                )}
              </button>
            </nav>

            <div className="p-4 border-t border-[var(--border-subtle)] space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onToggleTheme}
                  className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-medium border border-[var(--border-subtle)] bg-[var(--surface-secondary)] text-[var(--text-primary)]"
                >
                  {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  <span>{theme === 'dark' ? t(language, 'theme_light') : t(language, 'theme_dark')}</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleLanguage}
                  className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg text-xs font-medium border border-[var(--border-subtle)] bg-[var(--surface-secondary)] text-[var(--text-primary)]"
                >
                  <Languages className="w-3.5 h-3.5" />
                  <span>{language === 'en' ? 'العربية' : 'English'}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  onOpenAuth();
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs border border-[var(--border-subtle)] bg-[var(--surface-secondary)] text-[var(--text-secondary)]"
              >
                <span className="flex items-center gap-2 min-w-0">
                  {renderSyncIcon()}
                  <span className="truncate">
                    {authEmail || (supabaseConfigured ? t(language, 'cloud_sync') : t(language, 'local_mode_label'))}
                  </span>
                </span>
                <span className="font-mono text-[11px] shrink-0">{syncLabel}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Canvas */}
      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 max-lg:pb-24">
        <motion.div
          key={activeSection}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
        >
          {children}
        </motion.div>
      </main>

      {/* Mobile Bottom Bar */}
      <nav
        aria-label="Bottom Navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 glass border-t flex pb-[env(safe-area-inset-bottom)]"
      >
        {PRIMARY_NAV.slice(0, 5).map((item) => {
          const isActive = activeSection === item.id;
          const Icon = NAV_ICONS[item.id];
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex-1 min-w-0 flex flex-col items-center gap-1 py-2 text-[11px] cursor-pointer ${
                isActive ? 'text-[var(--accent-primary)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="tab-pill"
                  className="absolute inset-x-2 inset-y-1 rounded-xl bg-[var(--accent-soft)]"
                />
              )}
              <Icon className="relative w-5 h-5" />
              <span className="relative truncate max-w-full px-1">{t(language, item.key)}</span>
            </button>
          );
        })}
      </nav>
    </div>
    </MotionConfig>
  );
}
