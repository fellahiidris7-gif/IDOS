import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSeedState } from '../data/seed';
import { validateImportState } from '../utils/analytics';
import {
  ALL_SUPABASE_TABLES,
  appStateToSupabaseRows,
  computeWorkspaceSyncPlan,
  deterministicUuidFromKey,
  hasExistingCloudWorkspaceData,
  isValidUuid,
  mergeLocalAndRemoteWorkspaces,
  normalizeStateIdsToUuids,
  supabaseRowsToAppState,
} from './syncMapper';
import { DELETE_WAVES, UPSERT_WAVES } from './supabaseRepository';

const USER_A = '11111111-1111-4111-8111-111111111111';
const USER_B = '22222222-2222-4222-8222-222222222222';

test('deterministicUuidFromKey produces valid user-scoped RFC-4122 UUIDs without cross-user collision', () => {
  const uuidA1 = deterministicUuidFromKey(USER_A, 'projects', 'proj-bayan');
  const uuidA2 = deterministicUuidFromKey(USER_A, 'projects', 'proj-bayan');
  const uuidB1 = deterministicUuidFromKey(USER_B, 'projects', 'proj-bayan');

  assert.equal(isValidUuid(uuidA1), true);
  assert.equal(uuidA1, uuidA2);
  assert.notEqual(uuidA1, uuidB1);
});

test('normalizeStateIdsToUuids remaps all primary keys and foreign keys consistently and prevents natural-key duplicates', () => {
  const seed = createInitialSeedState();
  // Inject a duplicate habitLog on the same (habitId, date) to verify deduplication
  seed.habitLogs.push({
    ...seed.habitLogs[0],
    id: 'hl-duplicate',
    status: 'skipped',
    note: 'Updated log',
    createdAt: '2099-01-01T00:00:00.000Z',
  });

  const normalized = normalizeStateIdsToUuids(seed, USER_A);
  assert.equal(normalized.profile.id, USER_A);

  for (const p of normalized.projects) {
    assert.equal(isValidUuid(p.id), true);
    for (const ms of p.milestones) {
      assert.equal(isValidUuid(ms.id), true);
    }
  }

  const projectIds = new Set(normalized.projects.map((p) => p.id));
  const pathIds = new Set(normalized.learningPaths.map((lp) => lp.id));
  const skillIds = new Set(normalized.skills.map((s) => s.id));

  for (const t of normalized.tasks) {
    assert.equal(isValidUuid(t.id), true);
    if (t.projectId) assert.equal(projectIds.has(t.projectId), true);
    if (t.learningPathId) assert.equal(pathIds.has(t.learningPathId), true);
  }

  for (const n of normalized.notes) {
    if (n.linkedProjectId) assert.equal(projectIds.has(n.linkedProjectId), true);
    if (n.linkedLearningPathId) assert.equal(pathIds.has(n.linkedLearningPathId), true);
    if (n.linkedSkillId) assert.equal(skillIds.has(n.linkedSkillId), true);
  }

  // Duplicate habitLog on same (habitId, date) should be collapsed to the newer record
  const sameDayLogs = normalized.habitLogs.filter(
    (l) => l.habitId === normalized.habits[0].id && l.date === seed.habitLogs[0].date
  );
  assert.equal(sameDayLogs.length, 1);
  assert.equal(sameDayLogs[0].note, 'Updated log');

  // Re-normalizing is idempotent
  const normalizedAgain = normalizeStateIdsToUuids(normalized, USER_A);
  assert.deepEqual(
    normalizedAgain.projects.map((p) => p.id),
    normalized.projects.map((p) => p.id)
  );
});

test('19-table Supabase serialization and deserialization roundtrip preserves all entities and passes Zod schema', () => {
  const seed = createInitialSeedState();
  seed.aiMessages = [
    {
      id: 'ai-u-1',
      role: 'user',
      mode: 'daily_planning',
      content: 'Plan my day',
      timestamp: new Date().toISOString(),
    },
  ];

  const rows = appStateToSupabaseRows(seed, USER_A);
  assert.equal(Object.keys(rows).length, 19);
  for (const table of ALL_SUPABASE_TABLES) {
    assert.ok(Array.isArray(rows[table]), `Missing table ${table}`);
    assert.ok(rows[table].length > 0, `Expected rows for ${table}`);
  }

  const rehydrated = supabaseRowsToAppState(rows, USER_A);
  const validated = validateImportState(rehydrated);
  assert.equal(validated.ok, true);
  assert.equal(rehydrated.projects.length, seed.projects.length);
  assert.equal(
    rehydrated.projects.reduce((sum, p) => sum + p.milestones.length, 0),
    seed.projects.reduce((sum, p) => sum + p.milestones.length, 0)
  );
  assert.equal(rehydrated.tasks.length, seed.tasks.length);
  assert.equal(rehydrated.ideas.length, seed.ideas.length);
  assert.equal(rehydrated.notes.length, seed.notes.length);
  assert.equal(rehydrated.aiMessages.length, 1);
});

test('computeWorkspaceSyncPlan detects no-ops, single-row upserts, and cascading deletes accurately', () => {
  const base = normalizeStateIdsToUuids(createInitialSeedState(), USER_A);

  // 1. Initial full sync
  const initialPlan = computeWorkspaceSyncPlan(USER_A, null, base);
  assert.equal(initialPlan.hasChanges, true);
  assert.equal(initialPlan.upserts.projects?.length, base.projects.length);

  // 2. No-op sync
  const noopPlan = computeWorkspaceSyncPlan(USER_A, base, base);
  assert.equal(noopPlan.hasChanges, false);

  // 3. Edit a single task + remove one note
  const edited: typeof base = {
    ...base,
    tasks: base.tasks.map((t, idx) =>
      idx === 0 ? { ...t, title: 'Updated Lesson 1 title' } : t
    ),
    notes: base.notes.slice(1),
  };

  const diffPlan = computeWorkspaceSyncPlan(USER_A, base, edited);
  assert.equal(diffPlan.hasChanges, true);
  assert.equal(diffPlan.upserts.tasks?.length, 1);
  assert.equal(diffPlan.upserts.projects, undefined);
  assert.deepEqual(diffPlan.deletes.notes, [base.notes[0].id]);
});

test('mergeLocalAndRemoteWorkspaces preserves non-overlapping items from both devices without duplicates', () => {
  const remoteBase = normalizeStateIdsToUuids(createInitialSeedState(), USER_A);
  const localEdited = normalizeStateIdsToUuids(createInitialSeedState(), USER_A);

  // Add unique task on local and unique note on remote
  localEdited.tasks.push({
    ...localEdited.tasks[0],
    id: '33333333-3333-4333-8333-333333333333',
    title: 'Local offline task',
    updatedAt: '2099-01-02T00:00:00.000Z',
  });
  remoteBase.notes.push({
    ...remoteBase.notes[0],
    id: '44444444-4444-4444-8444-444444444444',
    title: 'Other browser cloud note',
    updatedAt: '2099-01-03T00:00:00.000Z',
  });

  const merged = mergeLocalAndRemoteWorkspaces(USER_A, localEdited, remoteBase);
  assert.equal(merged.tasks.some((t) => t.title === 'Local offline task'), true);
  assert.equal(merged.notes.some((n) => n.title === 'Other browser cloud note'), true);
  assert.equal(merged.projects.length, remoteBase.projects.length);
});

test('hasExistingCloudWorkspaceData ignores auto-created signup skeleton profiles and detects real cloud data', () => {
  const skeletonTables = {
    profiles: [
      {
        id: USER_A,
        name: 'Idris Signup',
        tagline: 'Build Yourself. Build Your Future.',
        academic_background: '',
        creative_background: '',
        ambitions: [],
        priorities: [],
        created_at: '2099-01-01T00:00:00.000Z',
        updated_at: '2099-01-01T00:00:00.000Z',
      },
    ],
    projects: [],
    tasks: [],
  };

  assert.equal(hasExistingCloudWorkspaceData(skeletonTables), false);

  const editedProfileTables = {
    ...skeletonTables,
    profiles: [
      {
        ...skeletonTables.profiles[0],
        academic_background: 'Telecommunications Engineering',
      },
    ],
  };
  assert.equal(hasExistingCloudWorkspaceData(editedProfileTables), true);
});

test('mergeLocalAndRemoteWorkspaces preserves populated local profile over newer signup skeleton profile', () => {
  const localState = normalizeStateIdsToUuids(createInitialSeedState(), USER_A);
  localState.profile.updatedAt = '2026-01-01T00:00:00.000Z';

  const remoteSkeleton = supabaseRowsToAppState(
    {
      profiles: [
        {
          id: USER_A,
          name: 'Fellahi Idris',
          tagline: 'Build Yourself. Build Your Future.',
          academic_background: '',
          creative_background: '',
          ambitions: [],
          priorities: [],
          created_at: '2099-01-01T00:00:00.000Z',
          updated_at: '2099-01-01T00:00:00.000Z',
        },
      ],
    },
    USER_A
  );

  const merged = mergeLocalAndRemoteWorkspaces(USER_A, localState, remoteSkeleton);
  assert.equal(merged.profile.academicBackground, localState.profile.academicBackground);
  assert.ok(merged.profile.ambitions.length > 0);
  assert.equal(merged.profile.name, 'Fellahi Idris');
});

test('repository UPSERT_WAVES and DELETE_WAVES respect relational FKs and JSONB tenant reference order', () => {
  const upsertIndex = new Map<string, number>();
  UPSERT_WAVES.forEach((wave, idx) => {
    for (const tbl of wave) upsertIndex.set(tbl, idx);
  });

  // Upserts: parents before children & JSONB referrers
  assert.ok(upsertIndex.get('projects')! < upsertIndex.get('skills')!);
  assert.ok(upsertIndex.get('skills')! < upsertIndex.get('learning_paths')!);
  assert.ok(upsertIndex.get('skills')! < upsertIndex.get('courses')!);
  assert.ok(upsertIndex.get('skills')! < upsertIndex.get('resources')!);
  assert.ok(upsertIndex.get('learning_paths')! < upsertIndex.get('tasks')!);
  assert.ok(upsertIndex.get('learning_paths')! < upsertIndex.get('learning_sessions')!);
  assert.ok(upsertIndex.get('learning_paths')! < upsertIndex.get('notes')!);
  assert.ok(upsertIndex.get('tasks')! < upsertIndex.get('focus_sessions')!);
  assert.ok(upsertIndex.get('projects')! < upsertIndex.get('focus_sessions')!);

  const deleteIndex = new Map<string, number>();
  DELETE_WAVES.forEach((wave, idx) => {
    for (const tbl of wave) deleteIndex.set(tbl, idx);
  });

  // Deletes: children before parents
  assert.ok(deleteIndex.get('focus_sessions')! < deleteIndex.get('tasks')!);
  assert.ok(deleteIndex.get('tasks')! < deleteIndex.get('learning_paths')!);
  assert.ok(deleteIndex.get('notes')! < deleteIndex.get('skills')!);
  assert.ok(deleteIndex.get('courses')! < deleteIndex.get('skills')!);
  assert.ok(deleteIndex.get('skills')! < deleteIndex.get('projects')!);
});
