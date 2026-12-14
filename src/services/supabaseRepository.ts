import type { AuthError, Session, SupabaseClient, User } from '@supabase/supabase-js';
import type { AppState } from '../types/os';
import { getSupabaseClient } from './supabaseClient';
import {
  ALL_SUPABASE_TABLES,
  computeWorkspaceSyncPlan,
  hasExistingCloudWorkspaceData,
  normalizeStateIdsToUuids,
  supabaseRowsToAppState,
  type SupabaseTableName,
  type SupabaseWorkspaceTables,
} from './syncMapper';

// 5-wave topological ordering prevents both relational composite FK errors
// and JSONB reference trigger violations during batched sync:
// Wave 1: independent roots (projects, habits, goals, profiles, user_settings)
// Wave 2: project/habit children (skills references projects; milestones, ideas, habit_logs)
// Wave 3: skill/project dependents (learning_paths, courses, resources, reviews, ai_conversations)
// Wave 4: project/learning_path/skill dependents (tasks, learning_sessions, notes)
// Wave 5: task/project dependents (focus_sessions)
export const UPSERT_WAVES: SupabaseTableName[][] = [
  ['profiles', 'user_settings', 'projects', 'habits', 'goals'],
  ['skills', 'project_milestones', 'ideas', 'habit_logs'],
  ['learning_paths', 'courses', 'resources', 'daily_reviews', 'weekly_reviews', 'ai_conversations'],
  ['tasks', 'learning_sessions', 'notes'],
  ['focus_sessions'],
];

export const DELETE_WAVES: SupabaseTableName[][] = [
  ['focus_sessions'],
  ['tasks', 'learning_sessions', 'notes'],
  ['learning_paths', 'courses', 'resources', 'daily_reviews', 'weekly_reviews', 'ai_conversations'],
  ['skills', 'project_milestones', 'ideas', 'habit_logs'],
  ['goals', 'habits', 'projects'],
];

const UPSERT_CONFLICT_TARGET: Record<SupabaseTableName, string> = {
  profiles: 'id',
  user_settings: 'user_id',
  projects: 'id',
  project_milestones: 'id',
  ideas: 'id',
  goals: 'id',
  habits: 'id',
  habit_logs: 'habit_id,log_date',
  learning_paths: 'id',
  tasks: 'id',
  skills: 'id',
  courses: 'id',
  learning_sessions: 'id',
  notes: 'id',
  resources: 'id',
  focus_sessions: 'id',
  daily_reviews: 'user_id,review_date',
  weekly_reviews: 'user_id,week_start',
  ai_conversations: 'id',
};

function requireClient(): SupabaseClient {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error(
      'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.'
    );
  }
  return client;
}

export interface RemoteFetchResult {
  state: AppState;
  hasExistingCloudData: boolean;
}

export async function fetchRemoteWorkspace(userId: string): Promise<RemoteFetchResult> {
  const supabase = requireClient();

  const queries = ALL_SUPABASE_TABLES.map(async (table) => {
    const ownerCol = table === 'profiles' ? 'id' : 'user_id';
    let query = supabase.from(table).select('*').eq(ownerCol, userId);

    if (table === 'ai_conversations') {
      query = query.order('created_at', { ascending: true });
    } else if (table === 'focus_sessions') {
      query = query.order('completed_at', { ascending: false });
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`Failed to fetch ${table}: ${error.message}`);
    }
    return [table, data || []] as const;
  });

  const entries = await Promise.all(queries);
  const tables: Partial<SupabaseWorkspaceTables> = {};
  for (const [table, rows] of entries) {
    (tables as Record<string, unknown>)[table] = rows;
  }

  return {
    state: supabaseRowsToAppState(tables, userId),
    hasExistingCloudData: hasExistingCloudWorkspaceData(tables),
  };
}

export async function pushWorkspaceDiffToSupabase(
  userId: string,
  prevSyncedState: AppState | null,
  nextState: AppState
): Promise<{ syncedState: AppState; operationsExecuted: number }> {
  const supabase = requireClient();
  const normalizedNext = normalizeStateIdsToUuids(nextState, userId);
  const plan = computeWorkspaceSyncPlan(userId, prevSyncedState, normalizedNext);

  if (!plan.hasChanges) {
    return { syncedState: normalizedNext, operationsExecuted: 0 };
  }

  let operationsExecuted = 0;

  // 1. Delete removed records in reverse dependency order
  for (const wave of DELETE_WAVES) {
    const waveDeletes = wave
      .map((table) => ({ table, ids: plan.deletes[table] || [] }))
      .filter((item) => item.ids.length > 0);

    await Promise.all(
      waveDeletes.map(async ({ table, ids }) => {
        const { error } = await supabase
          .from(table)
          .delete()
          .eq('user_id', userId)
          .in('id', ids);
        if (error) {
          throw new Error(`Failed to delete from ${table}: ${error.message}`);
        }
        operationsExecuted += ids.length;
      })
    );
  }

  // 2. Upsert created/modified records in topological dependency waves
  for (const wave of UPSERT_WAVES) {
    const waveUpserts = wave
      .map((table) => ({
        table,
        rows: (plan.upserts[table] || []) as unknown as Array<Record<string, unknown>>,
      }))
      .filter((item) => item.rows.length > 0);

    await Promise.all(
      waveUpserts.map(async ({ table, rows }) => {
        const { error } = await supabase
          .from(table)
          .upsert(rows, { onConflict: UPSERT_CONFLICT_TARGET[table] });
        if (error) {
          throw new Error(`Failed to upsert ${table}: ${error.message}`);
        }
        operationsExecuted += rows.length;
      })
    );
  }

  return { syncedState: normalizedNext, operationsExecuted };
}

/**
 * Replaces the remote workspace completely with a normalized state (used for Reset/Wipe/Overwrite
 * after explicit user confirmation). Deletes extra remote rows not present in targetState.
 */
export async function replaceRemoteWorkspaceWithState(
  userId: string,
  targetState: AppState
): Promise<AppState> {
  const currentRemote = await fetchRemoteWorkspace(userId);
  const { syncedState } = await pushWorkspaceDiffToSupabase(
    userId,
    currentRemote.state,
    targetState
  );
  return syncedState;
}

export async function signInWithPassword(
  email: string,
  password: string
): Promise<{ user: User | null; session: Session | null; error: AuthError | null }> {
  const supabase = requireClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  return { user: data.user, session: data.session, error };
}

export async function signUpWithPassword(
  email: string,
  password: string,
  displayName?: string
): Promise<{
  user: User | null;
  session: Session | null;
  error: AuthError | null;
  confirmationRequired: boolean;
}> {
  const supabase = requireClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: displayName ? { full_name: displayName } : undefined,
      emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
    },
  });
  return {
    user: data.user,
    session: data.session,
    error,
    confirmationRequired: Boolean(!error && data.user && !data.session),
  };
}

export async function signInWithMagicLink(
  email: string
): Promise<{ error: AuthError | null }> {
  const supabase = requireClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: typeof window !== 'undefined' ? window.location.origin : undefined,
    },
  });
  return { error };
}

export async function signOutSupabase(): Promise<{ error: AuthError | null }> {
  const client = getSupabaseClient();
  if (!client) return { error: null };
  const { error } = await client.auth.signOut();
  return { error };
}
