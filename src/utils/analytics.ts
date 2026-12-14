import { z } from 'zod';
import type {
  AppState,
  Habit,
  HabitLog,
  Project,
  Task,
} from '../types/os';

export interface ProjectHealthResult {
  status: 'healthy' | 'at_risk' | 'blocked';
  progressPercent: number;
  overdueMilestones: number;
  daysSinceActivity: number;
  reasons: string[];
}

export function getTodayDateStr(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + delta);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function calculateProjectHealth(
  project: Project,
  tasks: Task[],
  todayDateStr: string
): ProjectHealthResult {
  const projectTasks = tasks.filter((t) => t.projectId === project.id);
  const completedTasks = projectTasks.filter((t) => t.status === 'completed').length;
  const totalMilestones = project.milestones.length;
  const completedMilestones = project.milestones.filter((m) => m.completed).length;

  const taskProgress = projectTasks.length > 0 ? completedTasks / projectTasks.length : 0;
  const milestoneProgress = totalMilestones > 0 ? completedMilestones / totalMilestones : 0;

  let progressPercent = 0;
  if (projectTasks.length > 0 && totalMilestones > 0) {
    progressPercent = Math.round(((taskProgress + milestoneProgress) / 2) * 100);
  } else if (projectTasks.length > 0) {
    progressPercent = Math.round(taskProgress * 100);
  } else if (totalMilestones > 0) {
    progressPercent = Math.round(milestoneProgress * 100);
  }

  const overdueMilestones = project.milestones.filter(
    (m) => !m.completed && m.dueDate && m.dueDate < todayDateStr
  ).length;

  const lastActivityTs = project.activity[0]?.timestamp || project.updatedAt;
  const lastActivityDate = lastActivityTs.slice(0, 10);
  const diffMs =
    Date.parse(`${todayDateStr}T00:00:00Z`) - Date.parse(`${lastActivityDate}T00:00:00Z`);
  const daysSinceActivity = Math.max(0, Math.floor(diffMs / 86400000));

  const reasons: string[] = [];
  if (project.blockers.length > 0) {
    reasons.push(`${project.blockers.length} active blocker(s)`);
  }
  if (overdueMilestones > 0) {
    reasons.push(`${overdueMilestones} overdue milestone(s)`);
  }
  if (daysSinceActivity > 14 && project.status === 'active') {
    reasons.push(`${daysSinceActivity} days without logged activity`);
  }

  let status: ProjectHealthResult['status'] = 'healthy';
  if (project.blockers.length > 0 || overdueMilestones >= 2) {
    status = 'blocked';
  } else if (overdueMilestones === 1 || (daysSinceActivity > 14 && project.status === 'active')) {
    status = 'at_risk';
  }

  return {
    status,
    progressPercent,
    overdueMilestones,
    daysSinceActivity,
    reasons,
  };
}

export function calculateHabitStreak(
  habit: Habit,
  logs: HabitLog[],
  todayDateStr: string
): { currentStreak: number; completedLast7Days: number; skippedLast7Days: number } {
  const habitLogs = logs.filter((l) => l.habitId === habit.id);
  const byDate = new Map<string, HabitLog>();
  for (const l of habitLogs) {
    byDate.set(l.date, l);
  }

  let currentStreak = 0;
  // Walk backwards up to 90 days; skipped days with an explainable note do not break streak,
  // they simply pause the increment so there is no unhealthy streak guilt.
  for (let i = 0; i < 90; i++) {
    const d = addDays(todayDateStr, -i);
    const log = byDate.get(d);
    if (log?.status === 'completed') {
      currentStreak += 1;
    } else if (log?.status === 'skipped') {
      continue;
    } else if (i === 0) {
      // Today hasn't been logged yet; check yesterday before breaking
      continue;
    } else {
      break;
    }
  }

  let completedLast7Days = 0;
  let skippedLast7Days = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(todayDateStr, -i);
    const log = byDate.get(d);
    if (log?.status === 'completed') completedLast7Days += 1;
    if (log?.status === 'skipped') skippedLast7Days += 1;
  }

  return { currentStreak, completedLast7Days, skippedLast7Days };
}

export function completeCourseWithoutAutoSkillBump<
  C extends { id: string; progress: number; completionDate?: string },
  S extends { id: string; currentProficiency: number }
>(courses: C[], skills: S[], courseId: string, todayDateStr: string): { courses: C[]; skills: S[] } {
  const updatedCourses = courses.map((course) =>
    course.id === courseId
      ? { ...course, progress: 100, completionDate: course.completionDate || todayDateStr }
      : course
  );
  // Explicitly preserve skills untouched: course completion never auto-increases proficiency.
  return { courses: updatedCourses, skills };
}

export interface GrowthAnalyticsSummary {
  tasksCompleted: number;
  projectsAdvanced: number;
  learningMinutes: number;
  learningHours: number;
  skillsInProgressOrProficient: number;
  skillsAverageProficiency: number;
  habitConsistencyPercent: number;
  focusSessionsCount: number;
  focusMinutes: number;
  goalsAchieved: number;
  overdueTasks: number;
  abandonedProjects: number;
  weeklyActivitySeries: Array<{
    date: string;
    label: string;
    tasksCompleted: number;
    learningMinutes: number;
    focusMinutes: number;
  }>;
  learningDistribution: Array<{
    subject: string;
    minutes: number;
  }>;
  projectProgressList: Array<{
    id: string;
    name: string;
    progressPercent: number;
    health: ProjectHealthResult['status'];
  }>;
  postponedTasks: Task[];
}

export function computeGrowthAnalytics(
  state: AppState,
  period: 'weekly' | 'monthly' | 'yearly',
  todayDateStr: string
): GrowthAnalyticsSummary {
  const lookbackDays = period === 'weekly' ? 7 : period === 'monthly' ? 30 : 365;
  const startDateStr = addDays(todayDateStr, -(lookbackDays - 1));

  const tasksCompleted = state.tasks.filter(
    (t) =>
      t.status === 'completed' &&
      t.completedAt &&
      t.completedAt.slice(0, 10) >= startDateStr &&
      t.completedAt.slice(0, 10) <= todayDateStr
  ).length;

  const projectsAdvanced = state.projects.filter((p) =>
    p.activity.some(
      (a) => a.timestamp.slice(0, 10) >= startDateStr && a.timestamp.slice(0, 10) <= todayDateStr
    )
  ).length;

  const periodSessions = state.learningSessions.filter(
    (s) => s.date >= startDateStr && s.date <= todayDateStr
  );
  const learningMinutes = periodSessions.reduce((sum, s) => sum + s.durationMinutes, 0);
  const learningHours = Math.round((learningMinutes / 60) * 10) / 10;

  const skillsInProgressOrProficient = state.skills.filter(
    (s) => s.currentProficiency >= 2 || s.status === 'practicing' || s.status === 'proficient' || s.status === 'teaching'
  ).length;
  const skillsAverageProficiency =
    state.skills.length > 0
      ? Math.round(
          (state.skills.reduce((sum, s) => sum + s.currentProficiency, 0) / state.skills.length) * 10
        ) / 10
      : 0;

  const activeHabits = state.habits.filter((h) => !h.archived);
  const periodHabitLogs = state.habitLogs.filter(
    (l) => l.date >= startDateStr && l.date <= todayDateStr && l.status === 'completed'
  );
  const expectedHabitChecks = activeHabits.reduce(
    (sum, h) => sum + Math.max(1, Math.round((h.targetPerWeek / 7) * lookbackDays)),
    0
  );
  const habitConsistencyPercent =
    expectedHabitChecks > 0
      ? Math.min(100, Math.round((periodHabitLogs.length / expectedHabitChecks) * 100))
      : 0;

  const periodFocus = state.focusSessions.filter(
    (f) =>
      f.completedAt.slice(0, 10) >= startDateStr &&
      f.completedAt.slice(0, 10) <= todayDateStr
  );
  const focusSessionsCount = periodFocus.length;
  const focusMinutes = periodFocus.reduce((sum, f) => sum + f.durationMinutes, 0);

  const goalsAchieved = state.goals.filter((g) => g.status === 'achieved').length;
  const overdueTasks = state.tasks.filter(
    (t) => t.status !== 'completed' && t.dueDate && t.dueDate < todayDateStr
  ).length;
  const abandonedProjects = state.projects.filter((p) => p.status === 'abandoned').length;

  // Always provide a crisp 7-day trailing activity chart
  const weeklyActivitySeries: GrowthAnalyticsSummary['weeklyActivitySeries'] = [];
  for (let i = 6; i >= 0; i--) {
    const d = addDays(todayDateStr, -i);
    const dayTasks = state.tasks.filter(
      (t) => t.status === 'completed' && t.completedAt?.slice(0, 10) === d
    ).length;
    const dayLearning = state.learningSessions
      .filter((s) => s.date === d)
      .reduce((sum, s) => sum + s.durationMinutes, 0);
    const dayFocus = state.focusSessions
      .filter((f) => f.completedAt.slice(0, 10) === d)
      .reduce((sum, f) => sum + f.durationMinutes, 0);

    weeklyActivitySeries.push({
      date: d,
      label: d.slice(5),
      tasksCompleted: dayTasks,
      learningMinutes: dayLearning,
      focusMinutes: dayFocus,
    });
  }

  const distMap = new Map<string, number>();
  for (const s of periodSessions) {
    distMap.set(s.subject, (distMap.get(s.subject) || 0) + s.durationMinutes);
  }
  const learningDistribution = Array.from(distMap.entries())
    .map(([subject, minutes]) => ({ subject, minutes }))
    .sort((a, b) => b.minutes - a.minutes);

  const projectProgressList = state.projects
    .filter((p) => p.status !== 'abandoned')
    .map((p) => {
      const h = calculateProjectHealth(p, state.tasks, todayDateStr);
      return {
        id: p.id,
        name: p.name,
        progressPercent: h.progressPercent,
        health: h.status,
      };
    });

  const postponedTasks = state.tasks
    .filter((t) => t.status !== 'completed' && t.postponedCount > 0)
    .sort((a, b) => b.postponedCount - a.postponedCount);

  return {
    tasksCompleted,
    projectsAdvanced,
    learningMinutes,
    learningHours,
    skillsInProgressOrProficient,
    skillsAverageProficiency,
    habitConsistencyPercent,
    focusSessionsCount,
    focusMinutes,
    goalsAchieved,
    overdueTasks,
    abandonedProjects,
    weeklyActivitySeries,
    learningDistribution,
    projectProgressList,
    postponedTasks,
  };
}

export interface NextActionRecommendation {
  title: string;
  context: string;
  targetSection: 'life' | 'projects' | 'learning';
  targetId?: string;
}

export function getNextMostImportantAction(
  state: AppState,
  todayDateStr: string
): NextActionRecommendation {
  const topThreePending = state.tasks.filter(
    (t) => t.isTopThree && t.status !== 'completed'
  );
  if (topThreePending.length > 0) {
    const priorityOrder: Record<Task['priority'], number> = {
      critical: 4,
      high: 3,
      medium: 2,
      low: 1,
    };
    const sorted = [...topThreePending].sort(
      (a, b) => priorityOrder[b.priority] - priorityOrder[a.priority]
    );
    const chosen = sorted[0];
    const proj = state.projects.find((p) => p.id === chosen.projectId);
    return {
      title: chosen.title,
      context: proj ? `${proj.name} · Top 3 Priority` : 'Daily Top 3 Priority',
      targetSection: 'life',
      targetId: chosen.id,
    };
  }

  const overdueTask = state.tasks.find(
    (t) => t.status !== 'completed' && t.dueDate && t.dueDate < todayDateStr
  );
  if (overdueTask) {
    return {
      title: overdueTask.title,
      context: `Overdue since ${overdueTask.dueDate}`,
      targetSection: 'life',
      targetId: overdueTask.id,
    };
  }

  const activeTask = state.tasks.find((t) => t.status === 'in_progress');
  if (activeTask) {
    return {
      title: activeTask.title,
      context: 'Currently in progress',
      targetSection: 'projects',
      targetId: activeTask.id,
    };
  }

  return {
    title: 'Select up to 3 top priorities for today',
    context: 'Life System · Daily Workflow',
    targetSection: 'life',
  };
}

export interface GlobalSearchResult {
  id: string;
  type: 'task' | 'project' | 'idea' | 'learning_path' | 'skill' | 'course' | 'note' | 'resource';
  title: string;
  subtitle: string;
  section: 'life' | 'projects' | 'learning' | 'knowledge';
}

export function searchGlobal(state: AppState, rawQuery: string): GlobalSearchResult[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const results: GlobalSearchResult[] = [];

  for (const t of state.tasks) {
    if (t.title.toLowerCase().includes(q) || (t.description || '').toLowerCase().includes(q)) {
      results.push({
        id: t.id,
        type: 'task',
        title: t.title,
        subtitle: `Task · ${t.status.replace('_', ' ')}`,
        section: 'life',
      });
    }
  }
  for (const p of state.projects) {
    if (
      p.name.toLowerCase().includes(q) ||
      p.vision.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q)
    ) {
      results.push({
        id: p.id,
        type: 'project',
        title: p.name,
        subtitle: `Project · ${p.status}`,
        section: 'projects',
      });
    }
  }
  for (const i of state.ideas) {
    if (i.title.toLowerCase().includes(q) || i.description.toLowerCase().includes(q)) {
      results.push({
        id: i.id,
        type: 'idea',
        title: i.title,
        subtitle: `Idea Inbox · ${i.category}`,
        section: 'projects',
      });
    }
  }
  for (const lp of state.learningPaths) {
    if (lp.title.toLowerCase().includes(q) || lp.description.toLowerCase().includes(q)) {
      results.push({
        id: lp.id,
        type: 'learning_path',
        title: lp.title,
        subtitle: 'Learning Roadmap',
        section: 'learning',
      });
    }
  }
  for (const s of state.skills) {
    if (s.name.toLowerCase().includes(q) || s.assessmentNotes.toLowerCase().includes(q)) {
      results.push({
        id: s.id,
        type: 'skill',
        title: s.name,
        subtitle: `Skill · Level ${s.currentProficiency}/${s.targetProficiency}`,
        section: 'learning',
      });
    }
  }
  for (const c of state.courses) {
    if (c.title.toLowerCase().includes(q) || c.provider.toLowerCase().includes(q)) {
      results.push({
        id: c.id,
        type: 'course',
        title: c.title,
        subtitle: `Course · ${c.provider}`,
        section: 'learning',
      });
    }
  }
  for (const n of state.notes) {
    if (
      n.title.toLowerCase().includes(q) ||
      n.content.toLowerCase().includes(q) ||
      n.tags.some((tag) => tag.toLowerCase().includes(q))
    ) {
      results.push({
        id: n.id,
        type: 'note',
        title: n.title,
        subtitle: `Note · ${n.folder}`,
        section: 'knowledge',
      });
    }
  }
  for (const r of state.resources) {
    if (r.title.toLowerCase().includes(q) || r.category.toLowerCase().includes(q)) {
      results.push({
        id: r.id,
        type: 'resource',
        title: r.title,
        subtitle: `Resource · ${r.category}`,
        section: 'knowledge',
      });
    }
  }

  return results.slice(0, 20);
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function deleteProjectWithCleanup(state: AppState, projectId: string): AppState {
  return {
    ...state,
    projects: state.projects.filter((p) => p.id !== projectId),
    tasks: state.tasks.map((t) =>
      t.projectId === projectId ? { ...t, projectId: undefined } : t
    ),
    notes: state.notes.map((n) =>
      n.linkedProjectId === projectId ? { ...n, linkedProjectId: undefined } : n
    ),
    resources: state.resources.map((r) =>
      r.linkedProjectId === projectId ? { ...r, linkedProjectId: undefined } : r
    ),
    focusSessions: state.focusSessions.map((f) =>
      f.projectId === projectId ? { ...f, projectId: undefined } : f
    ),
    skills: state.skills.map((s) => ({
      ...s,
      associatedProjectIds: s.associatedProjectIds.filter((id) => id !== projectId),
    })),
    learningPaths: state.learningPaths.map((lp) => ({
      ...lp,
      stages: lp.stages.map((st) => ({
        ...st,
        modules: st.modules.map((m) =>
          m.linkedProjectId === projectId ? { ...m, linkedProjectId: undefined } : m
        ),
      })),
    })),
    ideas: state.ideas.map((idea) =>
      idea.promotedToProjectId === projectId ? { ...idea, promotedToProjectId: undefined } : idea
    ),
  };
}

export function deleteHabitWithCleanup(state: AppState, habitId: string): AppState {
  return {
    ...state,
    habits: state.habits.filter((h) => h.id !== habitId),
    habitLogs: state.habitLogs.filter((l) => l.habitId !== habitId),
  };
}

export function deleteTaskWithCleanup(state: AppState, taskId: string): AppState {
  return {
    ...state,
    tasks: state.tasks.filter((t) => t.id !== taskId),
    focusSessions: state.focusSessions.map((f) =>
      f.taskId === taskId ? { ...f, taskId: undefined } : f
    ),
  };
}

const PrioritySchema = z.enum(['low', 'medium', 'high', 'critical']);
const TaskStatusSchema = z.enum(['backlog', 'todo', 'in_progress', 'review', 'completed']);

const GoalSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  timeframe: z.enum(['weekly', 'monthly', 'yearly']),
  category: z.enum(['academic', 'ai_learning', 'projects', 'personal', 'creative']),
  targetValue: z.number().positive(),
  currentValue: z.number().min(0),
  unit: z.string(),
  dueDate: z.string(),
  status: z.enum(['active', 'achieved', 'archived']),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const HabitSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  category: z.string(),
  frequency: z.enum(['daily', 'weekly', 'custom']),
  customDays: z.array(z.number().int().min(0).max(6)).optional(),
  targetPerWeek: z.number().int().min(1).max(7),
  archived: z.boolean(),
  createdAt: z.string(),
});

const HabitLogSchema = z.object({
  id: z.string().min(1),
  habitId: z.string().min(1),
  date: z.string().min(1),
  status: z.enum(['completed', 'skipped']),
  note: z.string().optional(),
  createdAt: z.string(),
});

const TaskSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().optional(),
  status: TaskStatusSchema,
  priority: PrioritySchema,
  isTopThree: z.boolean(),
  dueDate: z.string().optional(),
  scheduledDate: z.string().optional(),
  estimatedMinutes: z.number().min(1),
  projectId: z.string().optional(),
  learningPathId: z.string().optional(),
  postponedCount: z.number().int().min(0),
  completedAt: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const ProjectSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: z.string(),
  status: z.enum(['active', 'planning', 'on_hold', 'completed', 'abandoned']),
  priority: PrioritySchema,
  vision: z.string(),
  problem: z.string(),
  objectives: z.array(z.string()),
  targetAudience: z.string(),
  nextMilestone: z.string(),
  deadline: z.string().optional(),
  notes: z.string(),
  attachments: z.array(z.string()),
  blockers: z.array(z.string()),
  milestones: z.array(
    z.object({
      id: z.string().min(1),
      title: z.string().min(1),
      dueDate: z.string(),
      completed: z.boolean(),
      completedAt: z.string().optional(),
    })
  ),
  resources: z.array(
    z.object({
      id: z.string().min(1),
      title: z.string().min(1),
      url: z.string(),
      type: z.enum(['link', 'doc', 'design', 'repo']),
    })
  ),
  decisions: z.array(
    z.object({
      id: z.string().min(1),
      date: z.string(),
      summary: z.string(),
      rationale: z.string(),
    })
  ),
  activity: z.array(
    z.object({
      id: z.string().min(1),
      timestamp: z.string(),
      summary: z.string(),
    })
  ),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const IdeaSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
  category: z.string(),
  createdAt: z.string(),
  promotedToProjectId: z.string().optional(),
});

const LearningPathSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string(),
  isDedicatedAiRoadmap: z.boolean().optional(),
  prerequisiteSkillIds: z.array(z.string()),
  stages: z.array(
    z.object({
      id: z.string().min(1),
      title: z.string().min(1),
      deadline: z.string().optional(),
      modules: z.array(
        z.object({
          id: z.string().min(1),
          title: z.string().min(1),
          linkedProjectId: z.string().optional(),
          lessons: z.array(
            z.object({
              id: z.string().min(1),
              title: z.string().min(1),
              completed: z.boolean(),
              resourceUrl: z.string().optional(),
              practicalTask: z.string().optional(),
              estimatedMinutes: z.number().min(0),
              actualMinutes: z.number().min(0),
              notes: z.string().optional(),
            })
          ),
        })
      ),
    })
  ),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const SkillSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: z.enum(['core_cs', 'ai_ml', 'llm_agents', 'engineering', 'domain']),
  currentProficiency: z.number().min(0).max(5),
  targetProficiency: z.number().min(1).max(5),
  status: z.enum(['not_started', 'foundation', 'practicing', 'proficient', 'teaching']),
  evidenceOfCompetence: z.string(),
  associatedProjectIds: z.array(z.string()),
  assessmentNotes: z.string(),
  updatedAt: z.string(),
});

const CourseSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  provider: z.string().min(1),
  url: z.string(),
  startDate: z.string(),
  completionDate: z.string().optional(),
  progress: z.number().min(0).max(100),
  certificateRef: z.string().optional(),
  notes: z.string(),
  practicalAssignments: z.array(z.string()),
  linkedSkillIds: z.array(z.string()),
});

const LearningSessionSchema = z.object({
  id: z.string().min(1),
  date: z.string().min(1),
  subject: z.string().min(1),
  durationMinutes: z.number().positive(),
  whatWasLearned: z.string(),
  whatRemainsUnclear: z.string(),
  nextAction: z.string(),
  learningPathId: z.string().optional(),
  skillId: z.string().optional(),
  createdAt: z.string(),
});

const NoteSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  content: z.string(),
  folder: z.string(),
  tags: z.array(z.string()),
  type: z.enum(['note', 'learning_note', 'project_doc', 'prompt', 'certificate', 'inbox']),
  isFavorite: z.boolean(),
  isBookmarked: z.boolean(),
  linkedProjectId: z.string().optional(),
  linkedLearningPathId: z.string().optional(),
  linkedSkillId: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const ResourceSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  url: z.string(),
  category: z.string(),
  notes: z.string(),
  isBookmarked: z.boolean(),
  linkedSkillIds: z.array(z.string()),
  linkedProjectId: z.string().optional(),
  createdAt: z.string(),
});

const FocusSessionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  durationMinutes: z.number().positive(),
  type: z.enum(['pomodoro', 'deep_work']),
  taskId: z.string().optional(),
  projectId: z.string().optional(),
  completedAt: z.string(),
});

const DailyReviewSchema = z.object({
  id: z.string().min(1),
  date: z.string().min(1),
  energyLevel: z.number().int().min(1).max(5),
  productivityRating: z.number().int().min(1).max(5),
  wins: z.string(),
  reflection: z.string(),
  updatedAt: z.string(),
});

const WeeklyReviewSchema = z.object({
  id: z.string().min(1),
  weekStart: z.string().min(1),
  accomplished: z.string(),
  learned: z.string(),
  postponed: z.string(),
  distracted: z.string(),
  stopDoing: z.string(),
  nextWeekPriorities: z.tuple([z.string(), z.string(), z.string()]),
  updatedAt: z.string(),
});

const AIMessageSchema = z.object({
  id: z.string().min(1),
  role: z.enum(['user', 'assistant']),
  mode: z.enum([
    'daily_planning',
    'learning_assistant',
    'project_assistant',
    'weekly_reflection',
    'knowledge_assistant',
    'accountability',
  ]),
  content: z.string(),
  timestamp: z.string(),
  provider: z.string().optional(),
  model: z.string().optional(),
  suggestedActions: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        type: z.enum(['create_task', 'create_note', 'create_learning_session']),
        payload: z.record(z.string(), z.unknown()),
        applied: z.boolean().optional(),
      })
    )
    .optional(),
});

const DashboardWidgetSchema = z.object({
  id: z.enum([
    'top_priorities',
    'habits',
    'focus_timer',
    'learning_roadmap',
    'active_projects',
    'deadlines',
    'recent_notes',
    'quick_stats',
    'ai_coach',
  ]),
  visible: z.boolean(),
  order: z.number().int().min(0),
});

const ImportStateSchema = z.object({
  schemaVersion: z.number().int().positive(),
  updatedAt: z.string(),
  profile: z.object({
    id: z.string(),
    name: z.string().min(1),
    tagline: z.string(),
    academicBackground: z.string(),
    creativeBackground: z.string(),
    ambitions: z.array(z.string()),
    priorities: z.array(z.string()),
    updatedAt: z.string(),
  }),
  goals: z.array(GoalSchema),
  habits: z.array(HabitSchema),
  habitLogs: z.array(HabitLogSchema),
  tasks: z.array(TaskSchema),
  projects: z.array(ProjectSchema),
  ideas: z.array(IdeaSchema),
  learningPaths: z.array(LearningPathSchema),
  skills: z.array(SkillSchema),
  courses: z.array(CourseSchema),
  learningSessions: z.array(LearningSessionSchema),
  notes: z.array(NoteSchema),
  resources: z.array(ResourceSchema),
  focusSessions: z.array(FocusSessionSchema),
  dailyReviews: z.array(DailyReviewSchema),
  weeklyReviews: z.array(WeeklyReviewSchema),
  aiMessages: z.array(AIMessageSchema),
  settings: z.object({
    theme: z.enum(['light', 'dark']),
    language: z.enum(['en', 'ar']),
    focusDefaultMinutes: z.number().int().positive(),
    breakMinutes: z.number().int().positive(),
    dashboardWidgets: z.array(DashboardWidgetSchema),
    aiSettings: z.object({
      provider: z.enum(['gemini', 'openai_compatible']),
      model: z.string(),
      customEndpoint: z.string(),
    }),
  }),
});

export function validateImportState(raw: unknown): { ok: true; data: AppState } | { ok: false; error: string } {
  const parsed = ImportStateSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
    };
  }
  return { ok: true, data: parsed.data as AppState };
}
