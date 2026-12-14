import React, { useEffect, useState } from 'react';
import {
  Check,
  Plus,
  Trash2,
  Star,
  Play,
  Pause,
  RotateCcw,
  SkipForward,
  Pencil,
  Archive,
  ArchiveRestore,
} from 'lucide-react';
import type {
  AppState,
  Goal,
  Habit,
  HabitFrequency,
  PriorityLevel,
  Task,
  TaskStatus,
} from '../types/os';
import {
  addDays,
  calculateHabitStreak,
  deleteHabitWithCleanup,
  deleteTaskWithCleanup,
  getTodayDateStr,
} from '../utils/analytics';
import { t } from '../i18n/translations';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  FieldLabel,
  ModalDialog,
  SectionHeader,
  SegmentedControl,
  inputClassName,
} from '../components/ui/Primitives';

interface LifeSystemViewProps {
  state: AppState;
  onUpdate: (updater: (prev: AppState) => AppState) => void;
  timer: {
    secondsLeft: number;
    durationMinutes: number;
    running: boolean;
    label: string;
    setRunning: (r: boolean) => void;
    setLabel: (l: string) => void;
    selectPreset: (m: number) => void;
    reset: () => void;
    completeNow: () => void;
  };
}

export function LifeSystemView({ state, onUpdate, timer }: LifeSystemViewProps) {
  const lang = state.settings.language;
  const [tab, setTab] = useState<'today' | 'habits' | 'goals' | 'calendar' | 'reflection'>('today');
  const [taskFilter, setTaskFilter] = useState<'open' | 'top3' | 'completed' | 'all'>('open');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState<PriorityLevel>('medium');
  const [taskMinutes, setTaskMinutes] = useState(30);
  const [taskDue, setTaskDue] = useState('');
  const [taskProject, setTaskProject] = useState('');
  const [taskError, setTaskError] = useState('');

  // Habit modal
  const [habitModalOpen, setHabitModalOpen] = useState(false);
  const [habitTitle, setHabitTitle] = useState('');
  const [habitCategory, setHabitCategory] = useState('Execution');
  const [habitFreq, setHabitFreq] = useState<HabitFrequency>('daily');
  const [habitTarget, setHabitTarget] = useState(5);
  const [skipNoteModal, setSkipNoteModal] = useState<{ habitId: string; title: string } | null>(null);
  const [skipReason, setSkipReason] = useState('');

  // Goal modal
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTimeframe, setGoalTimeframe] = useState<Goal['timeframe']>('weekly');
  const [goalTarget, setGoalTarget] = useState(3);
  const [goalUnit, setGoalUnit] = useState('milestones');

  // Edit modals & archive filter
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [showArchivedHabits, setShowArchivedHabits] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);

  // Confirm delete
  const [deleteTarget, setDeleteTarget] = useState<{ kind: 'task' | 'habit' | 'goal'; id: string } | null>(null);

  const today = getTodayDateStr();

  // Reflection state synced with today's DailyReview
  const todayReview = state.dailyReviews.find((r) => r.date === today);
  const [energyLevel, setEnergyLevel] = useState(todayReview?.energyLevel ?? 4);
  const [productivityRating, setProductivityRating] = useState(todayReview?.productivityRating ?? 4);
  const [wins, setWins] = useState(todayReview?.wins ?? '');
  const [reflection, setReflection] = useState(todayReview?.reflection ?? '');
  const [reflectionSaved, setReflectionSaved] = useState(false);

  useEffect(() => {
    setEnergyLevel(todayReview?.energyLevel ?? 4);
    setProductivityRating(todayReview?.productivityRating ?? 4);
    setWins(todayReview?.wins ?? '');
    setReflection(todayReview?.reflection ?? '');
  }, [todayReview]);

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) {
      setTaskError(t(lang, 'qc_title_required'));
      return;
    }
    const now = new Date().toISOString();
    const newTask: Task = {
      id: `task-${Date.now()}`,
      title: taskTitle.trim(),
      status: 'todo',
      priority: taskPriority,
      isTopThree: false,
      dueDate: taskDue || undefined,
      scheduledDate: today,
      estimatedMinutes: Math.max(5, taskMinutes),
      projectId: taskProject || undefined,
      postponedCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    onUpdate((prev) => ({ ...prev, tasks: [newTask, ...prev.tasks] }));
    setTaskTitle('');
    setTaskDue('');
    setTaskError('');
  };

  const toggleTopThree = (taskId: string) => {
    const currentTop3 = state.tasks.filter((item) => item.isTopThree && item.status !== 'completed');
    const target = state.tasks.find((item) => item.id === taskId);
    if (!target) return;
    if (!target.isTopThree && currentTop3.length >= 3) {
      setTaskError(t(lang, 'qc_top3_limit'));
      return;
    }
    setTaskError('');
    onUpdate((prev) => ({
      ...prev,
      tasks: prev.tasks.map((item) =>
        item.id === taskId ? { ...item, isTopThree: !item.isTopThree, updatedAt: new Date().toISOString() } : item
      ),
    }));
  };

  const toggleTaskCompleted = (taskId: string) => {
    const now = new Date().toISOString();
    onUpdate((prev) => ({
      ...prev,
      tasks: prev.tasks.map((item) => {
        if (item.id !== taskId) return item;
        const done = item.status !== 'completed';
        return {
          ...item,
          status: done ? 'completed' : 'todo',
          completedAt: done ? now : undefined,
          updatedAt: now,
        };
      }),
    }));
  };

  const postponeTask = (taskId: string) => {
    const tomorrow = addDays(today, 1);
    onUpdate((prev) => ({
      ...prev,
      tasks: prev.tasks.map((item) =>
        item.id === taskId
          ? {
              ...item,
              scheduledDate: tomorrow,
              postponedCount: item.postponedCount + 1,
              updatedAt: new Date().toISOString(),
            }
          : item
      ),
    }));
  };

  const filteredTasks = state.tasks.filter((item) => {
    if (taskFilter === 'open') return item.status !== 'completed';
    if (taskFilter === 'top3') return item.isTopThree;
    if (taskFilter === 'completed') return item.status === 'completed';
    return true;
  });

  const handleAddHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!habitTitle.trim()) return;
    const h: Habit = {
      id: `habit-${Date.now()}`,
      title: habitTitle.trim(),
      category: habitCategory,
      frequency: habitFreq,
      targetPerWeek: habitFreq === 'daily' ? 7 : Math.max(1, Math.min(7, habitTarget)),
      archived: false,
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, habits: [h, ...prev.habits] }));
    setHabitTitle('');
    setHabitModalOpen(false);
  };

  const logHabitStatus = (habitId: string, status: 'completed' | 'skipped', note?: string) => {
    onUpdate((prev) => {
      const filtered = prev.habitLogs.filter(
        (l) => !(l.habitId === habitId && l.date === today)
      );
      return {
        ...prev,
        habitLogs: [
          ...filtered,
          {
            id: `hl-${Date.now()}`,
            habitId,
            date: today,
            status,
            note,
            createdAt: new Date().toISOString(),
          },
        ],
      };
    });
  };

  const handleAddGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    const now = new Date().toISOString();
    const g: Goal = {
      id: `goal-${Date.now()}`,
      title: goalTitle.trim(),
      timeframe: goalTimeframe,
      category: 'personal',
      targetValue: Math.max(1, goalTarget),
      currentValue: 0,
      unit: goalUnit.trim() || 'units',
      dueDate: addDays(today, goalTimeframe === 'weekly' ? 7 : goalTimeframe === 'monthly' ? 30 : 365),
      status: 'active',
      createdAt: now,
      updatedAt: now,
    };
    onUpdate((prev) => ({ ...prev, goals: [g, ...prev.goals] }));
    setGoalTitle('');
    setGoalModalOpen(false);
  };

  const saveDailyReflection = (e: React.FormEvent) => {
    e.preventDefault();
    const now = new Date().toISOString();
    onUpdate((prev) => {
      const others = prev.dailyReviews.filter((r) => r.date !== today);
      return {
        ...prev,
        dailyReviews: [
          {
            id: todayReview?.id || `dr-${Date.now()}`,
            date: today,
            energyLevel,
            productivityRating,
            wins: wins.trim(),
            reflection: reflection.trim(),
            updatedAt: now,
          },
          ...others,
        ],
      };
    });
    setReflectionSaved(true);
    setTimeout(() => setReflectionSaved(false), 2000);
  };

  const handleSaveTaskEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTask || !editingTask.title.trim()) return;
    const now = new Date().toISOString();
    onUpdate((prev) => ({
      ...prev,
      tasks: prev.tasks.map((item) =>
        item.id === editingTask.id
          ? {
              ...editingTask,
              title: editingTask.title.trim(),
              estimatedMinutes: Math.max(5, Number(editingTask.estimatedMinutes) || 30),
              completedAt:
                editingTask.status === 'completed'
                  ? editingTask.completedAt || now
                  : undefined,
              updatedAt: now,
            }
          : item
      ),
    }));
    setEditingTask(null);
  };

  const handleSaveHabitEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHabit || !editingHabit.title.trim()) return;
    onUpdate((prev) => ({
      ...prev,
      habits: prev.habits.map((h) =>
        h.id === editingHabit.id
          ? {
              ...editingHabit,
              title: editingHabit.title.trim(),
              targetPerWeek:
                editingHabit.frequency === 'daily'
                  ? 7
                  : Math.max(1, Math.min(7, Number(editingHabit.targetPerWeek) || 1)),
            }
          : h
      ),
    }));
    setEditingHabit(null);
  };

  const handleSaveGoalEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGoal || !editingGoal.title.trim()) return;
    onUpdate((prev) => ({
      ...prev,
      goals: prev.goals.map((g) =>
        g.id === editingGoal.id
          ? {
              ...editingGoal,
              title: editingGoal.title.trim(),
              targetValue: Math.max(1, Number(editingGoal.targetValue) || 1),
              currentValue: Math.max(0, Number(editingGoal.currentValue) || 0),
              updatedAt: new Date().toISOString(),
            }
          : g
      ),
    }));
    setEditingGoal(null);
  };

  const mins = String(Math.floor(timer.secondsLeft / 60)).padStart(2, '0');
  const secs = String(timer.secondsLeft % 60).padStart(2, '0');
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(today, i));

  return (
    <div className="space-y-8">
      <SectionHeader
        title={t(lang, 'life_title')}
        subtitle={t(lang, 'life_subtitle')}
        action={
          <SegmentedControl
            value={tab}
            onChange={setTab}
            options={[
              { id: 'today', label: t(lang, 'life_tab_today') },
              { id: 'habits', label: t(lang, 'life_tab_habits') },
              { id: 'goals', label: t(lang, 'life_tab_goals') },
              { id: 'calendar', label: t(lang, 'life_tab_calendar') },
              { id: 'reflection', label: t(lang, 'life_tab_reflection') },
            ]}
          />
        }
      />

      {tab === 'today' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-5">
            {/* Add Task Form */}
            <form
              onSubmit={handleAddTask}
              className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-5 space-y-3"
            >
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={taskTitle}
                  onChange={(e) => {
                    setTaskTitle(e.target.value);
                    if (taskError) setTaskError('');
                  }}
                  placeholder={t(lang, 'task_placeholder')}
                  aria-label="New task title"
                  className={inputClassName}
                />
                <Button type="submit" variant="primary">
                  <Plus className="w-4 h-4" />
                  <span>{t(lang, 'add_task')}</span>
                </Button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <select
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value as PriorityLevel)}
                  aria-label="Task priority"
                  className={inputClassName}
                >
                  <option value="low">{t(lang, 'prio_low')}</option>
                  <option value="medium">{t(lang, 'prio_medium')}</option>
                  <option value="high">{t(lang, 'prio_high')}</option>
                  <option value="critical">{t(lang, 'prio_critical')}</option>
                </select>
                <input
                  type="number"
                  min={5}
                  max={240}
                  value={taskMinutes}
                  onChange={(e) => setTaskMinutes(Number(e.target.value))}
                  aria-label="Estimated minutes"
                  className={inputClassName}
                />
                <input
                  type="date"
                  value={taskDue}
                  onChange={(e) => setTaskDue(e.target.value)}
                  aria-label="Due date"
                  className={inputClassName}
                />
                <select
                  value={taskProject}
                  onChange={(e) => setTaskProject(e.target.value)}
                  aria-label="Link project"
                  className={inputClassName}
                >
                  <option value="">{t(lang, 'none')}</option>
                  {state.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              {taskError && <p className="text-xs text-[var(--semantic-danger)]">{taskError}</p>}
            </form>

            {/* Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <SegmentedControl
                value={taskFilter}
                onChange={setTaskFilter}
                options={[
                  { id: 'open', label: t(lang, 'filter_open') },
                  { id: 'top3', label: t(lang, 'filter_top3') },
                  { id: 'completed', label: t(lang, 'filter_completed') },
                  { id: 'all', label: t(lang, 'filter_all') },
                ]}
              />
              <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                {filteredTasks.length} {t(lang, 'tasks_count')}
              </span>
            </div>

            {/* Task List */}
            {filteredTasks.length === 0 ? (
              <EmptyState
                title={t(lang, 'empty_tasks')}
                description={t(lang, 'empty_tasks_desc')}
              />
            ) : (
              <div className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl divide-y divide-[var(--border-subtle)]">
                {filteredTasks.map((task) => {
                  const project = state.projects.find((p) => p.id === task.projectId);
                  return (
                    <div
                      key={task.id}
                      className="p-4 sm:px-5 flex items-start justify-between gap-4 hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => toggleTaskCompleted(task.id)}
                          aria-label={`Mark ${task.title} complete`}
                          className={`mt-0.5 w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                            task.status === 'completed'
                              ? 'bg-[var(--semantic-success)] border-[var(--semantic-success)] text-[#111214]'
                              : 'border-[var(--border-strong)] hover:border-[var(--accent-primary)]'
                          }`}
                        >
                          {task.status === 'completed' && <Check className="w-3 h-3" />}
                        </button>
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-medium ${
                              task.status === 'completed'
                                ? 'line-through text-[var(--text-muted)]'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {task.title}
                          </p>
                          <p className="mt-1 text-xs text-[var(--text-secondary)]">
                            <span>{t(lang, `prio_${task.priority}`)}</span>
                            {project && <span> · {project.name}</span>}
                            <span className="font-mono tabular-nums"> · {task.estimatedMinutes}m</span>
                            {task.dueDate && (
                              <span
                                className={`font-mono tabular-nums ${
                                  task.dueDate < today && task.status !== 'completed'
                                    ? ' text-[var(--semantic-danger)]'
                                    : ''
                                }`}
                              >
                                {' '}
                                · {task.dueDate}
                              </span>
                            )}
                            {task.postponedCount > 0 && (
                              <span className="text-[var(--semantic-warning)]">
                                {' '}
                                · {task.postponedCount}x
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setEditingTask(task)}
                          aria-label={`Edit ${task.title}`}
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        {task.status !== 'completed' && (
                          <>
                            <button
                              type="button"
                              onClick={() => toggleTopThree(task.id)}
                              aria-label={`Pin ${task.title} as Top 3`}
                              className={`p-1.5 rounded-lg hover:bg-[var(--surface-hover)] cursor-pointer ${
                                task.isTopThree ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
                              }`}
                            >
                              <Star className="w-4 h-4" fill={task.isTopThree ? 'currentColor' : 'none'} />
                            </button>
                            <button
                              type="button"
                              onClick={() => postponeTask(task.id)}
                              aria-label={`Postpone ${task.title} to tomorrow`}
                              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                            >
                              <SkipForward className="w-4 h-4" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ kind: 'task', id: task.id })}
                          aria-label={`Delete ${task.title}`}
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--semantic-danger)] hover:bg-[var(--surface-hover)] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Focus Timer & Recent Focus Log */}
          <div className="space-y-6">
            <section className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                  {t(lang, 'focus_timer_title')}
                </h2>
                <div className="flex items-center gap-1 bg-[var(--surface-secondary)] p-0.5 rounded-lg border border-[var(--border-subtle)]">
                  {[25, 45, 60].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => timer.selectPreset(m)}
                      className={`px-2 py-1 text-[11px] font-mono tabular-nums rounded-md cursor-pointer ${
                        timer.durationMinutes === m
                          ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>
              <div className="text-center py-2">
                <p className="font-mono tabular-nums text-4xl font-semibold text-[var(--text-primary)]">
                  {mins}:{secs}
                </p>
                <input
                  type="text"
                  value={timer.label}
                  onChange={(e) => timer.setLabel(e.target.value)}
                  aria-label="Focus session subject"
                  className={`${inputClassName} mt-3 text-center text-xs`}
                />
              </div>
              <div className="flex items-center justify-center gap-2">
                <Button variant="primary" size="sm" onClick={() => timer.setRunning(!timer.running)}>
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

            <section className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6">
              <h3 className="font-display text-sm font-semibold text-[var(--text-primary)] mb-3">
                {t(lang, 'recent_focus_log')}
              </h3>
              {state.focusSessions.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">{t(lang, 'no_focus_sessions')}</p>
              ) : (
                <ul className="divide-y divide-[var(--border-subtle)]">
                  {state.focusSessions.slice(0, 5).map((fs) => (
                    <li key={fs.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <span className="truncate text-[var(--text-primary)]">{fs.label}</span>
                      <span className="font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                        {fs.durationMinutes}m
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}

      {tab === 'habits' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[var(--text-secondary)]">{t(lang, 'habits_subtitle')}</p>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowArchivedHabits(!showArchivedHabits)}
              >
                {showArchivedHabits ? t(lang, 'hide_archived') : t(lang, 'show_archived')}
              </Button>
              <Button variant="primary" size="sm" onClick={() => setHabitModalOpen(true)}>
                <Plus className="w-3.5 h-3.5" />
                <span>{t(lang, 'add_habit')}</span>
              </Button>
            </div>
          </div>

          <div className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl divide-y divide-[var(--border-subtle)]">
            {state.habits
              .filter((h) => (showArchivedHabits ? true : !h.archived))
              .map((habit) => {
                const todayLog = state.habitLogs.find(
                  (l) => l.habitId === habit.id && l.date === today
                );
                const streak = calculateHabitStreak(habit, state.habitLogs, today);
                return (
                  <div
                    key={habit.id}
                    className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div>
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        {habit.title}
                        {habit.archived && (
                          <span className="ms-2 text-[11px] font-normal text-[var(--text-muted)]">
                            ({t(lang, 'archive')})
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] mt-1">
                        {habit.category} · {habit.frequency} · {habit.targetPerWeek}/wk ·{' '}
                        <span className="font-mono tabular-nums">
                          {streak.completedLast7Days}/7 · {streak.currentStreak}d
                        </span>
                      </p>
                      {todayLog?.status === 'skipped' && todayLog.note && (
                        <p className="text-xs text-[var(--semantic-warning)] mt-1">{todayLog.note}</p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {!habit.archived && (
                        <>
                          <Button
                            variant={todayLog?.status === 'completed' ? 'primary' : 'secondary'}
                            size="sm"
                            onClick={() => logHabitStatus(habit.id, 'completed')}
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>
                              {todayLog?.status === 'completed'
                                ? t(lang, 'completed_label')
                                : t(lang, 'done_today')}
                            </span>
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              setSkipNoteModal({ habitId: habit.id, title: habit.title });
                              setSkipReason('');
                            }}
                          >
                            {t(lang, 'skip_with_note')}
                          </Button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => setEditingHabit(habit)}
                        aria-label={`Edit ${habit.title}`}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdate((prev) => ({
                            ...prev,
                            habits: prev.habits.map((h) =>
                              h.id === habit.id ? { ...h, archived: !h.archived } : h
                            ),
                          }))
                        }
                        aria-label={habit.archived ? `Restore ${habit.title}` : `Archive ${habit.title}`}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        {habit.archived ? (
                          <ArchiveRestore className="w-4 h-4" />
                        ) : (
                          <Archive className="w-4 h-4" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: 'habit', id: habit.id })}
                        aria-label={`Delete ${habit.title}`}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--semantic-danger)] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {tab === 'goals' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[var(--text-secondary)]">{t(lang, 'goals_subtitle')}</p>
            <Button variant="primary" size="sm" onClick={() => setGoalModalOpen(true)}>
              <Plus className="w-3.5 h-3.5" />
              <span>{t(lang, 'add_goal')}</span>
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {state.goals.map((goal) => {
              const pct = Math.min(
                100,
                Math.round((goal.currentValue / Math.max(1, goal.targetValue)) * 100)
              );
              return (
                <div
                  key={goal.id}
                  className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-[var(--text-secondary)] capitalize">
                        {goal.timeframe} · {goal.status} · {goal.dueDate}
                      </p>
                      <h3 className="text-base font-semibold text-[var(--text-primary)] mt-1">
                        {goal.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEditingGoal(goal)}
                        aria-label={`Edit goal ${goal.title}`}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget({ kind: 'goal', id: goal.id })}
                        aria-label={`Delete goal ${goal.title}`}
                        className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--semantic-danger)] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="w-full h-1.5 bg-[var(--surface-secondary)] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[var(--semantic-success)] transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono tabular-nums text-[var(--text-secondary)]">
                      {goal.currentValue} / {goal.targetValue} {goal.unit} ({pct}%)
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        onUpdate((prev) => ({
                          ...prev,
                          goals: prev.goals.map((g) => {
                            if (g.id !== goal.id) return g;
                            const nextVal = Math.min(g.targetValue, g.currentValue + 1);
                            return {
                              ...g,
                              currentValue: nextVal,
                              status: nextVal >= g.targetValue ? 'achieved' : g.status,
                              updatedAt: new Date().toISOString(),
                            };
                          }),
                        }))
                      }
                    >
                      +1 {goal.unit}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'calendar' && (
        <div className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6">
          <h2 className="font-display text-base font-semibold text-[var(--text-primary)] mb-5">
            {t(lang, 'schedule_title')}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
            {weekDays.map((day) => {
              const dayTasks = state.tasks.filter(
                (item) => item.dueDate === day || item.scheduledDate === day
              );
              const dayMilestones = state.projects.flatMap((p) =>
                p.milestones
                  .filter((m) => m.dueDate === day)
                  .map((m) => ({ ...m, projectName: p.name }))
              );
              return (
                <div
                  key={day}
                  className={`p-3.5 rounded-xl border ${
                    day === today
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--surface-secondary)]/60'
                  }`}
                >
                  <p className="text-xs font-mono tabular-nums font-semibold text-[var(--text-primary)]">
                    {day === today ? `${day} · ${t(lang, 'today_label')}` : day}
                  </p>
                  <div className="mt-2.5 space-y-1.5">
                    {dayTasks.length === 0 && dayMilestones.length === 0 ? (
                      <p className="text-[11px] text-[var(--text-muted)]">{t(lang, 'open_day')}</p>
                    ) : (
                      <>
                        {dayTasks.map((item) => (
                          <div
                            key={item.id}
                            className="text-xs p-2 rounded-lg bg-[var(--surface-primary)] border border-[var(--border-subtle)] text-[var(--text-primary)]"
                          >
                            <p className={`truncate ${item.status === 'completed' ? 'line-through opacity-55' : ''}`}>
                              {item.title}
                            </p>
                          </div>
                        ))}
                        {dayMilestones.map((m) => (
                          <div
                            key={m.id}
                            className="text-xs p-2 rounded-lg bg-[var(--semantic-success-soft)] text-[var(--semantic-success)]"
                          >
                            <p className="truncate font-medium">
                              {m.projectName}: {m.title}
                            </p>
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'reflection' && (
        <form
          onSubmit={saveDailyReflection}
          className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6 max-w-2xl space-y-5"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              {t(lang, 'daily_review_title')} ({today})
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              {t(lang, 'daily_review_subtitle')}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <FieldLabel htmlFor="energy-range">
                {t(lang, 'energy_level')}: {energyLevel}
              </FieldLabel>
              <input
                id="energy-range"
                type="range"
                min={1}
                max={5}
                value={energyLevel}
                onChange={(e) => setEnergyLevel(Number(e.target.value))}
                className="w-full accent-[var(--accent-primary)]"
              />
            </div>
            <div>
              <FieldLabel htmlFor="prod-range">
                {t(lang, 'focus_rating')}: {productivityRating}
              </FieldLabel>
              <input
                id="prod-range"
                type="range"
                min={1}
                max={5}
                value={productivityRating}
                onChange={(e) => setProductivityRating(Number(e.target.value))}
                className="w-full accent-[var(--semantic-success)]"
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="daily-wins">{t(lang, 'daily_wins_q')}</FieldLabel>
            <textarea
              id="daily-wins"
              rows={3}
              value={wins}
              onChange={(e) => setWins(e.target.value)}
              className={inputClassName}
            />
          </div>

          <div>
            <FieldLabel htmlFor="daily-reflection">{t(lang, 'daily_reflection_q')}</FieldLabel>
            <textarea
              id="daily-reflection"
              rows={3}
              value={reflection}
              onChange={(e) => setReflection(e.target.value)}
              className={inputClassName}
            />
          </div>

          <div className="flex items-center gap-3">
            <Button type="submit" variant="primary">
              {t(lang, 'save_daily_review')}
            </Button>
            {reflectionSaved && (
              <span className="text-xs text-[var(--semantic-success)] font-medium">
                {t(lang, 'saved_for')} {today}
              </span>
            )}
          </div>
        </form>
      )}

      {/* Modals */}
      <ModalDialog
        open={habitModalOpen}
        onClose={() => setHabitModalOpen(false)}
        title={t(lang, 'create_habit_title')}
      >
        <form onSubmit={handleAddHabit} className="space-y-4">
          <div>
            <FieldLabel htmlFor="habit-title">{t(lang, 'title_label')}</FieldLabel>
            <input
              id="habit-title"
              type="text"
              required
              value={habitTitle}
              onChange={(e) => setHabitTitle(e.target.value)}
              placeholder="e.g., 45m Deep AI Coding"
              className={inputClassName}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="habit-cat">{t(lang, 'category_label')}</FieldLabel>
              <input
                id="habit-cat"
                type="text"
                value={habitCategory}
                onChange={(e) => setHabitCategory(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="habit-freq">Schedule</FieldLabel>
              <select
                id="habit-freq"
                value={habitFreq}
                onChange={(e) => setHabitFreq(e.target.value as HabitFrequency)}
                className={inputClassName}
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="custom">Custom</option>
              </select>
            </div>
          </div>
          {habitFreq !== 'daily' && (
            <div>
              <FieldLabel htmlFor="habit-target">Target Days per Week</FieldLabel>
              <input
                id="habit-target"
                type="number"
                min={1}
                max={7}
                value={habitTarget}
                onChange={(e) => setHabitTarget(Number(e.target.value))}
                className={inputClassName}
              />
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setHabitModalOpen(false)}>
              {t(lang, 'cancel')}
            </Button>
            <Button type="submit" variant="primary">
              {t(lang, 'save')}
            </Button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(skipNoteModal)}
        onClose={() => setSkipNoteModal(null)}
        title={t(lang, 'skip_habit_title')}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (skipNoteModal) {
              logHabitStatus(
                skipNoteModal.habitId,
                'skipped',
                skipReason.trim() || 'Intentional rest / schedule adjustment'
              );
              setSkipNoteModal(null);
            }
          }}
          className="space-y-4"
        >
          <div>
            <FieldLabel htmlFor="skip-reason">{skipNoteModal?.title}</FieldLabel>
            <input
              id="skip-reason"
              type="text"
              value={skipReason}
              onChange={(e) => setSkipReason(e.target.value)}
              placeholder="e.g., University Telecom lab deadline, planned rest"
              className={inputClassName}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSkipNoteModal(null)}>
              {t(lang, 'cancel')}
            </Button>
            <Button type="submit" variant="primary">
              {t(lang, 'save')}
            </Button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title={t(lang, 'create_goal_title')}
      >
        <form onSubmit={handleAddGoal} className="space-y-4">
          <div>
            <FieldLabel htmlFor="goal-title">{t(lang, 'title_label')}</FieldLabel>
            <input
              id="goal-title"
              type="text"
              required
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
              placeholder="e.g., Build & evaluate first RAG pipeline"
              className={inputClassName}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <FieldLabel htmlFor="goal-tf">Timeframe</FieldLabel>
              <select
                id="goal-tf"
                value={goalTimeframe}
                onChange={(e) => setGoalTimeframe(e.target.value as Goal['timeframe'])}
                className={inputClassName}
              >
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>
            <div>
              <FieldLabel htmlFor="goal-target">Target</FieldLabel>
              <input
                id="goal-target"
                type="number"
                min={1}
                value={goalTarget}
                onChange={(e) => setGoalTarget(Number(e.target.value))}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="goal-unit">Unit</FieldLabel>
              <input
                id="goal-unit"
                type="text"
                value={goalUnit}
                onChange={(e) => setGoalUnit(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setGoalModalOpen(false)}>
              {t(lang, 'cancel')}
            </Button>
            <Button type="submit" variant="primary">
              {t(lang, 'save')}
            </Button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(editingTask)}
        onClose={() => setEditingTask(null)}
        title={t(lang, 'edit_task_title')}
      >
        {editingTask && (
          <form onSubmit={handleSaveTaskEdit} className="space-y-4">
            <div>
              <FieldLabel htmlFor="et-title">{t(lang, 'title_label')}</FieldLabel>
              <input
                id="et-title"
                type="text"
                required
                value={editingTask.title}
                onChange={(e) => setEditingTask({ ...editingTask, title: e.target.value })}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="et-desc">{t(lang, 'details_label')}</FieldLabel>
              <textarea
                id="et-desc"
                rows={2}
                value={editingTask.description || ''}
                onChange={(e) => setEditingTask({ ...editingTask, description: e.target.value })}
                className={inputClassName}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="et-prio">{t(lang, 'priority_label')}</FieldLabel>
                <select
                  id="et-prio"
                  value={editingTask.priority}
                  onChange={(e) =>
                    setEditingTask({ ...editingTask, priority: e.target.value as PriorityLevel })
                  }
                  className={inputClassName}
                >
                  <option value="low">{t(lang, 'prio_low')}</option>
                  <option value="medium">{t(lang, 'prio_medium')}</option>
                  <option value="high">{t(lang, 'prio_high')}</option>
                  <option value="critical">{t(lang, 'prio_critical')}</option>
                </select>
              </div>
              <div>
                <FieldLabel htmlFor="et-status">{t(lang, 'status_label')}</FieldLabel>
                <select
                  id="et-status"
                  value={editingTask.status}
                  onChange={(e) =>
                    setEditingTask({ ...editingTask, status: e.target.value as TaskStatus })
                  }
                  className={inputClassName}
                >
                  <option value="backlog">{t(lang, 'status_backlog')}</option>
                  <option value="todo">{t(lang, 'status_todo')}</option>
                  <option value="in_progress">{t(lang, 'status_in_progress')}</option>
                  <option value="review">{t(lang, 'status_review')}</option>
                  <option value="completed">{t(lang, 'status_completed')}</option>
                </select>
              </div>
              <div>
                <FieldLabel htmlFor="et-min">{t(lang, 'duration_min')}</FieldLabel>
                <input
                  id="et-min"
                  type="number"
                  min={5}
                  max={240}
                  value={editingTask.estimatedMinutes}
                  onChange={(e) =>
                    setEditingTask({ ...editingTask, estimatedMinutes: Number(e.target.value) })
                  }
                  className={inputClassName}
                />
              </div>
              <div>
                <FieldLabel htmlFor="et-due">Due Date</FieldLabel>
                <input
                  id="et-due"
                  type="date"
                  value={editingTask.dueDate || ''}
                  onChange={(e) =>
                    setEditingTask({ ...editingTask, dueDate: e.target.value || undefined })
                  }
                  className={inputClassName}
                />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="et-proj">{t(lang, 'qc_link_project')}</FieldLabel>
              <select
                id="et-proj"
                value={editingTask.projectId || ''}
                onChange={(e) =>
                  setEditingTask({ ...editingTask, projectId: e.target.value || undefined })
                }
                className={inputClassName}
              >
                <option value="">{t(lang, 'none')}</option>
                {state.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditingTask(null)}>
                {t(lang, 'cancel')}
              </Button>
              <Button type="submit" variant="primary">
                {t(lang, 'save_changes')}
              </Button>
            </div>
          </form>
        )}
      </ModalDialog>

      <ModalDialog
        open={Boolean(editingHabit)}
        onClose={() => setEditingHabit(null)}
        title={t(lang, 'edit_habit_title')}
      >
        {editingHabit && (
          <form onSubmit={handleSaveHabitEdit} className="space-y-4">
            <div>
              <FieldLabel htmlFor="eh-title">{t(lang, 'title_label')}</FieldLabel>
              <input
                id="eh-title"
                type="text"
                required
                value={editingHabit.title}
                onChange={(e) => setEditingHabit({ ...editingHabit, title: e.target.value })}
                className={inputClassName}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="eh-cat">{t(lang, 'category_label')}</FieldLabel>
                <input
                  id="eh-cat"
                  type="text"
                  value={editingHabit.category}
                  onChange={(e) => setEditingHabit({ ...editingHabit, category: e.target.value })}
                  className={inputClassName}
                />
              </div>
              <div>
                <FieldLabel htmlFor="eh-freq">Schedule</FieldLabel>
                <select
                  id="eh-freq"
                  value={editingHabit.frequency}
                  onChange={(e) =>
                    setEditingHabit({
                      ...editingHabit,
                      frequency: e.target.value as HabitFrequency,
                    })
                  }
                  className={inputClassName}
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="custom">Custom</option>
                </select>
              </div>
            </div>
            {editingHabit.frequency !== 'daily' && (
              <div>
                <FieldLabel htmlFor="eh-target">Target Days per Week</FieldLabel>
                <input
                  id="eh-target"
                  type="number"
                  min={1}
                  max={7}
                  value={editingHabit.targetPerWeek}
                  onChange={(e) =>
                    setEditingHabit({ ...editingHabit, targetPerWeek: Number(e.target.value) })
                  }
                  className={inputClassName}
                />
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditingHabit(null)}>
                {t(lang, 'cancel')}
              </Button>
              <Button type="submit" variant="primary">
                {t(lang, 'save_changes')}
              </Button>
            </div>
          </form>
        )}
      </ModalDialog>

      <ModalDialog
        open={Boolean(editingGoal)}
        onClose={() => setEditingGoal(null)}
        title={t(lang, 'edit_goal_title')}
      >
        {editingGoal && (
          <form onSubmit={handleSaveGoalEdit} className="space-y-4">
            <div>
              <FieldLabel htmlFor="eg-title">{t(lang, 'title_label')}</FieldLabel>
              <input
                id="eg-title"
                type="text"
                required
                value={editingGoal.title}
                onChange={(e) => setEditingGoal({ ...editingGoal, title: e.target.value })}
                className={inputClassName}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="eg-status">{t(lang, 'status_label')}</FieldLabel>
                <select
                  id="eg-status"
                  value={editingGoal.status}
                  onChange={(e) =>
                    setEditingGoal({
                      ...editingGoal,
                      status: e.target.value as Goal['status'],
                    })
                  }
                  className={inputClassName}
                >
                  <option value="active">Active</option>
                  <option value="achieved">Achieved</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              <div>
                <FieldLabel htmlFor="eg-tf">Timeframe</FieldLabel>
                <select
                  id="eg-tf"
                  value={editingGoal.timeframe}
                  onChange={(e) =>
                    setEditingGoal({
                      ...editingGoal,
                      timeframe: e.target.value as Goal['timeframe'],
                    })
                  }
                  className={inputClassName}
                >
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>
              <div>
                <FieldLabel htmlFor="eg-curr">Current Progress</FieldLabel>
                <input
                  id="eg-curr"
                  type="number"
                  min={0}
                  value={editingGoal.currentValue}
                  onChange={(e) =>
                    setEditingGoal({ ...editingGoal, currentValue: Number(e.target.value) })
                  }
                  className={inputClassName}
                />
              </div>
              <div>
                <FieldLabel htmlFor="eg-target">Target</FieldLabel>
                <input
                  id="eg-target"
                  type="number"
                  min={1}
                  value={editingGoal.targetValue}
                  onChange={(e) =>
                    setEditingGoal({ ...editingGoal, targetValue: Number(e.target.value) })
                  }
                  className={inputClassName}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditingGoal(null)}>
                {t(lang, 'cancel')}
              </Button>
              <Button type="submit" variant="primary">
                {t(lang, 'save_changes')}
              </Button>
            </div>
          </form>
        )}
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t(lang, 'confirm_delete_title')}
        description={t(lang, 'confirm_delete_desc')}
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (!deleteTarget) return;
          if (deleteTarget.kind === 'task') {
            onUpdate((prev) => deleteTaskWithCleanup(prev, deleteTarget.id));
          } else if (deleteTarget.kind === 'habit') {
            onUpdate((prev) => deleteHabitWithCleanup(prev, deleteTarget.id));
          } else if (deleteTarget.kind === 'goal') {
            onUpdate((prev) => ({
              ...prev,
              goals: prev.goals.filter((g) => g.id !== deleteTarget.id),
            }));
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
