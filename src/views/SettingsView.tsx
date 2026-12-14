import React, { useRef, useState } from 'react';
import { Cloud, Download, Loader2, LogIn, RefreshCw, RotateCcw, Trash2, Upload } from 'lucide-react';
import type { AIProviderType, AppState, Language, ThemeMode } from '../types/os';
import {
  getStorageBackendStatus,
  loadPreSyncLocalBackup,
  type SyncLifecycleState,
} from '../services/storage';
import { validateImportState } from '../utils/analytics';
import { t } from '../i18n/translations';
import {
  Button,
  ConfirmDialog,
  FieldLabel,
  SectionHeader,
  Surface,
  inputClassName,
} from '../components/ui/Primitives';

interface SettingsViewProps {
  state: AppState;
  onUpdate: (updater: (prev: AppState) => AppState) => void;
  onResetSeed: () => void;
  onWipeAll: () => void;
  onImportState: (next: AppState) => void;
  authEmail?: string | null;
  syncStatus: SyncLifecycleState;
  syncError: string | null;
  lastSyncedAt: string | null;
  onOpenAuth: () => void;
  onManualSync: () => Promise<void>;
  onRestorePreSyncBackup: () => boolean;
}

export function SettingsView({
  state,
  onUpdate,
  onResetSeed,
  onWipeAll,
  onImportState,
  authEmail,
  syncStatus,
  syncError,
  lastSyncedAt,
  onOpenAuth,
  onManualSync,
  onRestorePreSyncBackup,
}: SettingsViewProps) {
  const lang = state.settings.language;
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'reset' | 'wipe' | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const backendStatus = getStorageBackendStatus(authEmail);
  const preSyncBackup = loadPreSyncLocalBackup();

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `idris-os-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = validateImportState(parsed);
      if (!res.ok) {
        setImportStatus(res.error);
      } else {
        onImportState(res.data);
        setImportStatus(t(lang, 'import_success'));
      }
    } catch {
      setImportStatus(t(lang, 'import_parse_error'));
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <SectionHeader
        title={t(lang, 'settings_title')}
        subtitle={t(lang, 'settings_subtitle')}
      />

      {/* Profile Settings */}
      <Surface className="p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
          {t(lang, 'owner_profile')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel htmlFor="prof-name">{t(lang, 'display_name')}</FieldLabel>
            <input
              id="prof-name"
              type="text"
              value={state.profile.name}
              onChange={(e) =>
                onUpdate((prev) => ({
                  ...prev,
                  profile: { ...prev.profile, name: e.target.value },
                }))
              }
              className={inputClassName}
            />
          </div>
          <div>
            <FieldLabel htmlFor="prof-tag">{t(lang, 'tagline_label')}</FieldLabel>
            <input
              id="prof-tag"
              type="text"
              value={state.profile.tagline}
              onChange={(e) =>
                onUpdate((prev) => ({
                  ...prev,
                  profile: { ...prev.profile, tagline: e.target.value },
                }))
              }
              className={inputClassName}
            />
          </div>
        </div>
        <div>
          <FieldLabel htmlFor="prof-acad">{t(lang, 'acad_bg')}</FieldLabel>
          <textarea
            id="prof-acad"
            rows={2}
            value={state.profile.academicBackground}
            onChange={(e) =>
              onUpdate((prev) => ({
                ...prev,
                profile: { ...prev.profile, academicBackground: e.target.value },
              }))
            }
            className={inputClassName}
          />
        </div>
        <div>
          <FieldLabel htmlFor="prof-crea">{t(lang, 'creative_bg')}</FieldLabel>
          <textarea
            id="prof-crea"
            rows={2}
            value={state.profile.creativeBackground}
            onChange={(e) =>
              onUpdate((prev) => ({
                ...prev,
                profile: { ...prev.profile, creativeBackground: e.target.value },
              }))
            }
            className={inputClassName}
          />
        </div>
      </Surface>

      {/* Appearance & Language */}
      <Surface className="p-6 space-y-4">
        <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
          {t(lang, 'interface_defaults')}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <FieldLabel htmlFor="set-theme">{t(lang, 'theme_label')}</FieldLabel>
            <select
              id="set-theme"
              value={state.settings.theme}
              onChange={(e) =>
                onUpdate((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, theme: e.target.value as ThemeMode },
                }))
              }
              className={inputClassName}
            >
              <option value="dark">{t(lang, 'theme_dark_opt')}</option>
              <option value="light">{t(lang, 'theme_light_opt')}</option>
            </select>
          </div>
          <div>
            <FieldLabel htmlFor="set-lang">{t(lang, 'language_label')}</FieldLabel>
            <select
              id="set-lang"
              value={state.settings.language}
              onChange={(e) =>
                onUpdate((prev) => ({
                  ...prev,
                  settings: { ...prev.settings, language: e.target.value as Language },
                }))
              }
              className={inputClassName}
            >
              <option value="en">English (LTR)</option>
              <option value="ar">العربية (RTL)</option>
            </select>
          </div>
          <div>
            <FieldLabel htmlFor="set-focus">{t(lang, 'default_focus_min')}</FieldLabel>
            <input
              id="set-focus"
              type="number"
              min={5}
              max={120}
              value={state.settings.focusDefaultMinutes}
              onChange={(e) =>
                onUpdate((prev) => ({
                  ...prev,
                  settings: {
                    ...prev.settings,
                    focusDefaultMinutes: Math.max(5, Number(e.target.value)),
                  },
                }))
              }
              className={inputClassName}
            />
          </div>
        </div>
      </Surface>

      {/* AI Service Configuration (No browser API key inputs) */}
      <Surface className="p-6 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
            {t(lang, 'ai_provider_arch')}
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
            {t(lang, 'ai_provider_desc')}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel htmlFor="ai-provider">{t(lang, 'provider_label')}</FieldLabel>
            <select
              id="ai-provider"
              value={state.settings.aiSettings.provider}
              onChange={(e) => {
                const nextProv = e.target.value as AIProviderType;
                onUpdate((prev) => ({
                  ...prev,
                  settings: {
                    ...prev.settings,
                    aiSettings: {
                      ...prev.settings.aiSettings,
                      provider: nextProv,
                      model:
                        nextProv === 'gemini'
                          ? 'gemini-4-hydrogen'
                          : prev.settings.aiSettings.model,
                    },
                  },
                }));
              }}
              className={inputClassName}
            >
              <option value="gemini">{t(lang, 'provider_gemini_opt')}</option>
              <option value="openai_compatible">{t(lang, 'provider_custom_opt')}</option>
            </select>
          </div>

          <div>
            <FieldLabel htmlFor="ai-model">{t(lang, 'model_id_label')}</FieldLabel>
            {state.settings.aiSettings.provider === 'gemini' ? (
              <select
                id="ai-model"
                value={state.settings.aiSettings.model}
                onChange={(e) =>
                  onUpdate((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      aiSettings: { ...prev.settings.aiSettings, model: e.target.value },
                    },
                  }))
                }
                className={inputClassName}
              >
                <option value="gemini-4-hydrogen">{t(lang, 'model_hydrogen')}</option>
                <option value="gemini-4-neon">{t(lang, 'model_neon')}</option>
                <option value="gemini-3.1-flash-lite">{t(lang, 'model_flash_lite')}</option>
              </select>
            ) : (
              <input
                id="ai-model"
                type="text"
                value={state.settings.aiSettings.model}
                onChange={(e) =>
                  onUpdate((prev) => ({
                    ...prev,
                    settings: {
                      ...prev.settings,
                      aiSettings: { ...prev.settings.aiSettings, model: e.target.value },
                    },
                  }))
                }
                placeholder="e.g., gpt-4o-mini or llama-3.3-70b"
                className={inputClassName}
              />
            )}
          </div>
        </div>

        {state.settings.aiSettings.provider === 'openai_compatible' && (
          <div>
            <FieldLabel htmlFor="ai-endpoint">{t(lang, 'custom_endpoint_label')}</FieldLabel>
            <input
              id="ai-endpoint"
              type="url"
              value={state.settings.aiSettings.customEndpoint}
              onChange={(e) =>
                onUpdate((prev) => ({
                  ...prev,
                  settings: {
                    ...prev.settings,
                    aiSettings: { ...prev.settings.aiSettings, customEndpoint: e.target.value },
                  },
                }))
              }
              placeholder="https://api.example.com/v1"
              className={inputClassName}
            />
          </div>
        )}
      </Surface>

      {/* Data Persistence, Cloud Sync & Portability */}
      <Surface className="p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              {t(lang, 'data_sync_title')}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
              {backendStatus.description}
            </p>
            {lastSyncedAt && authEmail && (
              <p className="text-[11px] font-mono text-[var(--text-muted)] mt-1">
                {syncStatus} · {new Date(lastSyncedAt).toLocaleString()}
              </p>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="primary" size="sm" onClick={onOpenAuth}>
              {authEmail ? <Cloud className="w-3.5 h-3.5" /> : <LogIn className="w-3.5 h-3.5" />}
              <span>{authEmail ? t(lang, 'cloud_account') : t(lang, 'cloud_signin_setup')}</span>
            </Button>
            {authEmail && (
              <Button
                variant="secondary"
                size="sm"
                disabled={syncStatus === 'syncing' || syncStatus === 'loading'}
                onClick={() => void onManualSync()}
              >
                {syncStatus === 'syncing' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>{t(lang, 'sync_now')}</span>
              </Button>
            )}
          </div>
        </div>

        {syncError && (
          <div className="p-3 rounded-lg border border-[var(--semantic-danger)]/30 bg-[var(--semantic-danger-soft)] text-xs text-[var(--semantic-danger)]">
            {syncError}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" size="sm" onClick={handleExportJson}>
            <Download className="w-3.5 h-3.5" />
            <span>{t(lang, 'export_json')}</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{t(lang, 'import_json')}</span>
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          {preSyncBackup && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                const ok = onRestorePreSyncBackup();
                setImportStatus(
                  ok
                    ? `${t(lang, 'restore_pre_sync')} (${new Date(preSyncBackup.savedAt).toLocaleString()})`
                    : t(lang, 'import_parse_error')
                );
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t(lang, 'restore_pre_sync')}</span>
            </Button>
          )}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setConfirmAction('reset')}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t(lang, 'reset_seed')}</span>
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={() => setConfirmAction('wipe')}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t(lang, 'delete_all_data')}</span>
          </Button>
        </div>

        {importStatus && (
          <p className="text-xs font-medium text-[var(--accent-primary)]">
            {importStatus}
          </p>
        )}
      </Surface>

      <ConfirmDialog
        open={confirmAction !== null}
        title={confirmAction === 'wipe' ? t(lang, 'confirm_wipe_title') : t(lang, 'confirm_reset_title')}
        description={
          confirmAction === 'wipe' ? t(lang, 'confirm_wipe_desc') : t(lang, 'confirm_reset_desc')
        }
        confirmLabel={
          confirmAction === 'wipe' ? t(lang, 'confirm_wipe_btn') : t(lang, 'confirm_reset_btn')
        }
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          if (confirmAction === 'wipe') onWipeAll();
          else onResetSeed();
          setConfirmAction(null);
        }}
      />
    </div>
  );
}
