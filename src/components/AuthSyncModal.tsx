import React, { useState } from 'react';
import {
  Cloud,
  CloudOff,
  Download,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  RefreshCw,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import type { AppState } from '../types/os';
import type { MigrationStrategy, SyncLifecycleState } from '../services/storage';
import {
  signInWithMagicLink,
  signInWithPassword,
  signOutSupabase,
  signUpWithPassword,
} from '../services/supabaseRepository';
import { countWorkspaceEntities } from '../services/syncMapper';
import { Button, FieldLabel, ModalDialog, SegmentedControl, inputClassName } from './ui/Primitives';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  supabaseConfigured: boolean;
  misconfiguredReason?: string | null;
  authUser: User | null;
  syncStatus: SyncLifecycleState;
  syncError: string | null;
  lastSyncedAt: string | null;
  onManualSync: () => Promise<void>;
}

export function AuthModal({
  open,
  onClose,
  supabaseConfigured,
  misconfiguredReason,
  authUser,
  syncStatus,
  syncError,
  lastSyncedAt,
  onManualSync,
}: AuthModalProps) {
  const [authTab, setAuthTab] = useState<'signin' | 'signup' | 'magic'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('Idris');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setFeedback({ type: 'error', text: 'Please enter your email address.' });
      return;
    }

    setSubmitting(true);
    try {
      if (authTab === 'magic') {
        const { error } = await signInWithMagicLink(trimmedEmail);
        if (error) {
          setFeedback({ type: 'error', text: error.message });
        } else {
          setFeedback({
            type: 'success',
            text: `Magic sign-in link sent to ${trimmedEmail}. Check your inbox and open the link in this browser.`,
          });
        }
        return;
      }

      if (password.length < 6) {
        setFeedback({ type: 'error', text: 'Password must be at least 6 characters.' });
        return;
      }

      if (authTab === 'signin') {
        const { error } = await signInWithPassword(trimmedEmail, password);
        if (error) {
          setFeedback({ type: 'error', text: error.message });
        } else {
          setPassword('');
          onClose();
        }
      } else {
        const { error, confirmationRequired } = await signUpWithPassword(
          trimmedEmail,
          password,
          displayName.trim() || undefined
        );
        if (error) {
          setFeedback({ type: 'error', text: error.message });
        } else if (confirmationRequired) {
          setFeedback({
            type: 'success',
            text: `Account created. Confirm your email (${trimmedEmail}) via the verification link, then sign in.`,
          });
          setPassword('');
        } else {
          setPassword('');
          onClose();
        }
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Authentication request failed.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    setSubmitting(true);
    setFeedback(null);
    try {
      const { error } = await signOutSupabase();
      if (error) {
        setFeedback({ type: 'error', text: error.message });
      } else {
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={authUser ? 'Cloud Account & Sync' : 'Sign In to IDRIS OS Cloud'}
      maxWidthClass="max-w-md"
    >
      {!supabaseConfigured ? (
        <div className="space-y-4">
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-secondary)] flex items-start gap-3">
            <CloudOff className="w-4 h-4 text-[var(--text-secondary)] shrink-0 mt-0.5" />
            <div className="text-xs text-[var(--text-secondary)] space-y-1.5 leading-relaxed">
              <p className="font-semibold text-[var(--text-primary)]">
                {misconfiguredReason
                  ? 'Supabase configuration needs a small fix'
                  : 'Supabase credentials are not configured yet'}
              </p>
              {misconfiguredReason ? (
                <p className="text-[var(--semantic-danger)] font-medium">
                  {misconfiguredReason}
                </p>
              ) : (
                <p>
                  IDRIS OS is running safely in Local Mode. To enable multi-device cloud sync and authentication:
                </p>
              )}
              <ol className="list-decimal ps-4 space-y-1">
                <li>
                  Run <span className="font-mono">supabase/migrations/001_initial_schema.sql</span> in your Supabase SQL Editor.
                </li>
                <li>
                  Set <span className="font-mono">VITE_SUPABASE_URL</span> (format{' '}
                  <span className="font-mono">https://&lt;ref&gt;.supabase.co</span>) and{' '}
                  <span className="font-mono">VITE_SUPABASE_ANON_KEY</span> in environment Secrets.
                </li>
                <li>Restart the server and sign in here to migrate your local workspace.</li>
              </ol>
            </div>
          </div>
          <div className="flex justify-end">
            <Button variant="secondary" onClick={onClose}>
              Continue in Local Mode
            </Button>
          </div>
        </div>
      ) : authUser ? (
        <div className="space-y-4">
          <div className="p-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-secondary)] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Authenticated Account
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--semantic-success)]">
                <ShieldCheck className="w-3.5 h-3.5" />
                RLS Protected
              </span>
            </div>
            <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
              {authUser.email}
            </p>
            <p className="text-[11px] font-mono text-[var(--text-muted)]">
              Status: {syncStatus}
              {lastSyncedAt ? ` · Last synced ${new Date(lastSyncedAt).toLocaleTimeString()}` : ''}
            </p>
          </div>

          {syncError && (
            <div className="p-3 rounded-lg border border-[var(--semantic-danger)]/30 bg-[var(--semantic-danger-soft)] text-xs text-[var(--semantic-danger)]">
              {syncError}
            </div>
          )}

          {feedback && (
            <div
              className={`p-3 rounded-lg text-xs ${
                feedback.type === 'error'
                  ? 'border border-[var(--semantic-danger)]/30 bg-[var(--semantic-danger-soft)] text-[var(--semantic-danger)]'
                  : 'border border-[var(--semantic-success)]/30 bg-[var(--semantic-success-soft)] text-[var(--semantic-success)]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            Signing out leaves your browser cache intact as a local workspace copy and stops cloud sync until you sign back in.
          </p>

          <div className="flex items-center justify-between gap-2 pt-2">
            <Button
              variant="secondary"
              size="sm"
              disabled={submitting || syncStatus === 'syncing' || syncStatus === 'loading'}
              onClick={() => onManualSync()}
            >
              {syncStatus === 'syncing' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>Sync Now</span>
            </Button>
            <Button variant="danger" size="sm" disabled={submitting} onClick={handleSignOut}>
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <SegmentedControl
            value={authTab}
            onChange={(tabId) => {
              setAuthTab(tabId);
              setFeedback(null);
            }}
            className="w-full grid grid-cols-3"
            options={[
              { id: 'signin', label: 'Sign In' },
              { id: 'signup', label: 'Create Account' },
              { id: 'magic', label: 'Magic Link' },
            ]}
          />

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {authTab === 'signup' && (
              <div>
                <FieldLabel htmlFor="auth-display-name">Display Name</FieldLabel>
                <input
                  id="auth-display-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className={inputClassName}
                  placeholder="Idris"
                />
              </div>
            )}

            <div>
              <FieldLabel htmlFor="auth-email">Email</FieldLabel>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClassName}
                placeholder="you@example.com"
              />
            </div>

            {authTab !== 'magic' && (
              <div>
                <FieldLabel htmlFor="auth-password">Password</FieldLabel>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete={authTab === 'signin' ? 'current-password' : 'new-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={inputClassName}
                  placeholder="Minimum 6 characters"
                />
              </div>
            )}

            {feedback && (
              <div
                className={`p-3 rounded-lg text-xs ${
                  feedback.type === 'error'
                    ? 'border border-[var(--semantic-danger)]/30 bg-[var(--semantic-danger-soft)] text-[var(--semantic-danger)]'
                    : 'border border-[var(--semantic-success)]/30 bg-[var(--semantic-success-soft)] text-[var(--semantic-success)]'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button variant="ghost" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={submitting}>
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : authTab === 'signup' ? (
                  <UserPlus className="w-3.5 h-3.5" />
                ) : authTab === 'magic' ? (
                  <Mail className="w-3.5 h-3.5" />
                ) : (
                  <LogIn className="w-3.5 h-3.5" />
                )}
                <span>
                  {authTab === 'signup'
                    ? 'Create Account'
                    : authTab === 'magic'
                    ? 'Send Magic Link'
                    : 'Sign In'}
                </span>
              </Button>
            </div>
          </form>
        </div>
      )}
    </ModalDialog>
  );
}

interface MigrationDialogProps {
  open: boolean;
  localState: AppState;
  remoteState: AppState | null;
  hasExistingCloudData: boolean;
  migrating: boolean;
  error: string | null;
  onResolve: (strategy: MigrationStrategy) => Promise<void>;
  onExportLocalBackup: () => void;
}

export function MigrationDialog({
  open,
  localState,
  remoteState,
  hasExistingCloudData,
  migrating,
  error,
  onResolve,
  onExportLocalBackup,
}: MigrationDialogProps) {
  if (!open || !remoteState) return null;

  const localCount = countWorkspaceEntities(localState);
  const remoteCount = countWorkspaceEntities(remoteState);

  return (
    <ModalDialog
      open={open}
      onClose={() => {}}
      title="Sync & Migrate Local Workspace"
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 p-4 rounded-xl bg-[var(--surface-secondary)] border border-[var(--border-subtle)]">
          <Cloud className="w-4 h-4 text-[var(--accent-primary)] shrink-0 mt-0.5" />
          <div className="text-xs text-[var(--text-secondary)] leading-relaxed space-y-1">
            <p className="font-semibold text-[var(--text-primary)]">
              {hasExistingCloudData
                ? 'Existing cloud data and local browser data were both found.'
                : 'Your cloud workspace is empty while local browser data exists.'}
            </p>
            <p>
              Choose how to initialize cloud synchronization. A local recovery snapshot is automatically saved before migrating.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-secondary)]">
            <p className="font-semibold text-[var(--text-primary)]">This Device (Local)</p>
            <p className="text-[var(--text-secondary)] mt-1 font-mono tabular-nums">
              {localCount} records ({localState.projects.length} projects, {localState.tasks.length} tasks, {localState.notes.length} notes)
            </p>
          </div>
          <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-secondary)]">
            <p className="font-semibold text-[var(--text-primary)]">Supabase Cloud</p>
            <p className="text-[var(--text-secondary)] mt-1 font-mono tabular-nums">
              {remoteCount} records ({remoteState.projects.length} projects, {remoteState.tasks.length} tasks, {remoteState.notes.length} notes)
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg border border-[var(--semantic-danger)]/30 bg-[var(--semantic-danger-soft)] text-xs text-[var(--semantic-danger)]">
            {error}
          </div>
        )}

        <div className="space-y-2 pt-1">
          <Button
            variant="primary"
            className="w-full justify-center"
            disabled={migrating}
            onClick={() => onResolve('merge_local_and_cloud')}
          >
            {migrating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>
              {hasExistingCloudData
                ? 'Merge Local & Cloud Safely (Recommended)'
                : 'Upload Local Workspace to Cloud (Recommended)'}
            </span>
          </Button>

          {hasExistingCloudData && (
            <Button
              variant="secondary"
              className="w-full justify-center"
              disabled={migrating}
              onClick={() => onResolve('use_cloud_only')}
            >
              <span>Load Cloud Workspace Only (Keep Local Recovery Copy)</span>
            </Button>
          )}

          {hasExistingCloudData && (
            <Button
              variant="secondary"
              className="w-full justify-center"
              disabled={migrating}
              onClick={() => onResolve('overwrite_cloud_with_local')}
            >
              <span>Replace Cloud Workspace with Local Data</span>
            </Button>
          )}

          <div className="pt-3 border-t border-[var(--border-subtle)] flex justify-between items-center">
            <Button variant="ghost" size="sm" onClick={onExportLocalBackup}>
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON Backup First</span>
            </Button>
            {!hasExistingCloudData && (
              <Button
                variant="ghost"
                size="sm"
                disabled={migrating}
                onClick={() => onResolve('use_cloud_only')}
              >
                <span>Start Empty Cloud</span>
              </Button>
            )}
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
