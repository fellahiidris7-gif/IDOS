import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSeedState } from '../data/seed';
import {
  calculateHabitStreak,
  calculateProjectHealth,
  completeCourseWithoutAutoSkillBump,
  computeGrowthAnalytics,
  deleteHabitWithCleanup,
  deleteProjectWithCleanup,
  deleteTaskWithCleanup,
  getNextMostImportantAction,
  getTodayDateStr,
  isSafeHttpUrl,
  searchGlobal,
  validateImportState,
} from './analytics';

test('calculateProjectHealth detects blockers and overdue milestones accurately', () => {
  const state = createInitialSeedState();
  const today = getTodayDateStr();
  const bayan = state.projects.find((p) => p.id === 'proj-bayan')!;

  const healthyRes = calculateProjectHealth(bayan, state.tasks, today);
  assert.equal(healthyRes.status, 'healthy');

  const blockedProj = { ...bayan, blockers: ['Waiting for audio sample'] };
  const blockedRes = calculateProjectHealth(blockedProj, state.tasks, today);
  assert.equal(blockedRes.status, 'blocked');
  assert.ok(blockedRes.reasons.some((r) => r.includes('blocker')));
});

test('completing a course never automatically increases skill proficiency', () => {
  const state = createInitialSeedState();
  const today = getTodayDateStr();
  const beforeSkills = state.skills.map((s) => ({ id: s.id, prof: s.currentProficiency }));

  const result = completeCourseWithoutAutoSkillBump(
    state.courses,
    state.skills,
    'course-dl-pytorch',
    today
  );

  const updatedCourse = result.courses.find((c) => c.id === 'course-dl-pytorch')!;
  assert.equal(updatedCourse.progress, 100);
  assert.equal(updatedCourse.completionDate, today);

  for (const prev of beforeSkills) {
    const after = result.skills.find((s) => s.id === prev.id)!;
    assert.equal(after.currentProficiency, prev.prof);
  }
});

test('calculateHabitStreak respects explainable skipped days without breaking streak', () => {
  const state = createInitialSeedState();
  const today = getTodayDateStr();
  const aiHabit = state.habits.find((h) => h.id === 'habit-ai-build')!;
  const streak = calculateHabitStreak(aiHabit, state.habitLogs, today);
  assert.equal(streak.currentStreak, 1);
  assert.equal(streak.skippedLast7Days, 1);
});

test('computeGrowthAnalytics computes real metrics strictly from stored records', () => {
  const state = createInitialSeedState();
  const today = getTodayDateStr();
  const summary = computeGrowthAnalytics(state, 'weekly', today);

  assert.equal(summary.tasksCompleted, 1);
  assert.equal(summary.learningMinutes, 135);
  assert.equal(summary.learningHours, 2.3);
  assert.equal(summary.focusSessionsCount, 2);
  assert.equal(summary.focusMinutes, 90);
  assert.equal(summary.weeklyActivitySeries.length, 7);
});

test('getNextMostImportantAction prioritizes Top 3 highest priority pending task', () => {
  const state = createInitialSeedState();
  const today = getTodayDateStr();
  const rec = getNextMostImportantAction(state, today);
  assert.equal(rec.targetSection, 'life');
  assert.equal(rec.targetId, 'task-2');
});

test('searchGlobal finds items across tasks, projects, skills, and notes', () => {
  const state = createInitialSeedState();
  const results = searchGlobal(state, 'BAYAN');
  assert.ok(results.some((r) => r.type === 'project' && r.title === 'BAYAN AI'));
  assert.ok(results.some((r) => r.type === 'note'));
});

test('validateImportState validates nested entity arrays strictly and rejects malformed items', () => {
  const seed = createInitialSeedState();
  const okRes = validateImportState(seed);
  assert.equal(okRes.ok, true);

  const badRoot = validateImportState({ foo: 'bar' });
  assert.equal(badRoot.ok, false);

  const badTaskInsideArray = validateImportState({
    ...seed,
    tasks: [{ id: 'broken', status: 'invalid_status' }],
  });
  assert.equal(badTaskInsideArray.ok, false);

  const badCourseProgress = validateImportState({
    ...seed,
    courses: [{ ...seed.courses[0], progress: 999 }],
  });
  assert.equal(badCourseProgress.ok, false);
});

test('isSafeHttpUrl allows http/https and rejects javascript/data schemes', () => {
  assert.equal(isSafeHttpUrl('https://docs.python.org/3/'), true);
  assert.equal(isSafeHttpUrl('http://example.com'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHttpUrl('not a url'), false);
});

test('deleteProjectWithCleanup clears dangling references across tasks, notes, resources, focusSessions, skills, and roadmaps', () => {
  const seed = createInitialSeedState();
  const cleaned = deleteProjectWithCleanup(seed, 'proj-bayan');

  assert.equal(cleaned.projects.some((p) => p.id === 'proj-bayan'), false);
  assert.equal(cleaned.tasks.some((t) => t.projectId === 'proj-bayan'), false);
  assert.equal(cleaned.notes.some((n) => n.linkedProjectId === 'proj-bayan'), false);
  assert.equal(cleaned.resources.some((r) => r.linkedProjectId === 'proj-bayan'), false);
  assert.equal(cleaned.focusSessions.some((f) => f.projectId === 'proj-bayan'), false);
  assert.equal(
    cleaned.skills.some((s) => s.associatedProjectIds.includes('proj-bayan')),
    false
  );
  assert.equal(
    cleaned.learningPaths.some((lp) =>
      lp.stages.some((st) => st.modules.some((m) => m.linkedProjectId === 'proj-bayan'))
    ),
    false
  );
});

test('deleteHabitWithCleanup removes orphaned habitLogs and deleteTaskWithCleanup clears focusSession taskId', () => {
  const seed = createInitialSeedState();
  const afterHabitDelete = deleteHabitWithCleanup(seed, 'habit-ai-build');
  assert.equal(afterHabitDelete.habits.some((h) => h.id === 'habit-ai-build'), false);
  assert.equal(afterHabitDelete.habitLogs.some((l) => l.habitId === 'habit-ai-build'), false);

  const afterTaskDelete = deleteTaskWithCleanup(seed, 'task-1');
  assert.equal(afterTaskDelete.tasks.some((t) => t.id === 'task-1'), false);
  assert.equal(afterTaskDelete.focusSessions.some((f) => f.taskId === 'task-1'), false);
});
