import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  getPendingSyncFlag,
  loadAppState,
  loadLastSyncedSnapshot,
  loadPreSyncLocalBackup,
  resetAppStateToSeed,
  saveAppState,
  saveLastSyncedSnapshot,
  setPendingSyncFlag,
  wipeAllAppData,
  workspaceRepository,
  type MigrationStrategy,
  type SyncLifecycleState,
} from '../services/storage';
import { getSupabaseBrowserConfig, getSupabaseClient } from '../services/supabaseClient';
import {
  countWorkspaceEntities,
  mergeLocalAndRemoteWorkspaces,
  normalizeStateIdsToUuids,
} from '../services/syncMapper';
import type { AppState, FocusSession } from '../types/os';

export interface PendingMigrationInfo {
  userId: string;
  remoteState: AppState;
  hasExistingCloudData: boolean;
}

export function useAppState() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const stateRef = useRef<AppState>(state);
  stateRef.current = state;

  const [saveError, setSaveError] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [syncStatus, setSyncStatus] = useState<SyncLifecycleState>('local');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [pendingMigration, setPendingMigration] = useState<PendingMigrationInfo | null>(null);
  const [migrating, setMigrating] = useState(false);

  const supabaseConfig = getSupabaseBrowserConfig();

  const lastSyncedStateRef = useRef<AppState | null>(null);
  const hydratedUserIdRef = useRef<string | null>(null);
  const skipNextAutoSyncRef = useRef<boolean>(false);
  const syncTimerRef = useRef<number | null>(null);
  const syncInFlightRef = useRef<boolean>(false);

  // Persistent Focus Timer across views
  const [timerSecondsLeft, setTimerSecondsLeft] = useState<number>(
    () => state.settings.focusDefaultMinutes * 60
  );
  const [timerDurationMinutes, setTimerDurationMinutes] = useState<number>(
    () => state.settings.focusDefaultMinutes
  );
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerLabel, setTimerLabel] = useState('Deep Focus Block');
  const [timerTaskId, setTimerTaskId] = useState<string | undefined>(undefined);
  const timerIntervalRef = useRef<number | null>(null);

  const flushSyncToCloud = useCallback(
    async (userId: string, nextState: AppState) => {
      if (syncInFlightRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
        setPendingSyncFlag(userId, true);
        return;
      }

      syncInFlightRef.current = true;
      setSyncStatus('syncing');
      setSyncError(null);

      try {
        const result = await workspaceRepository.syncStateChanges(
          userId,
          lastSyncedStateRef.current,
          nextState
        );
        lastSyncedStateRef.current = result.syncedState;
        setLastSyncedAt(new Date().toISOString());
        setSyncStatus('synced');
      } catch (err) {
        const message =
          err instanceof Error ? err.message : 'Failed to synchronize changes with Supabase.';
        setSyncError(message);
        setPendingSyncFlag(userId, true);
        setSyncStatus(
          typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error'
        );
      } finally {
        syncInFlightRef.current = false;
      }
    },
    []
  );

  const hydrateCloudSession = useCallback(async (session: Session | null) => {
    const user = session?.user ?? null;
    setAuthUser(user);
    setAccessToken(session?.access_token ?? null);

    if (!user) {
      hydratedUserIdRef.current = null;
      lastSyncedStateRef.current = null;
      setPendingMigration(null);
      setSyncError(null);
      setSyncStatus('local');
      return;
    }

    if (hydratedUserIdRef.current === user.id) {
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      hydratedUserIdRef.current = user.id;
      lastSyncedStateRef.current = loadLastSyncedSnapshot(user.id);
      setSyncStatus('offline');
      return;
    }

    setSyncStatus('loading');
    setSyncError(null);

    try {
      const { remoteState, hasExistingCloudData } =
        await workspaceRepository.fetchCloudState(user.id);
      const cachedSynced = loadLastSyncedSnapshot(user.id);
      const localState = stateRef.current;

      // Case 1: Previously linked on this browser -> auto-reconcile offline edits or hydrate remote
      if (cachedSynced) {
        const hadPendingOfflineChanges = getPendingSyncFlag(user.id);
        let nextResolved = remoteState;

        if (hadPendingOfflineChanges) {
          const merged = mergeLocalAndRemoteWorkspaces(user.id, localState, remoteState);
          const { syncedState } = await workspaceRepository.syncStateChanges(
            user.id,
            remoteState,
            merged
          );
          nextResolved = syncedState;
        } else {
          nextResolved = normalizeStateIdsToUuids(remoteState, user.id);
          saveLastSyncedSnapshot(user.id, nextResolved);
        }

        hydratedUserIdRef.current = user.id;
        lastSyncedStateRef.current = nextResolved;
        skipNextAutoSyncRef.current = true;
        setState(nextResolved);
        setLastSyncedAt(new Date().toISOString());
        setSyncStatus('synced');
        return;
      }

      // Case 2: First sign-in on this browser with existing local entities -> ask user safely
      if (countWorkspaceEntities(localState) > 0) {
        hydratedUserIdRef.current = user.id;
        setPendingMigration({
          userId: user.id,
          remoteState,
          hasExistingCloudData,
        });
        setSyncStatus('needs_migration');
        return;
      }

      // Case 3: Empty local state -> adopt remote state immediately
      const normalizedRemote = normalizeStateIdsToUuids(remoteState, user.id);
      hydratedUserIdRef.current = user.id;
      lastSyncedStateRef.current = normalizedRemote;
      saveLastSyncedSnapshot(user.id, normalizedRemote);
      skipNextAutoSyncRef.current = true;
      setState(normalizedRemote);
      setLastSyncedAt(new Date().toISOString());
      setSyncStatus('synced');
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'Unable to load Supabase workspace.'
      );
      setSyncStatus(
        typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error'
      );
    }
  }, []);

  // Initialize Supabase auth session listener
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setSyncStatus('local');
      return;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        void hydrateCloudSession(data.session);
      }
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (mounted) {
        void hydrateCloudSession(nextSession);
      }
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [hydrateCloudSession]);

  // Network online/offline watcher: auto-flush pending offline edits when reconnected
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (authUser && !pendingMigration) {
        void flushSyncToCloud(authUser.id, stateRef.current);
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
      if (authUser) {
        setSyncStatus('offline');
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [authUser, pendingMigration, flushSyncToCloud]);

  // LocalStorage persistence + debounced cloud synchronization
  useEffect(() => {
    const res = saveAppState(state);
    if (!res.ok) {
      setSaveError(res.error || 'Unable to save changes.');
    } else {
      setSaveError(null);
    }

    if (skipNextAutoSyncRef.current) {
      skipNextAutoSyncRef.current = false;
      return;
    }

    if (!authUser || pendingMigration) {
      return;
    }

    setPendingSyncFlag(authUser.id, true);

    if (!isOnline) {
      setSyncStatus('offline');
      return;
    }

    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      void flushSyncToCloud(authUser.id, stateRef.current);
    }, 650);

    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
    };
  }, [state, authUser, pendingMigration, isOnline, flushSyncToCloud]);

  // Sync theme and RTL direction
  useEffect(() => {
    const root = document.documentElement;
    if (state.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.lang = state.settings.language;
    root.dir = state.settings.language === 'ar' ? 'rtl' : 'ltr';
  }, [state.settings.theme, state.settings.language]);

  const updateState = useCallback((updater: (prev: AppState) => AppState) => {
    setState((prev) => ({
      ...updater(prev),
      updatedAt: new Date().toISOString(),
    }));
  }, []);

  const logCompletedFocusSession = useCallback(
    (minutes: number, label: string, taskId?: string) => {
      updateState((prev) => {
        const task = taskId ? prev.tasks.find((t) => t.id === taskId) : undefined;
        const newSession: FocusSession = {
          id: `fs-${Date.now()}`,
          label: label.trim() || 'Focus Session',
          durationMinutes: Math.max(1, Math.round(minutes)),
          type: minutes >= 40 ? 'deep_work' : 'pomodoro',
          taskId,
          projectId: task?.projectId,
          completedAt: new Date().toISOString(),
        };
        return {
          ...prev,
          focusSessions: [newSession, ...prev.focusSessions],
        };
      });
    },
    [updateState]
  );

  useEffect(() => {
    if (!timerRunning) {
      if (timerIntervalRef.current !== null) {
        window.clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
      return;
    }

    timerIntervalRef.current = window.setInterval(() => {
      setTimerSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => {
      if (timerIntervalRef.current !== null) {
        window.clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
    };
  }, [timerRunning]);

  useEffect(() => {
    if (timerRunning && timerSecondsLeft === 0) {
      setTimerRunning(false);
      logCompletedFocusSession(timerDurationMinutes, timerLabel, timerTaskId);
    }
  }, [
    timerRunning,
    timerSecondsLeft,
    timerDurationMinutes,
    timerLabel,
    timerTaskId,
    logCompletedFocusSession,
  ]);

  const selectTimerPreset = useCallback((minutes: number) => {
    setTimerRunning(false);
    setTimerDurationMinutes(minutes);
    setTimerSecondsLeft(minutes * 60);
  }, []);

  const resetTimer = useCallback(() => {
    setTimerRunning(false);
    setTimerSecondsLeft(timerDurationMinutes * 60);
  }, [timerDurationMinutes]);

  const completeTimerNow = useCallback(() => {
    setTimerRunning(false);
    const elapsedSeconds = timerDurationMinutes * 60 - timerSecondsLeft;
    const loggedMinutes =
      elapsedSeconds >= 60 ? Math.round(elapsedSeconds / 60) : timerDurationMinutes;
    logCompletedFocusSession(loggedMinutes, timerLabel, timerTaskId);
    setTimerSecondsLeft(timerDurationMinutes * 60);
  }, [logCompletedFocusSession, timerDurationMinutes, timerLabel, timerSecondsLeft, timerTaskId]);

  const syncReplacedWorkspace = useCallback(
    async (nextState: AppState) => {
      if (!authUser || pendingMigration) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setPendingSyncFlag(authUser.id, true);
        setSyncStatus('offline');
        return;
      }
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        const synced = await workspaceRepository.replaceCloudWorkspace(authUser.id, nextState);
        lastSyncedStateRef.current = synced;
        skipNextAutoSyncRef.current = true;
        setState(synced);
        setLastSyncedAt(new Date().toISOString());
        setSyncStatus('synced');
      } catch (err) {
        setSyncError(
          err instanceof Error ? err.message : 'Failed to synchronize workspace replacement.'
        );
        setSyncStatus('error');
      }
    },
    [authUser, pendingMigration]
  );

  const resetToSeed = useCallback(() => {
    const seed = resetAppStateToSeed();
    skipNextAutoSyncRef.current = true;
    setState(seed);
    void syncReplacedWorkspace(seed);
  }, [syncReplacedWorkspace]);

  const wipeAll = useCallback(() => {
    const empty = wipeAllAppData();
    skipNextAutoSyncRef.current = true;
    setState(empty);
    void syncReplacedWorkspace(empty);
  }, [syncReplacedWorkspace]);

  const replaceState = useCallback(
    (next: AppState) => {
      skipNextAutoSyncRef.current = true;
      setState(next);
      void syncReplacedWorkspace(next);
    },
    [syncReplacedWorkspace]
  );

  const resolveMigration = useCallback(
    async (strategy: MigrationStrategy) => {
      if (!pendingMigration) return;
      setMigrating(true);
      setSyncError(null);
      try {
        const resolved = await workspaceRepository.migrateWorkspaceToCloud(
          pendingMigration.userId,
          stateRef.current,
          pendingMigration.remoteState,
          strategy
        );
        lastSyncedStateRef.current = resolved;
        skipNextAutoSyncRef.current = true;
        setState(resolved);
        setPendingMigration(null);
        setLastSyncedAt(new Date().toISOString());
        setSyncStatus('synced');
      } catch (err) {
        setSyncError(
          err instanceof Error ? err.message : 'Cloud migration failed. Local data is untouched.'
        );
      } finally {
        setMigrating(false);
      }
    },
    [pendingMigration]
  );

  const manualSyncNow = useCallback(async () => {
    if (!authUser || pendingMigration) return;
    await flushSyncToCloud(authUser.id, stateRef.current);
  }, [authUser, pendingMigration, flushSyncToCloud]);

  const restorePreSyncBackup = useCallback((): boolean => {
    const backup = loadPreSyncLocalBackup();
    if (!backup) return false;
    replaceState(backup.state);
    return true;
  }, [replaceState]);

  return {
    state,
    saveError,
    auth: {
      supabaseConfigured: supabaseConfig.configured,
      misconfiguredReason: supabaseConfig.misconfiguredReason,
      user: authUser,
      accessToken,
      isOnline,
      syncStatus,
      syncError,
      lastSyncedAt,
      pendingMigration,
      migrating,
      resolveMigration,
      manualSyncNow,
      restorePreSyncBackup,
    },
    updateState,
    resetToSeed,
    wipeAll,
    replaceState,
    timer: {
      secondsLeft: timerSecondsLeft,
      durationMinutes: timerDurationMinutes,
      running: timerRunning,
      label: timerLabel,
      taskId: timerTaskId,
      setRunning: setTimerRunning,
      setLabel: setTimerLabel,
      setTaskId: setTimerTaskId,
      selectPreset: selectTimerPreset,
      reset: resetTimer,
      completeNow: completeTimerNow,
    },
  };
}
