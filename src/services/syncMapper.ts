import { createInitialSeedState } from '../data/seed';
import type {
  AIConversationMessage,
  AppState,
  Course,
  DailyReview,
  FocusSession,
  Goal,
  Habit,
  HabitLog,
  IdeaInboxItem,
  LearningPath,
  LearningSession,
  Note,
  Project,
  ProjectMilestone,
  ResourceItem,
  Skill,
  Task,
  UserProfile,
  UserSettings,
  WeeklyReview,
} from '../types/os';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string | undefined | null): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value.trim());
}

/**
 * Pure deterministic 128-bit hash formatted as RFC-4122 v5-like UUID.
 * Scoped by userId + tableScope + legacyId so two users migrating the same
 * initial seed IDs never collide on global Postgres primary keys.
 */
export function deterministicUuidFromKey(
  userId: string,
  tableScope: string,
  legacyId: string
): string {
  const input = `idris-os::${userId}::${tableScope}::${legacyId}`;
  // Four independent 32-bit FNV-1a lanes with distinct prime seeds -> 128 bits
  const seeds = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35];
  const lanes = new Uint32Array(4);
  for (let lane = 0; lane < 4; lane++) {
    let h = seeds[lane] ^ (lane * 0x27d4eb2f);
    for (let i = 0; i < input.length; i++) {
      h ^= input.charCodeAt(i) + ((i + 1) * (lane + 17));
      h = Math.imul(h, 0x01000193);
    }
    // Final avalanche mix
    h ^= h >>> 16;
    h = Math.imul(h, 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
    lanes[lane] = h >>> 0;
  }

  const bytes = new Uint8Array(16);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, lanes[0]);
  view.setUint32(4, lanes[1]);
  view.setUint32(8, lanes[2]);
  view.setUint32(12, lanes[3]);

  // RFC-4122 version 5 + variant 10xx
  bytes[6] = (bytes[6] & 0x0f) | 0x50;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function createEntityId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return deterministicUuidFromKey(
    'local',
    'entity',
    `${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

function toDateOnly(value: string | undefined | null, fallback?: string): string | null {
  const trimmed = (value || '').trim();
  if (!trimmed) return fallback ?? null;
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString().slice(0, 10);
  }
  return fallback ?? null;
}

function toIsoTimestamp(value: string | undefined | null, fallback?: string): string | null {
  const trimmed = (value || '').trim();
  if (!trimmed) return fallback ?? null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T00:00:00.000Z`;
  }
  const parsed = Date.parse(trimmed);
  if (!Number.isNaN(parsed)) {
    return new Date(parsed).toISOString();
  }
  return fallback ?? null;
}

function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.round(val)));
}

export interface ProfileRow {
  id: string;
  name: string;
  tagline: string;
  academic_background: string;
  creative_background: string;
  ambitions: string[];
  priorities: string[];
  created_at: string;
  updated_at: string;
}

export interface ProjectRow {
  id: string;
  user_id: string;
  name: string;
  category: string;
  status: Project['status'];
  priority: Project['priority'];
  vision: string;
  problem: string;
  objectives: string[];
  target_audience: string;
  next_milestone: string;
  deadline: string | null;
  notes: string;
  attachments: string[];
  blockers: string[];
  resources: Project['resources'];
  decisions: Project['decisions'];
  activity: Project['activity'];
  created_at: string;
  updated_at: string;
}

export interface ProjectMilestoneRow {
  id: string;
  user_id: string;
  project_id: string;
  title: string;
  due_date: string;
  completed: boolean;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface IdeaRow {
  id: string;
  user_id: string;
  title: string;
  description: string;
  category: string;
  promoted_to_project_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface GoalRow {
  id: string;
  user_id: string;
  title: string;
  timeframe: Goal['timeframe'];
  category: Goal['category'];
  target_value: number;
  current_value: number;
  unit: string;
  due_date: string;
  status: Goal['status'];
  created_at: string;
  updated_at: string;
}

export interface HabitRow {
  id: string;
  user_id: string;
  title: string;
  category: string;
  frequency: Habit['frequency'];
  custom_days: number[] | null;
  target_per_week: number;
  archived: boolean;
  created_at: string;
  updated_at: string;
}

export interface HabitLogRow {
  id: string;
  user_id: string;
  habit_id: string;
  log_date: string;
  status: HabitLog['status'];
  note: string | null;
  created_at: string;
}

export interface LearningPathRow {
  id: string;
  user_id: string;
  title: string;
  description: string;
  is_dedicated_ai_roadmap: boolean;
  prerequisite_skill_ids: string[];
  stages: LearningPath['stages'];
  created_at: string;
  updated_at: string;
}

export interface TaskRow {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  status: Task['status'];
  priority: Task['priority'];
  is_top_three: boolean;
  due_date: string | null;
  scheduled_date: string | null;
  estimated_minutes: number;
  project_id: string | null;
  learning_path_id: string | null;
  postponed_count: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface SkillRow {
  id: string;
  user_id: string;
  name: string;
  category: Skill['category'];
  current_proficiency: number;
  target_proficiency: number;
  status: Skill['status'];
  evidence_of_competence: string;
  associated_project_ids: string[];
  assessment_notes: string;
  created_at: string;
  updated_at: string;
}

export interface CourseRow {
  id: string;
  user_id: string;
  title: string;
  provider: string;
  url: string;
  start_date: string;
  completion_date: string | null;
  progress: number;
  certificate_ref: string | null;
  notes: string;
  practical_assignments: string[];
  linked_skill_ids: string[];
  created_at: string;
  updated_at: string;
}

export interface LearningSessionRow {
  id: string;
  user_id: string;
  session_date: string;
  subject: string;
  duration_minutes: number;
  what_was_learned: string;
  what_remains_unclear: string;
  next_action: string;
  learning_path_id: string | null;
  skill_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface NoteRow {
  id: string;
  user_id: string;
  title: string;
  content: string;
  folder: string;
  tags: string[];
  note_type: Note['type'];
  is_favorite: boolean;
  is_bookmarked: boolean;
  linked_project_id: string | null;
  linked_learning_path_id: string | null;
  linked_skill_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ResourceRow {
  id: string;
  user_id: string;
  title: string;
  url: string;
  category: string;
  notes: string;
  is_bookmarked: boolean;
  linked_skill_ids: string[];
  linked_project_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface FocusSessionRow {
  id: string;
  user_id: string;
  label: string;
  duration_minutes: number;
  session_type: FocusSession['type'];
  task_id: string | null;
  project_id: string | null;
  completed_at: string;
}

export interface DailyReviewRow {
  id: string;
  user_id: string;
  review_date: string;
  energy_level: number;
  productivity_rating: number;
  wins: string;
  reflection: string;
  created_at: string;
  updated_at: string;
}

export interface WeeklyReviewRow {
  id: string;
  user_id: string;
  week_start: string;
  accomplished: string;
  learned: string;
  postponed: string;
  distracted: string;
  stop_doing: string;
  next_week_priorities: [string, string, string];
  created_at: string;
  updated_at: string;
}

export interface AIConversationRow {
  id: string;
  user_id: string;
  mode: AIConversationMessage['mode'];
  role: AIConversationMessage['role'];
  content: string;
  provider: string | null;
  model: string | null;
  created_at: string;
}

export interface UserSettingsRow {
  user_id: string;
  theme: UserSettings['theme'];
  language: UserSettings['language'];
  focus_default_minutes: number;
  break_minutes: number;
  dashboard_widgets: UserSettings['dashboardWidgets'];
  ai_settings: UserSettings['aiSettings'];
  created_at: string;
  updated_at: string;
}

export interface SupabaseWorkspaceTables {
  profiles: ProfileRow[];
  user_settings: UserSettingsRow[];
  projects: ProjectRow[];
  project_milestones: ProjectMilestoneRow[];
  ideas: IdeaRow[];
  goals: GoalRow[];
  habits: HabitRow[];
  habit_logs: HabitLogRow[];
  learning_paths: LearningPathRow[];
  tasks: TaskRow[];
  skills: SkillRow[];
  courses: CourseRow[];
  learning_sessions: LearningSessionRow[];
  notes: NoteRow[];
  resources: ResourceRow[];
  focus_sessions: FocusSessionRow[];
  daily_reviews: DailyReviewRow[];
  weekly_reviews: WeeklyReviewRow[];
  ai_conversations: AIConversationRow[];
}

export type SupabaseTableName = keyof SupabaseWorkspaceTables;

export const ALL_SUPABASE_TABLES: SupabaseTableName[] = [
  'profiles',
  'user_settings',
  'projects',
  'project_milestones',
  'ideas',
  'goals',
  'habits',
  'habit_logs',
  'learning_paths',
  'tasks',
  'skills',
  'courses',
  'learning_sessions',
  'notes',
  'resources',
  'focus_sessions',
  'daily_reviews',
  'weekly_reviews',
  'ai_conversations',
];

/**
 * Normalizes all entity IDs and foreign keys in an AppState into valid RFC-4122 UUIDs
 * deterministically mapped for a given Supabase userId. Also deduplicates composite
 * natural keys (habitLogs, dailyReviews, weeklyReviews) to prevent batch upsert collisions.
 */
export function normalizeStateIdsToUuids(state: AppState, userId: string): AppState {
  const resolveId = (scope: string, rawId: string | undefined): string | undefined => {
    if (!rawId) return undefined;
    return isValidUuid(rawId) ? rawId : deterministicUuidFromKey(userId, scope, rawId);
  };

  const projectIdMap = new Map<string, string>();
  for (const p of state.projects) {
    projectIdMap.set(p.id, resolveId('projects', p.id)!);
  }

  const skillIdMap = new Map<string, string>();
  for (const s of state.skills) {
    skillIdMap.set(s.id, resolveId('skills', s.id)!);
  }

  const learningPathIdMap = new Map<string, string>();
  for (const lp of state.learningPaths) {
    learningPathIdMap.set(lp.id, resolveId('learning_paths', lp.id)!);
  }

  const habitIdMap = new Map<string, string>();
  for (const h of state.habits) {
    habitIdMap.set(h.id, resolveId('habits', h.id)!);
  }

  const taskIdMap = new Map<string, string>();
  for (const t of state.tasks) {
    taskIdMap.set(t.id, resolveId('tasks', t.id)!);
  }

  const projects: Project[] = state.projects.map((p) => {
    const nextProjectId = projectIdMap.get(p.id)!;
    return {
      ...p,
      id: nextProjectId,
      milestones: p.milestones.map((m) => ({
        ...m,
        id: resolveId(`project_milestones:${nextProjectId}`, m.id)!,
      })),
    };
  });

  const validProjectIds = new Set(projects.map((p) => p.id));

  const skills: Skill[] = state.skills.map((s) => ({
    ...s,
    id: skillIdMap.get(s.id)!,
    associatedProjectIds: Array.from(
      new Set(
        s.associatedProjectIds
          .map((pid) => projectIdMap.get(pid) || (isValidUuid(pid) ? pid : undefined))
          .filter((pid): pid is string => Boolean(pid && validProjectIds.has(pid)))
      )
    ),
  }));
  const validSkillIds = new Set(skills.map((s) => s.id));

  const learningPaths: LearningPath[] = state.learningPaths.map((lp) => ({
    ...lp,
    id: learningPathIdMap.get(lp.id)!,
    prerequisiteSkillIds: Array.from(
      new Set(
        lp.prerequisiteSkillIds
          .map((sid) => skillIdMap.get(sid) || (isValidUuid(sid) ? sid : undefined))
          .filter((sid): sid is string => Boolean(sid && validSkillIds.has(sid)))
      )
    ),
    stages: lp.stages.map((st) => ({
      ...st,
      modules: st.modules.map((mod) => ({
        ...mod,
        linkedProjectId: mod.linkedProjectId
          ? projectIdMap.get(mod.linkedProjectId) ||
            (validProjectIds.has(mod.linkedProjectId) ? mod.linkedProjectId : undefined)
          : undefined,
      })),
    })),
  }));
  const validLearningPathIds = new Set(learningPaths.map((lp) => lp.id));

  const habits: Habit[] = state.habits.map((h) => ({
    ...h,
    id: habitIdMap.get(h.id)!,
  }));
  const validHabitIds = new Set(habits.map((h) => h.id));

  // Deduplicate habitLogs by (habitId, date)
  const habitLogDedup = new Map<string, HabitLog>();
  for (const log of state.habitLogs) {
    const mappedHabitId = habitIdMap.get(log.habitId);
    if (!mappedHabitId || !validHabitIds.has(mappedHabitId)) continue;
    const key = `${mappedHabitId}::${log.date}`;
    const existing = habitLogDedup.get(key);
    if (!existing || log.createdAt >= existing.createdAt) {
      habitLogDedup.set(key, {
        ...log,
        id: resolveId('habit_logs', `${mappedHabitId}:${log.date}`)!,
        habitId: mappedHabitId,
      });
    }
  }

  const tasks: Task[] = state.tasks.map((t) => {
    const mappedProj = t.projectId ? projectIdMap.get(t.projectId) : undefined;
    const mappedPath = t.learningPathId ? learningPathIdMap.get(t.learningPathId) : undefined;
    return {
      ...t,
      id: taskIdMap.get(t.id)!,
      projectId: mappedProj && validProjectIds.has(mappedProj) ? mappedProj : undefined,
      learningPathId: mappedPath && validLearningPathIds.has(mappedPath) ? mappedPath : undefined,
    };
  });
  const validTaskIds = new Set(tasks.map((t) => t.id));

  const ideas: IdeaInboxItem[] = state.ideas.map((idea) => {
    const mappedProj = idea.promotedToProjectId
      ? projectIdMap.get(idea.promotedToProjectId)
      : undefined;
    return {
      ...idea,
      id: resolveId('ideas', idea.id)!,
      promotedToProjectId: mappedProj && validProjectIds.has(mappedProj) ? mappedProj : undefined,
    };
  });

  const goals: Goal[] = state.goals.map((g) => ({
    ...g,
    id: resolveId('goals', g.id)!,
  }));

  const courses: Course[] = state.courses.map((c) => ({
    ...c,
    id: resolveId('courses', c.id)!,
    linkedSkillIds: Array.from(
      new Set(
        c.linkedSkillIds
          .map((sid) => skillIdMap.get(sid))
          .filter((sid): sid is string => Boolean(sid && validSkillIds.has(sid)))
      )
    ),
  }));

  const learningSessions: LearningSession[] = state.learningSessions.map((ls) => {
    const mappedPath = ls.learningPathId ? learningPathIdMap.get(ls.learningPathId) : undefined;
    const mappedSkill = ls.skillId ? skillIdMap.get(ls.skillId) : undefined;
    return {
      ...ls,
      id: resolveId('learning_sessions', ls.id)!,
      learningPathId: mappedPath && validLearningPathIds.has(mappedPath) ? mappedPath : undefined,
      skillId: mappedSkill && validSkillIds.has(mappedSkill) ? mappedSkill : undefined,
    };
  });

  const notes: Note[] = state.notes.map((n) => {
    const mappedProj = n.linkedProjectId ? projectIdMap.get(n.linkedProjectId) : undefined;
    const mappedPath = n.linkedLearningPathId
      ? learningPathIdMap.get(n.linkedLearningPathId)
      : undefined;
    const mappedSkill = n.linkedSkillId ? skillIdMap.get(n.linkedSkillId) : undefined;
    return {
      ...n,
      id: resolveId('notes', n.id)!,
      linkedProjectId: mappedProj && validProjectIds.has(mappedProj) ? mappedProj : undefined,
      linkedLearningPathId:
        mappedPath && validLearningPathIds.has(mappedPath) ? mappedPath : undefined,
      linkedSkillId: mappedSkill && validSkillIds.has(mappedSkill) ? mappedSkill : undefined,
    };
  });

  const resources: ResourceItem[] = state.resources.map((r) => {
    const mappedProj = r.linkedProjectId ? projectIdMap.get(r.linkedProjectId) : undefined;
    return {
      ...r,
      id: resolveId('resources', r.id)!,
      linkedProjectId: mappedProj && validProjectIds.has(mappedProj) ? mappedProj : undefined,
      linkedSkillIds: Array.from(
        new Set(
          r.linkedSkillIds
            .map((sid) => skillIdMap.get(sid))
            .filter((sid): sid is string => Boolean(sid && validSkillIds.has(sid)))
        )
      ),
    };
  });

  const focusSessions: FocusSession[] = state.focusSessions.map((fs) => {
    const mappedTask = fs.taskId ? taskIdMap.get(fs.taskId) : undefined;
    const mappedProj = fs.projectId ? projectIdMap.get(fs.projectId) : undefined;
    return {
      ...fs,
      id: resolveId('focus_sessions', fs.id)!,
      taskId: mappedTask && validTaskIds.has(mappedTask) ? mappedTask : undefined,
      projectId: mappedProj && validProjectIds.has(mappedProj) ? mappedProj : undefined,
    };
  });

  // Deduplicate dailyReviews by date
  const dailyReviewDedup = new Map<string, DailyReview>();
  for (const dr of state.dailyReviews) {
    const existing = dailyReviewDedup.get(dr.date);
    if (!existing || dr.updatedAt >= existing.updatedAt) {
      dailyReviewDedup.set(dr.date, {
        ...dr,
        id: resolveId('daily_reviews', dr.date)!,
      });
    }
  }

  // Deduplicate weeklyReviews by weekStart
  const weeklyReviewDedup = new Map<string, WeeklyReview>();
  for (const wr of state.weeklyReviews) {
    const existing = weeklyReviewDedup.get(wr.weekStart);
    if (!existing || wr.updatedAt >= existing.updatedAt) {
      weeklyReviewDedup.set(wr.weekStart, {
        ...wr,
        id: resolveId('weekly_reviews', wr.weekStart)!,
      });
    }
  }

  const aiMessages: AIConversationMessage[] = state.aiMessages.map((msg) => ({
    ...msg,
    id: resolveId('ai_conversations', msg.id)!,
  }));

  return {
    ...state,
    profile: {
      ...state.profile,
      id: userId,
    },
    projects,
    ideas,
    goals,
    habits,
    habitLogs: Array.from(habitLogDedup.values()),
    learningPaths,
    tasks,
    skills,
    courses,
    learningSessions,
    notes,
    resources,
    focusSessions,
    dailyReviews: Array.from(dailyReviewDedup.values()),
    weeklyReviews: Array.from(weeklyReviewDedup.values()),
    aiMessages,
  };
}

export function appStateToSupabaseRows(
  rawState: AppState,
  userId: string
): SupabaseWorkspaceTables {
  const state = normalizeStateIdsToUuids(rawState, userId);
  const nowIso = new Date().toISOString();
  const todayStr = nowIso.slice(0, 10);

  const profiles: ProfileRow[] = [
    {
      id: userId,
      name: state.profile.name.trim() || 'Idris',
      tagline: state.profile.tagline,
      academic_background: state.profile.academicBackground,
      creative_background: state.profile.creativeBackground,
      ambitions: state.profile.ambitions,
      priorities: state.profile.priorities,
      created_at: toIsoTimestamp(state.profile.updatedAt, nowIso)!,
      updated_at: toIsoTimestamp(state.profile.updatedAt, nowIso)!,
    },
  ];

  const user_settings: UserSettingsRow[] = [
    {
      user_id: userId,
      theme: state.settings.theme,
      language: state.settings.language,
      focus_default_minutes: clampInt(state.settings.focusDefaultMinutes, 5, 120),
      break_minutes: clampInt(state.settings.breakMinutes, 1, 60),
      dashboard_widgets: state.settings.dashboardWidgets,
      ai_settings: state.settings.aiSettings,
      created_at: nowIso,
      updated_at: toIsoTimestamp(state.updatedAt, nowIso)!,
    },
  ];

  const projects: ProjectRow[] = state.projects.map((p) => ({
    id: p.id,
    user_id: userId,
    name: p.name,
    category: p.category,
    status: p.status,
    priority: p.priority,
    vision: p.vision,
    problem: p.problem,
    objectives: p.objectives,
    target_audience: p.targetAudience,
    next_milestone: p.nextMilestone,
    deadline: toDateOnly(p.deadline),
    notes: p.notes,
    attachments: p.attachments,
    blockers: p.blockers,
    resources: p.resources,
    decisions: p.decisions,
    activity: p.activity,
    created_at: toIsoTimestamp(p.createdAt, nowIso)!,
    updated_at: toIsoTimestamp(p.updatedAt, nowIso)!,
  }));

  const project_milestones: ProjectMilestoneRow[] = state.projects.flatMap((p) =>
    p.milestones.map((m) => ({
      id: m.id,
      user_id: userId,
      project_id: p.id,
      title: m.title,
      due_date: toDateOnly(m.dueDate, toDateOnly(p.deadline, todayStr)!)!,
      completed: Boolean(m.completed),
      completed_at: m.completed ? toIsoTimestamp(m.completedAt) : null,
      created_at: toIsoTimestamp(p.createdAt, nowIso)!,
      updated_at: toIsoTimestamp(p.updatedAt, nowIso)!,
    }))
  );

  const ideas: IdeaRow[] = state.ideas.map((i) => ({
    id: i.id,
    user_id: userId,
    title: i.title,
    description: i.description,
    category: i.category || 'General',
    promoted_to_project_id: i.promotedToProjectId || null,
    created_at: toIsoTimestamp(i.createdAt, nowIso)!,
    updated_at: toIsoTimestamp(i.createdAt, nowIso)!,
  }));

  const goals: GoalRow[] = state.goals.map((g) => ({
    id: g.id,
    user_id: userId,
    title: g.title,
    timeframe: g.timeframe,
    category: g.category,
    target_value: Math.max(1, Number(g.targetValue) || 1),
    current_value: Math.max(0, Number(g.currentValue) || 0),
    unit: g.unit || 'units',
    due_date: toDateOnly(g.dueDate, todayStr)!,
    status: g.status,
    created_at: toIsoTimestamp(g.createdAt, nowIso)!,
    updated_at: toIsoTimestamp(g.updatedAt, nowIso)!,
  }));

  const habits: HabitRow[] = state.habits.map((h) => ({
    id: h.id,
    user_id: userId,
    title: h.title,
    category: h.category,
    frequency: h.frequency,
    custom_days: h.customDays && h.customDays.length > 0 ? h.customDays : null,
    target_per_week: clampInt(h.targetPerWeek, 1, 7),
    archived: Boolean(h.archived),
    created_at: toIsoTimestamp(h.createdAt, nowIso)!,
    updated_at: toIsoTimestamp(h.createdAt, nowIso)!,
  }));

  const habit_logs: HabitLogRow[] = state.habitLogs.map((l) => ({
    id: l.id,
    user_id: userId,
    habit_id: l.habitId,
    log_date: toDateOnly(l.date, todayStr)!,
    status: l.status,
    note: l.note ?? null,
    created_at: toIsoTimestamp(l.createdAt, nowIso)!,
  }));

  const learning_paths: LearningPathRow[] = state.learningPaths.map((lp) => ({
    id: lp.id,
    user_id: userId,
    title: lp.title,
    description: lp.description,
    is_dedicated_ai_roadmap: Boolean(lp.isDedicatedAiRoadmap),
    prerequisite_skill_ids: lp.prerequisiteSkillIds,
    stages: lp.stages,
    created_at: toIsoTimestamp(lp.createdAt, nowIso)!,
    updated_at: toIsoTimestamp(lp.updatedAt, nowIso)!,
  }));

  const tasks: TaskRow[] = state.tasks.map((t) => ({
    id: t.id,
    user_id: userId,
    title: t.title,
    description: t.description ?? null,
    status: t.status,
    priority: t.priority,
    is_top_three: Boolean(t.isTopThree),
    due_date: toDateOnly(t.dueDate),
    scheduled_date: toDateOnly(t.scheduledDate),
    estimated_minutes: Math.max(1, Math.round(t.estimatedMinutes || 30)),
    project_id: t.projectId ?? null,
    learning_path_id: t.learningPathId ?? null,
    postponed_count: Math.max(0, Math.round(t.postponedCount || 0)),
    completed_at: toIsoTimestamp(t.completedAt),
    created_at: toIsoTimestamp(t.createdAt, nowIso)!,
    updated_at: toIsoTimestamp(t.updatedAt, nowIso)!,
  }));

  const skills: SkillRow[] = state.skills.map((s) => ({
    id: s.id,
    user_id: userId,
    name: s.name,
    category: s.category,
    current_proficiency: clampInt(s.currentProficiency, 0, 5),
    target_proficiency: clampInt(s.targetProficiency, 1, 5),
    status: s.status,
    evidence_of_competence: s.evidenceOfCompetence,
    associated_project_ids: s.associatedProjectIds,
    assessment_notes: s.assessmentNotes,
    created_at: toIsoTimestamp(s.updatedAt, nowIso)!,
    updated_at: toIsoTimestamp(s.updatedAt, nowIso)!,
  }));

  const courses: CourseRow[] = state.courses.map((c) => ({
    id: c.id,
    user_id: userId,
    title: c.title,
    provider: c.provider,
    url: c.url,
    start_date: toDateOnly(c.startDate, todayStr)!,
    completion_date: toDateOnly(c.completionDate),
    progress: clampInt(c.progress, 0, 100),
    certificate_ref: c.certificateRef ?? null,
    notes: c.notes,
    practical_assignments: c.practicalAssignments,
    linked_skill_ids: c.linkedSkillIds,
    created_at: nowIso,
    updated_at: nowIso,
  }));

  const learning_sessions: LearningSessionRow[] = state.learningSessions.map((ls) => ({
    id: ls.id,
    user_id: userId,
    session_date: toDateOnly(ls.date, todayStr)!,
    subject: ls.subject,
    duration_minutes: Math.max(1, Math.round(ls.durationMinutes || 15)),
    what_was_learned: ls.whatWasLearned,
    what_remains_unclear: ls.whatRemainsUnclear,
    next_action: ls.nextAction,
    learning_path_id: ls.learningPathId ?? null,
    skill_id: ls.skillId ?? null,
    created_at: toIsoTimestamp(ls.createdAt, nowIso)!,
    updated_at: toIsoTimestamp(ls.createdAt, nowIso)!,
  }));

  const notes: NoteRow[] = state.notes.map((n) => ({
    id: n.id,
    user_id: userId,
    title: n.title,
    content: n.content,
    folder: n.folder || 'Inbox',
    tags: n.tags,
    note_type: n.type,
    is_favorite: Boolean(n.isFavorite),
    is_bookmarked: Boolean(n.isBookmarked),
    linked_project_id: n.linkedProjectId ?? null,
    linked_learning_path_id: n.linkedLearningPathId ?? null,
    linked_skill_id: n.linkedSkillId ?? null,
    created_at: toIsoTimestamp(n.createdAt, nowIso)!,
    updated_at: toIsoTimestamp(n.updatedAt, nowIso)!,
  }));

  const resources: ResourceRow[] = state.resources.map((r) => ({
    id: r.id,
    user_id: userId,
    title: r.title,
    url: r.url,
    category: r.category,
    notes: r.notes,
    is_bookmarked: Boolean(r.isBookmarked),
    linked_skill_ids: r.linkedSkillIds,
    linked_project_id: r.linkedProjectId ?? null,
    created_at: toIsoTimestamp(r.createdAt, nowIso)!,
    updated_at: toIsoTimestamp(r.createdAt, nowIso)!,
  }));

  const focus_sessions: FocusSessionRow[] = state.focusSessions.map((fs) => ({
    id: fs.id,
    user_id: userId,
    label: fs.label,
    duration_minutes: Math.max(1, Math.round(fs.durationMinutes || 1)),
    session_type: fs.type,
    task_id: fs.taskId ?? null,
    project_id: fs.projectId ?? null,
    completed_at: toIsoTimestamp(fs.completedAt, nowIso)!,
  }));

  const daily_reviews: DailyReviewRow[] = state.dailyReviews.map((dr) => ({
    id: dr.id,
    user_id: userId,
    review_date: toDateOnly(dr.date, todayStr)!,
    energy_level: clampInt(dr.energyLevel, 1, 5),
    productivity_rating: clampInt(dr.productivityRating, 1, 5),
    wins: dr.wins,
    reflection: dr.reflection,
    created_at: toIsoTimestamp(dr.updatedAt, nowIso)!,
    updated_at: toIsoTimestamp(dr.updatedAt, nowIso)!,
  }));

  const weekly_reviews: WeeklyReviewRow[] = state.weeklyReviews.map((wr) => ({
    id: wr.id,
    user_id: userId,
    week_start: toDateOnly(wr.weekStart, todayStr)!,
    accomplished: wr.accomplished,
    learned: wr.learned,
    postponed: wr.postponed,
    distracted: wr.distracted,
    stop_doing: wr.stopDoing,
    next_week_priorities: wr.nextWeekPriorities,
    created_at: toIsoTimestamp(wr.updatedAt, nowIso)!,
    updated_at: toIsoTimestamp(wr.updatedAt, nowIso)!,
  }));

  const ai_conversations: AIConversationRow[] = state.aiMessages.map((msg) => ({
    id: msg.id,
    user_id: userId,
    mode: msg.mode,
    role: msg.role,
    content: msg.content,
    provider: msg.provider ?? null,
    model: msg.model ?? null,
    created_at: toIsoTimestamp(msg.timestamp, nowIso)!,
  }));

  return {
    profiles,
    user_settings,
    projects,
    project_milestones,
    ideas,
    goals,
    habits,
    habit_logs,
    learning_paths,
    tasks,
    skills,
    courses,
    learning_sessions,
    notes,
    resources,
    focus_sessions,
    daily_reviews,
    weekly_reviews,
    ai_conversations,
  };
}

export function supabaseRowsToAppState(
  tables: Partial<SupabaseWorkspaceTables>,
  userId: string
): AppState {
  const seed = createInitialSeedState();
  const nowIso = new Date().toISOString();

  const profileRow = tables.profiles?.[0];
  const profile: UserProfile = profileRow
    ? {
        id: profileRow.id,
        name: profileRow.name || 'Idris',
        tagline: profileRow.tagline || seed.profile.tagline,
        academicBackground: profileRow.academic_background || '',
        creativeBackground: profileRow.creative_background || '',
        ambitions: Array.isArray(profileRow.ambitions) ? profileRow.ambitions : [],
        priorities: Array.isArray(profileRow.priorities) ? profileRow.priorities : [],
        updatedAt: profileRow.updated_at || nowIso,
      }
    : { ...seed.profile, id: userId };

  const settingsRow = tables.user_settings?.[0];
  const settings: UserSettings = settingsRow
    ? {
        theme: settingsRow.theme === 'dark' ? 'dark' : 'light',
        language: settingsRow.language === 'ar' ? 'ar' : 'en',
        focusDefaultMinutes: settingsRow.focus_default_minutes || 25,
        breakMinutes: settingsRow.break_minutes || 5,
        dashboardWidgets:
          Array.isArray(settingsRow.dashboard_widgets) && settingsRow.dashboard_widgets.length > 0
            ? settingsRow.dashboard_widgets
            : seed.settings.dashboardWidgets,
        aiSettings: settingsRow.ai_settings?.provider
          ? settingsRow.ai_settings
          : seed.settings.aiSettings,
      }
    : seed.settings;

  const milestonesByProject = new Map<string, ProjectMilestone[]>();
  for (const m of tables.project_milestones || []) {
    const arr = milestonesByProject.get(m.project_id) || [];
    arr.push({
      id: m.id,
      title: m.title,
      dueDate: m.due_date,
      completed: Boolean(m.completed),
      ...(m.completed_at ? { completedAt: m.completed_at } : {}),
    });
    milestonesByProject.set(m.project_id, arr);
  }

  const projects: Project[] = (tables.projects || []).map((p) => {
    const ms = (milestonesByProject.get(p.id) || []).sort((a, b) =>
      a.dueDate.localeCompare(b.dueDate)
    );
    return {
      id: p.id,
      name: p.name,
      category: p.category,
      status: p.status,
      priority: p.priority,
      vision: p.vision || '',
      problem: p.problem || '',
      objectives: Array.isArray(p.objectives) ? p.objectives : [],
      targetAudience: p.target_audience || '',
      nextMilestone: p.next_milestone || '',
      ...(p.deadline ? { deadline: p.deadline } : {}),
      notes: p.notes || '',
      attachments: Array.isArray(p.attachments) ? p.attachments : [],
      blockers: Array.isArray(p.blockers) ? p.blockers : [],
      milestones: ms,
      resources: Array.isArray(p.resources) ? p.resources : [],
      decisions: Array.isArray(p.decisions) ? p.decisions : [],
      activity: Array.isArray(p.activity) ? p.activity : [],
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    };
  });

  const ideas: IdeaInboxItem[] = (tables.ideas || []).map((i) => ({
    id: i.id,
    title: i.title,
    description: i.description || '',
    category: i.category || 'General',
    createdAt: i.created_at,
    ...(i.promoted_to_project_id ? { promotedToProjectId: i.promoted_to_project_id } : {}),
  }));

  const goals: Goal[] = (tables.goals || []).map((g) => ({
    id: g.id,
    title: g.title,
    timeframe: g.timeframe,
    category: g.category,
    targetValue: Number(g.target_value),
    currentValue: Number(g.current_value),
    unit: g.unit,
    dueDate: g.due_date,
    status: g.status,
    createdAt: g.created_at,
    updatedAt: g.updated_at,
  }));

  const habits: Habit[] = (tables.habits || []).map((h) => ({
    id: h.id,
    title: h.title,
    category: h.category,
    frequency: h.frequency,
    ...(Array.isArray(h.custom_days) ? { customDays: h.custom_days } : {}),
    targetPerWeek: h.target_per_week,
    archived: Boolean(h.archived),
    createdAt: h.created_at,
  }));

  const habitLogs: HabitLog[] = (tables.habit_logs || []).map((l) => ({
    id: l.id,
    habitId: l.habit_id,
    date: l.log_date,
    status: l.status,
    ...(l.note ? { note: l.note } : {}),
    createdAt: l.created_at,
  }));

  const learningPaths: LearningPath[] = (tables.learning_paths || []).map((lp) => ({
    id: lp.id,
    title: lp.title,
    description: lp.description || '',
    isDedicatedAiRoadmap: Boolean(lp.is_dedicated_ai_roadmap),
    prerequisiteSkillIds: Array.isArray(lp.prerequisite_skill_ids) ? lp.prerequisite_skill_ids : [],
    stages: Array.isArray(lp.stages) ? lp.stages : [],
    createdAt: lp.created_at,
    updatedAt: lp.updated_at,
  }));

  const tasks: Task[] = (tables.tasks || []).map((t) => ({
    id: t.id,
    title: t.title,
    ...(t.description ? { description: t.description } : {}),
    status: t.status,
    priority: t.priority,
    isTopThree: Boolean(t.is_top_three),
    ...(t.due_date ? { dueDate: t.due_date } : {}),
    ...(t.scheduled_date ? { scheduledDate: t.scheduled_date } : {}),
    estimatedMinutes: t.estimated_minutes,
    ...(t.project_id ? { projectId: t.project_id } : {}),
    ...(t.learning_path_id ? { learningPathId: t.learning_path_id } : {}),
    postponedCount: t.postponed_count || 0,
    ...(t.completed_at ? { completedAt: t.completed_at } : {}),
    createdAt: t.created_at,
    updatedAt: t.updated_at,
  }));

  const skills: Skill[] = (tables.skills || []).map((s) => ({
    id: s.id,
    name: s.name,
    category: s.category,
    currentProficiency: s.current_proficiency,
    targetProficiency: s.target_proficiency,
    status: s.status,
    evidenceOfCompetence: s.evidence_of_competence || '',
    associatedProjectIds: Array.isArray(s.associated_project_ids) ? s.associated_project_ids : [],
    assessmentNotes: s.assessment_notes || '',
    updatedAt: s.updated_at,
  }));

  const courses: Course[] = (tables.courses || []).map((c) => ({
    id: c.id,
    title: c.title,
    provider: c.provider,
    url: c.url || '',
    startDate: c.start_date,
    ...(c.completion_date ? { completionDate: c.completion_date } : {}),
    progress: c.progress,
    ...(c.certificate_ref ? { certificateRef: c.certificate_ref } : {}),
    notes: c.notes || '',
    practicalAssignments: Array.isArray(c.practical_assignments) ? c.practical_assignments : [],
    linkedSkillIds: Array.isArray(c.linked_skill_ids) ? c.linked_skill_ids : [],
  }));

  const learningSessions: LearningSession[] = (tables.learning_sessions || []).map((ls) => ({
    id: ls.id,
    date: ls.session_date,
    subject: ls.subject,
    durationMinutes: ls.duration_minutes,
    whatWasLearned: ls.what_was_learned || '',
    whatRemainsUnclear: ls.what_remains_unclear || '',
    nextAction: ls.next_action || '',
    ...(ls.learning_path_id ? { learningPathId: ls.learning_path_id } : {}),
    ...(ls.skill_id ? { skillId: ls.skill_id } : {}),
    createdAt: ls.created_at,
  }));

  const notes: Note[] = (tables.notes || []).map((n) => ({
    id: n.id,
    title: n.title,
    content: n.content || '',
    folder: n.folder || 'Inbox',
    tags: Array.isArray(n.tags) ? n.tags : [],
    type: n.note_type,
    isFavorite: Boolean(n.is_favorite),
    isBookmarked: Boolean(n.is_bookmarked),
    ...(n.linked_project_id ? { linkedProjectId: n.linked_project_id } : {}),
    ...(n.linked_learning_path_id ? { linkedLearningPathId: n.linked_learning_path_id } : {}),
    ...(n.linked_skill_id ? { linkedSkillId: n.linked_skill_id } : {}),
    createdAt: n.created_at,
    updatedAt: n.updated_at,
  }));

  const resources: ResourceItem[] = (tables.resources || []).map((r) => ({
    id: r.id,
    title: r.title,
    url: r.url,
    category: r.category,
    notes: r.notes || '',
    isBookmarked: Boolean(r.is_bookmarked),
    linkedSkillIds: Array.isArray(r.linked_skill_ids) ? r.linked_skill_ids : [],
    ...(r.linked_project_id ? { linkedProjectId: r.linked_project_id } : {}),
    createdAt: r.created_at,
  }));

  const focusSessions: FocusSession[] = (tables.focus_sessions || []).map((fs) => ({
    id: fs.id,
    label: fs.label,
    durationMinutes: fs.duration_minutes,
    type: fs.session_type,
    ...(fs.task_id ? { taskId: fs.task_id } : {}),
    ...(fs.project_id ? { projectId: fs.project_id } : {}),
    completedAt: fs.completed_at,
  }));

  const dailyReviews: DailyReview[] = (tables.daily_reviews || []).map((dr) => ({
    id: dr.id,
    date: dr.review_date,
    energyLevel: dr.energy_level,
    productivityRating: dr.productivity_rating,
    wins: dr.wins || '',
    reflection: dr.reflection || '',
    updatedAt: dr.updated_at,
  }));

  const weeklyReviews: WeeklyReview[] = (tables.weekly_reviews || []).map((wr) => {
    const prio = Array.isArray(wr.next_week_priorities) ? wr.next_week_priorities : ['', '', ''];
    return {
      id: wr.id,
      weekStart: wr.week_start,
      accomplished: wr.accomplished || '',
      learned: wr.learned || '',
      postponed: wr.postponed || '',
      distracted: wr.distracted || '',
      stopDoing: wr.stop_doing || '',
      nextWeekPriorities: [prio[0] || '', prio[1] || '', prio[2] || ''],
      updatedAt: wr.updated_at,
    };
  });

  const aiMessages: AIConversationMessage[] = (tables.ai_conversations || []).map((m) => ({
    id: m.id,
    role: m.role,
    mode: m.mode,
    content: m.content,
    timestamp: m.created_at,
    ...(m.provider ? { provider: m.provider } : {}),
    ...(m.model ? { model: m.model } : {}),
  }));

  return {
    schemaVersion: 1,
    updatedAt: settingsRow?.updated_at || profileRow?.updated_at || nowIso,
    profile,
    goals,
    habits,
    habitLogs,
    tasks,
    projects,
    ideas,
    learningPaths,
    skills,
    courses,
    learningSessions,
    notes,
    resources,
    focusSessions,
    dailyReviews,
    weeklyReviews,
    aiMessages,
    settings,
  };
}

export interface TableSyncOperation<T extends SupabaseTableName = SupabaseTableName> {
  table: T;
  upserts: SupabaseWorkspaceTables[T];
  deleteIds: string[];
}

export interface WorkspaceSyncPlan {
  hasChanges: boolean;
  upserts: Partial<SupabaseWorkspaceTables>;
  deletes: Partial<Record<SupabaseTableName, string[]>>;
}

function stableRowSignature(row: Record<string, unknown>, ignoreKeys: string[] = []): string {
  const clone: Record<string, unknown> = {};
  for (const key of Object.keys(row).sort()) {
    if (ignoreKeys.includes(key)) continue;
    clone[key] = row[key];
  }
  return JSON.stringify(clone);
}

/**
 * Computes minimal idempotent upsert & delete batches across all 19 tables.
 * Ignores volatile `created_at` timestamps on settings/courses when content is unchanged
 * to avoid unnecessary cloud writes.
 */
export function computeWorkspaceSyncPlan(
  userId: string,
  prevSyncedState: AppState | null,
  nextState: AppState
): WorkspaceSyncPlan {
  const nextTables = appStateToSupabaseRows(nextState, userId);

  if (!prevSyncedState) {
    const upserts: Partial<SupabaseWorkspaceTables> = {};
    let hasChanges = false;
    for (const table of ALL_SUPABASE_TABLES) {
      if (nextTables[table].length > 0) {
        (upserts as Record<string, unknown>)[table] = nextTables[table];
        hasChanges = true;
      }
    }
    return { hasChanges, upserts, deletes: {} };
  }

  const prevTables = appStateToSupabaseRows(prevSyncedState, userId);
  const upserts: Partial<SupabaseWorkspaceTables> = {};
  const deletes: Partial<Record<SupabaseTableName, string[]>> = {};
  let hasChanges = false;

  for (const table of ALL_SUPABASE_TABLES) {
    const prevRows = prevTables[table] as unknown as Array<Record<string, unknown>>;
    const nextRows = nextTables[table] as unknown as Array<Record<string, unknown>>;

    const pkField = table === 'user_settings' ? 'user_id' : 'id';
    const ignoreKeys = table === 'user_settings' || table === 'courses' ? ['created_at', 'updated_at'] : [];

    const prevMap = new Map<string, string>();
    for (const row of prevRows) {
      prevMap.set(String(row[pkField]), stableRowSignature(row, ignoreKeys));
    }

    const changedRows: Array<Record<string, unknown>> = [];
    const nextIds = new Set<string>();
    for (const row of nextRows) {
      const idVal = String(row[pkField]);
      nextIds.add(idVal);
      const nextSig = stableRowSignature(row, ignoreKeys);
      if (prevMap.get(idVal) !== nextSig) {
        changedRows.push(row);
      }
    }

    if (changedRows.length > 0) {
      (upserts as Record<string, unknown>)[table] = changedRows;
      hasChanges = true;
    }

    // Profiles and user_settings are 1:1 with user and are never deleted during sync
    if (table !== 'profiles' && table !== 'user_settings') {
      const removedIds: string[] = [];
      for (const idVal of prevMap.keys()) {
        if (!nextIds.has(idVal)) {
          removedIds.push(idVal);
        }
      }
      if (removedIds.length > 0) {
        deletes[table] = removedIds;
        hasChanges = true;
      }
    }
  }

  return { hasChanges, upserts, deletes };
}

export function countWorkspaceEntities(state: AppState): number {
  return (
    state.goals.length +
    state.habits.length +
    state.habitLogs.length +
    state.tasks.length +
    state.projects.length +
    state.ideas.length +
    state.learningPaths.length +
    state.skills.length +
    state.courses.length +
    state.learningSessions.length +
    state.notes.length +
    state.resources.length +
    state.focusSessions.length +
    state.dailyReviews.length +
    state.weeklyReviews.length +
    state.aiMessages.length
  );
}

/**
 * Determines whether remote Supabase tables contain actual user workspace records.
 * An auto-provisioned skeleton `profiles` row created by the `handle_new_user` Auth trigger
 * alone does NOT count as existing cloud workspace data unless the user added profile details.
 */
export function hasExistingCloudWorkspaceData(
  tables: Partial<SupabaseWorkspaceTables>
): boolean {
  const hasDomainRecords =
    (tables.projects?.length || 0) > 0 ||
    (tables.project_milestones?.length || 0) > 0 ||
    (tables.ideas?.length || 0) > 0 ||
    (tables.goals?.length || 0) > 0 ||
    (tables.habits?.length || 0) > 0 ||
    (tables.habit_logs?.length || 0) > 0 ||
    (tables.learning_paths?.length || 0) > 0 ||
    (tables.tasks?.length || 0) > 0 ||
    (tables.skills?.length || 0) > 0 ||
    (tables.courses?.length || 0) > 0 ||
    (tables.learning_sessions?.length || 0) > 0 ||
    (tables.notes?.length || 0) > 0 ||
    (tables.resources?.length || 0) > 0 ||
    (tables.focus_sessions?.length || 0) > 0 ||
    (tables.daily_reviews?.length || 0) > 0 ||
    (tables.weekly_reviews?.length || 0) > 0 ||
    (tables.ai_conversations?.length || 0) > 0 ||
    (tables.user_settings?.length || 0) > 0;

  if (hasDomainRecords) return true;

  const profileRow = tables.profiles?.[0];
  if (!profileRow) return false;

  return Boolean(
    profileRow.academic_background?.trim() ||
      profileRow.creative_background?.trim() ||
      (Array.isArray(profileRow.ambitions) && profileRow.ambitions.length > 0) ||
      (Array.isArray(profileRow.priorities) && profileRow.priorities.length > 0) ||
      (profileRow.tagline?.trim() &&
        profileRow.tagline.trim() !== 'Build Yourself. Build Your Future.')
  );
}

function hasPopulatedProfileContent(profile: UserProfile): boolean {
  return Boolean(
    profile.academicBackground.trim() ||
      profile.creativeBackground.trim() ||
      profile.ambitions.length > 0 ||
      profile.priorities.length > 0
  );
}

/**
 * Safely merges local and remote workspaces without duplicating IDs or natural keys.
 * Both workspaces are normalized into deterministic userId-scoped UUIDs first.
 */
export function mergeLocalAndRemoteWorkspaces(
  userId: string,
  localState: AppState,
  remoteState: AppState
): AppState {
  const localNorm = normalizeStateIdsToUuids(localState, userId);
  const remoteNorm = normalizeStateIdsToUuids(remoteState, userId);

  const mergeById = <T extends { id: string; updatedAt?: string }>(
    remoteArr: T[],
    localArr: T[]
  ): T[] => {
    const map = new Map<string, T>();
    for (const item of remoteArr) map.set(item.id, item);
    for (const item of localArr) {
      const existing = map.get(item.id);
      if (!existing) {
        map.set(item.id, item);
      } else if (item.updatedAt && existing.updatedAt && item.updatedAt > existing.updatedAt) {
        map.set(item.id, item);
      }
    }
    return Array.from(map.values());
  };

  // Merge projects including milestones union
  const projectMap = new Map<string, Project>();
  for (const p of remoteNorm.projects) projectMap.set(p.id, p);
  for (const p of localNorm.projects) {
    const existing = projectMap.get(p.id);
    if (!existing) {
      projectMap.set(p.id, p);
    } else {
      const winner = p.updatedAt > existing.updatedAt ? p : existing;
      const loser = p.updatedAt > existing.updatedAt ? existing : p;
      const msMap = new Map<string, ProjectMilestone>();
      for (const m of loser.milestones) msMap.set(m.id, m);
      for (const m of winner.milestones) msMap.set(m.id, m);
      projectMap.set(p.id, {
        ...winner,
        milestones: Array.from(msMap.values()),
      });
    }
  }

  // Natural key dedup for habitLogs, dailyReviews, weeklyReviews
  const habitLogMap = new Map<string, HabitLog>();
  for (const l of [...remoteNorm.habitLogs, ...localNorm.habitLogs]) {
    const key = `${l.habitId}::${l.date}`;
    const existing = habitLogMap.get(key);
    if (!existing || l.createdAt > existing.createdAt) {
      habitLogMap.set(key, l);
    }
  }

  const dailyReviewMap = new Map<string, DailyReview>();
  for (const dr of [...remoteNorm.dailyReviews, ...localNorm.dailyReviews]) {
    const existing = dailyReviewMap.get(dr.date);
    if (!existing || dr.updatedAt > existing.updatedAt) {
      dailyReviewMap.set(dr.date, dr);
    }
  }

  const weeklyReviewMap = new Map<string, WeeklyReview>();
  for (const wr of [...remoteNorm.weeklyReviews, ...localNorm.weeklyReviews]) {
    const existing = weeklyReviewMap.get(wr.weekStart);
    if (!existing || wr.updatedAt > existing.updatedAt) {
      weeklyReviewMap.set(wr.weekStart, wr);
    }
  }

  const remoteHasProfileContent = hasPopulatedProfileContent(remoteNorm.profile);
  const localHasProfileContent = hasPopulatedProfileContent(localNorm.profile);

  let mergedProfile: UserProfile;
  if (!remoteHasProfileContent && localHasProfileContent) {
    const customSignupName =
      remoteNorm.profile.name.trim() &&
      remoteNorm.profile.name.trim() !== 'Idris' &&
      localNorm.profile.name.trim() === 'Idris'
        ? remoteNorm.profile.name.trim()
        : localNorm.profile.name;
    mergedProfile = {
      ...localNorm.profile,
      name: customSignupName,
    };
  } else {
    mergedProfile =
      localNorm.profile.updatedAt > remoteNorm.profile.updatedAt
        ? localNorm.profile
        : remoteNorm.profile;
  }

  return {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    profile: { ...mergedProfile, id: userId },
    goals: mergeById(remoteNorm.goals, localNorm.goals),
    habits: mergeById(remoteNorm.habits, localNorm.habits),
    habitLogs: Array.from(habitLogMap.values()),
    tasks: mergeById(remoteNorm.tasks, localNorm.tasks),
    projects: Array.from(projectMap.values()),
    ideas: mergeById(remoteNorm.ideas, localNorm.ideas),
    learningPaths: mergeById(remoteNorm.learningPaths, localNorm.learningPaths),
    skills: mergeById(remoteNorm.skills, localNorm.skills),
    courses: mergeById(remoteNorm.courses, localNorm.courses),
    learningSessions: mergeById(remoteNorm.learningSessions, localNorm.learningSessions),
    notes: mergeById(remoteNorm.notes, localNorm.notes),
    resources: mergeById(remoteNorm.resources, localNorm.resources),
    focusSessions: mergeById(remoteNorm.focusSessions, localNorm.focusSessions),
    dailyReviews: Array.from(dailyReviewMap.values()),
    weeklyReviews: Array.from(weeklyReviewMap.values()),
    aiMessages: mergeById(remoteNorm.aiMessages, localNorm.aiMessages).sort((a, b) =>
      a.timestamp.localeCompare(b.timestamp)
    ),
    settings:
      localNorm.updatedAt > remoteNorm.updatedAt ? localNorm.settings : remoteNorm.settings,
  };
}
