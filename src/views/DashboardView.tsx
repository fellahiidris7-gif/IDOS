import React, { useState } from 'react';
import {
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  Play,
  Pause,
  RotateCcw,
  Check,
  SlidersHorizontal,
  ArrowRight,
  Sparkles,
  Pencil,
  Plus,
} from 'lucide-react';
import type { AppState, DashboardWidgetConfig, NavSection } from '../types/os';
import {
  calculateHabitStreak,
  calculateProjectHealth,
  computeGrowthAnalytics,
  getNextMostImportantAction,
  getTodayDateStr,
} from '../utils/analytics';
import { t } from '../i18n/translations';
import { Button, ModalDialog, inputClassName } from '../components/ui/Primitives';

interface DashboardViewProps {
  state: AppState;
  onUpdate: (updater: (prev: AppState) => AppState) => void;
  onNavigate: (section: NavSection) => void;
  onOpenQuickCapture: () => void;
  timer: {
    secondsLeft: number;
    durationMinutes: number;
    running: boolean;
    label: string;
    taskId?: string;
    setRunning: (r: boolean) => void;
    setLabel: (l: string) => void;
    setTaskId: (id?: string) => void;
    selectPreset: (m: number) => void;
    reset: () => void;
    completeNow: () => void;
  };
}

export function DashboardView({
  state,
  onUpdate,
  onNavigate,
  onOpenQuickCapture,
  timer,
}: DashboardViewProps) {
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [editingPriorityId, setEditingPriorityId] = useState<string | null>(null);
  const [editingPriorityTitle, setEditingPriorityTitle] = useState('');
  const [editingPriorityMinutes, setEditingPriorityMinutes] = useState(30);

  const lang = state.settings.language;
  const today = getTodayDateStr();
  const analytics = computeGrowthAnalytics(state, 'weekly', today);
  const nextAction = getNextMostImportantAction(state, today);

  const hour = new Date().getHours();
  const greetingKey =
    hour < 12 ? 'greeting_morning' : hour < 18 ? 'greeting_afternoon' : 'greeting_evening';

  const formattedDate = new Date().toLocaleDateString(lang === 'ar' ? 'ar-DZ' : 'en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const topThreeTasks = state.tasks.filter((task) => task.isTopThree);
  const activeHabits = state.habits.filter((h) => !h.archived);
  const completedHabitsToday = activeHabits.filter((h) =>
    state.habitLogs.some((l) => l.habitId === h.id && l.date === today && l.status === 'completed')
  ).length;
  const activeGoals = state.goals.filter((g) => g.status === 'active');

  const primaryRoadmap =
    state.learningPaths.find((lp) => lp.isDedicatedAiRoadmap) || state.learningPaths[0];
  const roadmapLessons = primaryRoadmap
    ? primaryRoadmap.stages.flatMap((st) => st.modules.flatMap((m) => m.lessons))
    : [];
  const completedLessons = roadmapLessons.filter((l) => l.completed).length;
  const nextLesson = roadmapLessons.find((l) => !l.completed);
  const latestSession = state.learningSessions[0];

  const activeProjects = state.projects.filter((p) => p.status === 'active');

  const upcomingDeadlines = [
    ...state.tasks
      .filter((task) => task.status !== 'completed' && task.dueDate)
      .map((task) => ({
        id: task.id,
        title: task.title,
        dueDate: task.dueDate!,
        kind: t(lang, 'qc_task'),
        section: 'life' as NavSection,
      })),
    ...state.projects
      .filter((p) => p.status === 'active' && p.deadline)
      .map((p) => ({
        id: p.id,
        title: `${p.name} · ${p.nextMilestone}`,
        dueDate: p.deadline!,
        kind: t(lang, 'nav_projects'),
        section: 'projects' as NavSection,
      })),
  ]
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 5);

  const mins = String(Math.floor(timer.secondsLeft / 60)).padStart(2, '0');
  const secs = String(timer.secondsLeft % 60).padStart(2, '0');

  const widgetLabels: Record<DashboardWidgetConfig['id'], string> = {
    top_priorities: t(lang, 'top_three_title'),
    focus_timer: t(lang, 'focus_timer_title'),
    habits: t(lang, 'habit_progress_title'),
    learning_roadmap: t(lang, 'active_roadmap_title'),
    active_projects: t(lang, 'active_projects_title'),
    deadlines: t(lang, 'upcoming_deadlines_title'),
    recent_notes: t(lang, 'recent_notes_title'),
    quick_stats: t(lang, 'quick_stats_title'),
    ai_coach: t(lang, 'ai_coach_recs_title'),
  };

  const toggleTaskDone = (taskId: string) => {
    const now = new Date().toISOString();
    onUpdate((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) => {
        if (task.id !== taskId) return task;
        const becomingDone = task.status !== 'completed';
        return {
          ...task,
          status: becomingDone ? 'completed' : 'todo',
          completedAt: becomingDone ? now : undefined,
          updatedAt: now,
        };
      }),
    }));
  };

  const saveInlinePriorityEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPriorityId || !editingPriorityTitle.trim()) return;
    const now = new Date().toISOString();
    onUpdate((prev) => ({
      ...prev,
      tasks: prev.tasks.map((task) =>
        task.id === editingPriorityId
          ? {
              ...task,
              title: editingPriorityTitle.trim(),
              estimatedMinutes: Math.max(5, Number(editingPriorityMinutes) || 30),
              updatedAt: now,
            }
          : task
      ),
    }));
    setEditingPriorityId(null);
  };

  const toggleHabitToday = (habitId: string) => {
    onUpdate((prev) => {
      const existing = prev.habitLogs.find((l) => l.habitId === habitId && l.date === today);
      if (existing) {
        return {
          ...prev,
          habitLogs: prev.habitLogs.filter((l) => l.id !== existing.id),
        };
      }
      return {
        ...prev,
        habitLogs: [
          ...prev.habitLogs,
          {
            id: `hl-${Date.now()}`,
            habitId,
            date: today,
            status: 'completed',
            createdAt: new Date().toISOString(),
          },
        ],
      };
    });
  };

  const sortedWidgets = [...state.settings.dashboardWidgets].sort((a, b) => a.order - b.order);

  const moveWidget = (id: DashboardWidgetConfig['id'], dir: -1 | 1) => {
    onUpdate((prev) => {
      const list = [...prev.settings.dashboardWidgets].sort((a, b) => a.order - b.order);
      const idx = list.findIndex((w) => w.id === id);
      const swapIdx = idx + dir;
      if (idx < 0 || swapIdx < 0 || swapIdx >= list.length) return prev;
      const copy = [...list];
      const temp = copy[idx];
      copy[idx] = copy[swapIdx];
      copy[swapIdx] = temp;
      return {
        ...prev,
        settings: {
          ...prev.settings,
          dashboardWidgets: copy.map((w, i) => ({ ...w, order: i })),
        },
      };
    });
  };

  const toggleWidgetVisibility = (id: DashboardWidgetConfig['id']) => {
    onUpdate((prev) => ({
      ...prev,
      settings: {
        ...prev.settings,
        dashboardWidgets: prev.settings.dashboardWidgets.map((w) =>
          w.id === id ? { ...w, visible: !w.visible } : w
        ),
      },
    }));
  };

  const renderPriorityLabel = (priority: string) => {
    if (priority === 'critical') return t(lang, 'prio_critical');
    if (priority === 'high') return t(lang, 'prio_high');
    if (priority === 'medium') return t(lang, 'prio_medium');
    return t(lang, 'prio_low');
  };

  const renderWidget = (id: DashboardWidgetConfig['id']) => {
    switch (id) {
      case 'top_priorities':
        return (
          <section
            key={id}
            className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6"
          >
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  {t(lang, 'top_three_title')}
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">{t(lang, 'q1_today')}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => onNavigate('life')}>
                {t(lang, 'manage')}
              </Button>
            </div>

            {topThreeTasks.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)] py-6">
                {t(lang, 'top_three_empty')}
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {topThreeTasks.slice(0, 3).map((task) => {
                  const proj = state.projects.find((p) => p.id === task.projectId);
                  const isEditing = editingPriorityId === task.id;
                  return (
                    <li key={task.id} className="py-3.5">
                      {isEditing ? (
                        <form onSubmit={saveInlinePriorityEdit} className="space-y-2.5">
                          <input
                            type="text"
                            autoFocus
                            value={editingPriorityTitle}
                            onChange={(e) => setEditingPriorityTitle(e.target.value)}
                            aria-label={t(lang, 'title_label')}
                            className={inputClassName}
                          />
                          <div className="flex items-center justify-between gap-2">
                            <input
                              type="number"
                              min={5}
                              max={240}
                              value={editingPriorityMinutes}
                              onChange={(e) => setEditingPriorityMinutes(Number(e.target.value))}
                              aria-label={t(lang, 'duration_min')}
                              className={`${inputClassName} w-24`}
                            />
                            <div className="flex items-center gap-2">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setEditingPriorityId(null)}
                              >
                                {t(lang, 'cancel')}
                              </Button>
                              <Button type="submit" variant="primary" size="sm">
                                {t(lang, 'save')}
                              </Button>
                            </div>
                          </div>
                        </form>
                      ) : (
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => toggleTaskDone(task.id)}
                              aria-label={`Toggle completion for ${task.title}`}
                              className={`mt-0.5 w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                                task.status === 'completed'
                                  ? 'bg-[var(--semantic-success)] border-[var(--semantic-success)] text-[#111214]'
                                  : 'border-[var(--border-strong)] hover:border-[var(--accent-primary)]'
                              }`}
                            >
                              {task.status === 'completed' && <Check className="w-3 h-3" />}
                            </button>
                            <div className="min-w-0 flex-1">
                              <p
                                className={`text-sm font-medium leading-snug ${
                                  task.status === 'completed'
                                    ? 'line-through text-[var(--text-muted)]'
                                    : 'text-[var(--text-primary)]'
                                }`}
                              >
                                {task.title}
                              </p>
                              <p className="mt-1 text-xs text-[var(--text-secondary)]">
                                <span>{renderPriorityLabel(task.priority)}</span>
                                {proj && (
                                  <>
                                    <span aria-hidden="true"> · </span>
                                    <span>{proj.name}</span>
                                  </>
                                )}
                                <span aria-hidden="true"> · </span>
                                <span className="font-mono tabular-nums">{task.estimatedMinutes}m</span>
                                {task.dueDate && (
                                  <>
                                    <span aria-hidden="true"> · </span>
                                    <span
                                      className={`font-mono tabular-nums ${
                                        task.dueDate < today && task.status !== 'completed'
                                          ? 'text-[var(--semantic-danger)]'
                                          : ''
                                      }`}
                                    >
                                      {task.dueDate}
                                    </span>
                                  </>
                                )}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPriorityId(task.id);
                              setEditingPriorityTitle(task.title);
                              setEditingPriorityMinutes(task.estimatedMinutes);
                            }}
                            aria-label={`${t(lang, 'edit')} ${task.title}`}
                            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] shrink-0 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        );

      case 'focus_timer':
        return (
          <section
            key={id}
            className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6 flex flex-col justify-between"
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                {t(lang, 'focus_timer_title')}
              </h2>
              <div className="flex items-center gap-1 bg-[var(--surface-secondary)] p-0.5 rounded-lg border border-[var(--border-subtle)]">
                {[25, 45, 60].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => timer.selectPreset(m)}
                    className={`px-2 py-1 text-[11px] font-mono tabular-nums rounded-md transition-colors cursor-pointer ${
                      timer.durationMinutes === m
                        ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {m}m
                  </button>
                ))}
              </div>
            </div>

            <div className="py-4 text-center">
              <div
                className="font-mono tabular-nums text-4xl font-semibold tracking-tight text-[var(--text-primary)]"
                data-testid="dashboard-timer-display"
              >
                {mins}:{secs}
              </div>
              <input
                type="text"
                value={timer.label}
                onChange={(e) => timer.setLabel(e.target.value)}
                aria-label="Focus session label"
                className="mt-2.5 w-full text-center text-xs text-[var(--text-secondary)] bg-transparent border-b border-transparent focus:border-[var(--border-strong)] focus:outline-none py-1"
              />
            </div>

            <div className="flex items-center justify-center gap-2 pt-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => timer.setRunning(!timer.running)}
              >
                {timer.running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{timer.running ? t(lang, 'pause_focus') : t(lang, 'start_focus')}</span>
              </Button>
              <Button variant="secondary" size="sm" onClick={timer.reset} aria-label={t(lang, 'reset_focus')}>
                <RotateCcw className="w-3.5 h-3.5" />
              </Button>
              <Button variant="secondary" size="sm" onClick={timer.completeNow}>
                {t(lang, 'log_action')}
              </Button>
            </div>
          </section>
        );

      case 'habits':
        return (
          <section
            key={id}
            className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6"
          >
            <div className="flex items-start justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  {t(lang, 'habit_progress_title')}
                </h2>
                <p className="text-xs font-mono tabular-nums text-[var(--text-secondary)] mt-0.5">
                  {completedHabitsToday}/{activeHabits.length} {t(lang, 'today_label')} · {activeGoals.length}{' '}
                  {t(lang, 'life_tab_goals').toLowerCase()}
                </p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => onNavigate('life')}>
                {t(lang, 'details')}
              </Button>
            </div>
            <ul className="divide-y divide-[var(--border-subtle)]">
              {activeHabits.slice(0, 4).map((habit) => {
                const doneToday = state.habitLogs.some(
                  (l) => l.habitId === habit.id && l.date === today && l.status === 'completed'
                );
                const streak = calculateHabitStreak(habit, state.habitLogs, today);
                return (
                  <li key={habit.id} className="py-2.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => toggleHabitToday(habit.id)}
                      className="flex items-center gap-2.5 text-start min-w-0 flex-1 cursor-pointer"
                    >
                      <span
                        className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 transition-colors ${
                          doneToday
                            ? 'bg-[var(--semantic-success)] border-[var(--semantic-success)] text-[#111214]'
                            : 'border-[var(--border-strong)]'
                        }`}
                      >
                        {doneToday && <Check className="w-3 h-3" />}
                      </span>
                      <span
                        className={`text-sm truncate ${
                          doneToday
                            ? 'text-[var(--text-muted)] line-through'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {habit.title}
                      </span>
                    </button>
                    <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                      {streak.currentStreak}d
                    </span>
                  </li>
                );
              })}
            </ul>
            {activeGoals[0] && (
              <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3 text-xs">
                <span className="text-[var(--text-secondary)] truncate">{activeGoals[0].title}</span>
                <span className="font-mono tabular-nums text-[var(--text-primary)] shrink-0">
                  {activeGoals[0].currentValue}/{activeGoals[0].targetValue} {activeGoals[0].unit}
                </span>
              </div>
            )}
          </section>
        );

      case 'learning_roadmap':
        return (
          <section
            key={id}
            className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6"
          >
            <div className="flex items-start justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  {t(lang, 'active_roadmap_title')}
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">{t(lang, 'q2_learning')}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => onNavigate('learning')}>
                {t(lang, 'open_lab')}
              </Button>
            </div>
            {primaryRoadmap ? (
              <div className="space-y-3">
                <p className="text-sm font-medium text-[var(--text-primary)]">
                  {primaryRoadmap.title}
                </p>
                <div className="w-full h-1.5 bg-[var(--surface-secondary)] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[var(--accent-primary)] transition-all"
                    style={{
                      width: `${
                        roadmapLessons.length > 0
                          ? Math.round((completedLessons / roadmapLessons.length) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
                <p className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                  {completedLessons}/{roadmapLessons.length} {t(lang, 'lessons_completed_label')} ·{' '}
                  {analytics.learningHours}h {t(lang, 'logged_week_label')}
                </p>
                {nextLesson && (
                  <div className="pt-3 border-t border-[var(--border-subtle)]">
                    <p className="text-xs text-[var(--text-muted)]">{t(lang, 'next_lesson_label')}</p>
                    <p className="text-sm text-[var(--text-primary)] mt-0.5 truncate">
                      {nextLesson.title}
                    </p>
                  </div>
                )}
                {latestSession && (
                  <p className="text-xs text-[var(--text-secondary)] truncate">
                    {latestSession.subject} · <span className="font-mono tabular-nums">{latestSession.durationMinutes}m</span>
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-[var(--text-muted)]">{t(lang, 'empty_sessions')}</p>
            )}
          </section>
        );

      case 'active_projects':
        return (
          <section
            key={id}
            className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6"
          >
            <div className="flex items-start justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  {t(lang, 'active_projects_title')}
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">{t(lang, 'q3_projects')}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => onNavigate('projects')}>
                {t(lang, 'studio')}
              </Button>
            </div>
            <div className="divide-y divide-[var(--border-subtle)]">
              {activeProjects.slice(0, 4).map((proj) => {
                const health = calculateProjectHealth(proj, state.tasks, today);
                const healthLabel =
                  health.status === 'healthy'
                    ? t(lang, 'health_healthy')
                    : health.status === 'at_risk'
                    ? t(lang, 'health_at_risk')
                    : t(lang, 'health_blocked');
                const healthTextClass =
                  health.status === 'healthy'
                    ? 'text-[var(--semantic-success)]'
                    : health.status === 'at_risk'
                    ? 'text-[var(--semantic-warning)]'
                    : 'text-[var(--semantic-danger)]';
                return (
                  <div key={proj.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                        {proj.name}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] truncate mt-0.5">
                        {proj.nextMilestone}
                      </p>
                    </div>
                    <div className="text-end shrink-0">
                      <p className="text-xs font-mono tabular-nums text-[var(--text-primary)]">
                        {health.progressPercent}%
                      </p>
                      <p className={`text-[11px] font-medium ${healthTextClass}`}>
                        {healthLabel}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );

      case 'deadlines':
        return (
          <section
            key={id}
            className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6"
          >
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)] mb-4">
              {t(lang, 'upcoming_deadlines_title')}
            </h2>
            {upcomingDeadlines.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">{t(lang, 'no_deadlines')}</p>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {upcomingDeadlines.map((d) => (
                  <li key={`${d.kind}-${d.id}`} className="py-2.5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onNavigate(d.section)}
                      className="text-start min-w-0 flex-1 hover:underline cursor-pointer"
                    >
                      <p className="text-sm text-[var(--text-primary)] truncate">
                        {d.title}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">{d.kind}</p>
                    </button>
                    <span
                      className={`text-xs font-mono tabular-nums shrink-0 ${
                        d.dueDate < today
                          ? 'text-[var(--semantic-danger)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {d.dueDate}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );

      case 'recent_notes':
        return (
          <section
            key={id}
            className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6"
          >
            <div className="flex items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                {t(lang, 'recent_notes_title')}
              </h2>
              <Button variant="ghost" size="sm" onClick={() => onNavigate('knowledge')}>
                {t(lang, 'second_brain_btn')}
              </Button>
            </div>
            <ul className="divide-y divide-[var(--border-subtle)]">
              {state.notes.slice(0, 4).map((note) => (
                <li key={note.id} className="py-2.5">
                  <button
                    type="button"
                    onClick={() => onNavigate('knowledge')}
                    className="w-full text-start hover:underline cursor-pointer"
                  >
                    <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {note.title}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
                      {note.folder}
                      {note.tags.length > 0 && ` · ${note.tags.join(', ')}`}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );

      case 'quick_stats':
        return (
          <section
            key={id}
            className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6"
          >
            <div className="flex items-start justify-between gap-2 mb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  {t(lang, 'quick_stats_title')}
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">{t(lang, 'q4_progress')}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => onNavigate('analytics')}>
                {t(lang, 'analytics_btn')}
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-5 pt-1">
              <div>
                <p className="text-xs text-[var(--text-muted)]">{t(lang, 'stat_tasks_done')}</p>
                <p className="font-mono tabular-nums text-2xl font-semibold text-[var(--text-primary)] mt-1">
                  {analytics.tasksCompleted}
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">{t(lang, 'stat_learning_time')}</p>
                <p className="font-mono tabular-nums text-2xl font-semibold text-[var(--text-primary)] mt-1">
                  {analytics.learningHours}h
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">{t(lang, 'stat_habit_consistency')}</p>
                <p className="font-mono tabular-nums text-2xl font-semibold text-[var(--text-primary)] mt-1">
                  {analytics.habitConsistencyPercent}%
                </p>
              </div>
              <div>
                <p className="text-xs text-[var(--text-muted)]">{t(lang, 'stat_focus_minutes')}</p>
                <p className="font-mono tabular-nums text-2xl font-semibold text-[var(--text-primary)] mt-1">
                  {analytics.focusMinutes}m
                </p>
              </div>
            </div>
          </section>
        );

      case 'ai_coach':
        return (
          <section
            key={id}
            className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6 flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center gap-2 mb-2.5">
                <Sparkles className="w-4 h-4 text-[var(--accent-primary)]" />
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  {t(lang, 'ai_coach_recs_title')}
                </h2>
              </div>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                {analytics.postponedTasks.length > 0
                  ? `${analytics.postponedTasks.length} ${t(lang, 'ai_postponed_hint_suffix')} (${analytics.postponedTasks[0].title})`
                  : t(lang, 'ai_clean_queue_hint')}
              </p>
            </div>
            <div className="mt-5">
              <Button variant="secondary" size="sm" onClick={() => onNavigate('ai_coach')}>
                <span>{t(lang, 'open_ai_coach')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Button>
            </div>
          </section>
        );
    }
  };

  return (
    <div className="space-y-8">
      {/* A. Welcome Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[var(--border-subtle)]">
        <div>
          <p className="text-xs text-[var(--text-muted)]">{formattedDate}</p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)] mt-1.5">
            {t(lang, greetingKey)}, {state.profile.name}.
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1.5">
            {t(lang, 'dashboard_context_focus')} · {state.profile.tagline}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Button variant="primary" size="sm" onClick={onOpenQuickCapture}>
            <Plus className="w-3.5 h-3.5" />
            <span>{t(lang, 'quick_capture')}</span>
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setCustomizeOpen(true)}>
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>{t(lang, 'customize_widgets')}</span>
          </Button>
        </div>
      </div>

      {/* C. Today's Focus Focal Panel */}
      <section className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-medium text-[var(--accent-primary)]">
            {t(lang, 'q5_next_action')}
          </p>
          <h2 className="font-display text-lg font-semibold text-[var(--text-primary)] leading-snug">
            {nextAction.title}
          </h2>
          <p className="text-xs text-[var(--text-secondary)]">{nextAction.context}</p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {timer.running && (
            <span className="font-mono tabular-nums text-sm font-medium text-[var(--semantic-success)]">
              {mins}:{secs}
            </span>
          )}
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              timer.setLabel(nextAction.title);
              if (nextAction.targetId) timer.setTaskId(nextAction.targetId);
              timer.setRunning(!timer.running);
            }}
          >
            {timer.running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{timer.running ? t(lang, 'pause_focus') : t(lang, 'start_focus_this')}</span>
          </Button>
        </div>
      </section>

      {/* B, D, E, F, G. Customizable Bento Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        {sortedWidgets.filter((w) => w.visible).map((w) => renderWidget(w.id))}
      </div>

      <ModalDialog
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        title={t(lang, 'customize_widgets')}
      >
        <p className="text-xs text-[var(--text-secondary)] mb-4">
          {t(lang, 'customize_desc')}
        </p>
        <ul className="divide-y divide-[var(--border-subtle)]">
          {sortedWidgets.map((w, idx) => (
            <li key={w.id} className="py-2.5 flex items-center justify-between gap-3">
              <span className="text-sm text-[var(--text-primary)]">{widgetLabels[w.id]}</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveWidget(w.id, -1)}
                  aria-label={`Move ${widgetLabels[w.id]} up`}
                  className="p-1.5 rounded-lg hover:bg-[var(--surface-hover)] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === sortedWidgets.length - 1}
                  onClick={() => moveWidget(w.id, 1)}
                  aria-label={`Move ${widgetLabels[w.id]} down`}
                  className="p-1.5 rounded-lg hover:bg-[var(--surface-hover)] disabled:opacity-30 cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleWidgetVisibility(w.id)}
                  aria-label={w.visible ? `Hide ${widgetLabels[w.id]}` : `Show ${widgetLabels[w.id]}`}
                  className="p-1.5 rounded-lg hover:bg-[var(--surface-hover)] cursor-pointer"
                >
                  {w.visible ? (
                    <Eye className="w-3.5 h-3.5 text-[var(--text-primary)]" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  )}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </ModalDialog>
    </div>
  );
}
