import { createInitialSeedState } from '../data/seed';
import type { AppState } from '../types/os';
import { validateImportState } from '../utils/analytics';
import { getSupabaseBrowserConfig } from './supabaseClient';
import {
  fetchRemoteWorkspace,
  pushWorkspaceDiffToSupabase,
  replaceRemoteWorkspaceWithState,
} from './supabaseRepository';
import {
  mergeLocalAndRemoteWorkspaces,
  normalizeStateIdsToUuids,
} from './syncMapper';

export const STORAGE_KEY = 'idris_os_state_v1';
export const PRE_SYNC_BACKUP_KEY = 'idris_os_local_pre_sync_backup_v1';
const SYNC_SNAPSHOT_PREFIX = 'idris_os_synced_snapshot_v1_';
const PENDING_SYNC_PREFIX = 'idris_os_pending_sync_v1_';

export type SyncLifecycleState =
  | 'local'
  | 'loading'
  | 'syncing'
  | 'synced'
  | 'offline'
  | 'error'
  | 'needs_migration';

export type MigrationStrategy =
  | 'merge_local_and_cloud'
  | 'overwrite_cloud_with_local'
  | 'use_cloud_only';

export interface StorageBackendStatus {
  mode: 'local' | 'supabase_ready' | 'supabase_authenticated';
  supabaseConfigured: boolean;
  misconfiguredReason: string | null;
  description: string;
}

export function getStorageBackendStatus(authenticatedEmail?: string | null): StorageBackendStatus {
  const cfg = getSupabaseBrowserConfig();

  if (cfg.configured && authenticatedEmail) {
    return {
      mode: 'supabase_authenticated',
      supabaseConfigured: true,
      misconfiguredReason: null,
      description: `Connected to Supabase PostgreSQL as ${authenticatedEmail}. Local browser cache remains active for offline resilience.`,
    };
  }

  if (cfg.configured) {
    return {
      mode: 'supabase_ready',
      supabaseConfigured: true,
      misconfiguredReason: null,
      description:
        'Supabase is configured. Sign in from Settings or the sidebar to sync all 19 tables across devices.',
    };
  }

  if (cfg.misconfiguredReason) {
    return {
      mode: 'local',
      supabaseConfigured: false,
      misconfiguredReason: cfg.misconfiguredReason,
      description: `Running in Local Mode. Supabase configuration issue detected: ${cfg.misconfiguredReason}`,
    };
  }

  return {
    mode: 'local',
    supabaseConfigured: false,
    misconfiguredReason: null,
    description:
      'Running in Local Development Mode (persistent browser storage). Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Settings > Secrets to enable Supabase PostgreSQL persistence.',
  };
}

export function loadAppState(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createInitialSeedState();
      saveAppState(seed);
      return seed;
    }
    const parsed = JSON.parse(raw);
    const validated = validateImportState(parsed);
    if (validated.ok) {
      return validated.data;
    }
    return createInitialSeedState();
  } catch {
    return createInitialSeedState();
  }
}

export function hasStoredLocalState(): boolean {
  try {
    return Boolean(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return false;
  }
}

export function saveAppState(state: AppState): { ok: boolean; error?: string } {
  try {
    const next: AppState = {
      ...state,
      updatedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to persist state to localStorage.',
    };
  }
}

export function savePreSyncLocalBackup(state: AppState): void {
  try {
    window.localStorage.setItem(
      PRE_SYNC_BACKUP_KEY,
      JSON.stringify({
        savedAt: new Date().toISOString(),
        state,
      })
    );
  } catch {
    // non-fatal if quota is tight
  }
}

export function loadPreSyncLocalBackup(): { savedAt: string; state: AppState } | null {
  try {
    const raw = window.localStorage.getItem(PRE_SYNC_BACKUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: string; state?: unknown };
    const validated = validateImportState(parsed.state);
    if (!validated.ok) return null;
    return {
      savedAt: parsed.savedAt || new Date().toISOString(),
      state: validated.data,
    };
  } catch {
    return null;
  }
}

export function loadLastSyncedSnapshot(userId: string): AppState | null {
  try {
    const raw = window.localStorage.getItem(`${SYNC_SNAPSHOT_PREFIX}${userId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const validated = validateImportState(parsed);
    return validated.ok ? validated.data : null;
  } catch {
    return null;
  }
}

export function saveLastSyncedSnapshot(userId: string, state: AppState): void {
  try {
    window.localStorage.setItem(`${SYNC_SNAPSHOT_PREFIX}${userId}`, JSON.stringify(state));
  } catch {
    // non-fatal cache write failure
  }
}

export function clearLastSyncedSnapshot(userId: string): void {
  try {
    window.localStorage.removeItem(`${SYNC_SNAPSHOT_PREFIX}${userId}`);
    window.localStorage.removeItem(`${PENDING_SYNC_PREFIX}${userId}`);
  } catch {
    // ignore
  }
}

export function setPendingSyncFlag(userId: string, pending: boolean): void {
  try {
    const key = `${PENDING_SYNC_PREFIX}${userId}`;
    if (pending) {
      window.localStorage.setItem(key, '1');
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // ignore
  }
}

export function getPendingSyncFlag(userId: string): boolean {
  try {
    return window.localStorage.getItem(`${PENDING_SYNC_PREFIX}${userId}`) === '1';
  } catch {
    return false;
  }
}

export function resetAppStateToSeed(): AppState {
  const seed = createInitialSeedState();
  saveAppState(seed);
  return seed;
}

export function wipeAllAppData(): AppState {
  const seed = createInitialSeedState();
  const emptyState: AppState = {
    ...seed,
    updatedAt: new Date().toISOString(),
    goals: [],
    habits: [],
    habitLogs: [],
    tasks: [],
    projects: [],
    ideas: [],
    learningPaths: [],
    skills: [],
    courses: [],
    learningSessions: [],
    notes: [],
    resources: [],
    focusSessions: [],
    dailyReviews: [],
    weeklyReviews: [],
    aiMessages: [],
  };
  saveAppState(emptyState);
  return emptyState;
}

export interface WorkspaceRepositoryAdapter {
  fetchCloudState: (userId: string) => Promise<{
    remoteState: AppState;
    hasExistingCloudData: boolean;
  }>;
  syncStateChanges: (
    userId: string,
    prevSyncedState: AppState | null,
    nextState: AppState
  ) => Promise<{ syncedState: AppState; operationsExecuted: number }>;
  migrateWorkspaceToCloud: (
    userId: string,
    localState: AppState,
    remoteState: AppState,
    strategy: MigrationStrategy
  ) => Promise<AppState>;
  replaceCloudWorkspace: (userId: string, nextState: AppState) => Promise<AppState>;
}

export const workspaceRepository: WorkspaceRepositoryAdapter = {
  async fetchCloudState(userId: string) {
    const res = await fetchRemoteWorkspace(userId);
    return {
      remoteState: res.state,
      hasExistingCloudData: res.hasExistingCloudData,
    };
  },

  async syncStateChanges(userId, prevSyncedState, nextState) {
    const result = await pushWorkspaceDiffToSupabase(userId, prevSyncedState, nextState);
    saveLastSyncedSnapshot(userId, result.syncedState);
    setPendingSyncFlag(userId, false);
    return result;
  },

  async migrateWorkspaceToCloud(userId, localState, remoteState, strategy) {
    // Always preserve a recoverable local snapshot before altering active workspace
    savePreSyncLocalBackup(localState);

    let resolvedState: AppState;
    if (strategy === 'use_cloud_only') {
      resolvedState = normalizeStateIdsToUuids(remoteState, userId);
    } else if (strategy === 'overwrite_cloud_with_local') {
      const normalizedLocal = normalizeStateIdsToUuids(localState, userId);
      resolvedState = await replaceRemoteWorkspaceWithState(userId, normalizedLocal);
    } else {
      const merged = mergeLocalAndRemoteWorkspaces(userId, localState, remoteState);
      const { syncedState } = await pushWorkspaceDiffToSupabase(userId, remoteState, merged);
      resolvedState = syncedState;
    }

    saveAppState(resolvedState);
    saveLastSyncedSnapshot(userId, resolvedState);
    setPendingSyncFlag(userId, false);
    return resolvedState;
  },

  async replaceCloudWorkspace(userId, nextState) {
    const normalized = normalizeStateIdsToUuids(nextState, userId);
    const synced = await replaceRemoteWorkspaceWithState(userId, normalized);
    saveAppState(synced);
    saveLastSyncedSnapshot(userId, synced);
    setPendingSyncFlag(userId, false);
    return synced;
  },
};
