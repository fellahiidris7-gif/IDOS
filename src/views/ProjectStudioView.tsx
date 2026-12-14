import React, { useState } from 'react';
import { Plus, Check, ArrowRight, Trash2, Pencil, ExternalLink } from 'lucide-react';
import type {
  AppState,
  IdeaInboxItem,
  PriorityLevel,
  Project,
  ProjectStatus,
  Task,
  TaskStatus,
} from '../types/os';
import {
  addDays,
  calculateProjectHealth,
  deleteProjectWithCleanup,
  deleteTaskWithCleanup,
  getTodayDateStr,
  isSafeHttpUrl,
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

interface ProjectStudioViewProps {
  state: AppState;
  onUpdate: (updater: (prev: AppState) => AppState) => void;
}

export function ProjectStudioView({ state, onUpdate }: ProjectStudioViewProps) {
  const lang = state.settings.language;
  const [tab, setTab] = useState<'overview' | 'kanban' | 'ideas'>('overview');
  const [selectedProjectId, setSelectedProjectId] = useState<string>(state.projects[0]?.id || '');
  const [kanbanProjectFilter, setKanbanProjectFilter] = useState<string>('all');

  // New project modal
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [projName, setProjName] = useState('');
  const [projCategory, setProjCategory] = useState('AI Product');
  const [projVision, setProjVision] = useState('');
  const [projProblem, setProjProblem] = useState('');
  const [projAudience, setProjAudience] = useState('');

  // Milestone / Blocker / Decision inputs
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneDate, setNewMilestoneDate] = useState('');
  const [newBlocker, setNewBlocker] = useState('');
  const [newDecision, setNewDecision] = useState('');
  const [newDecisionRationale, setNewDecisionRationale] = useState('');

  // Kanban task modal & edit modal
  const [newKanbanTaskOpen, setNewKanbanTaskOpen] = useState(false);
  const [kTitle, setKTitle] = useState('');
  const [kProjectId, setKProjectId] = useState(state.projects[0]?.id || '');
  const [kPriority, setKPriority] = useState<PriorityLevel>('medium');
  const [kStatus, setKStatus] = useState<TaskStatus>('todo');
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  // Project resources input
  const [newResTitle, setNewResTitle] = useState('');
  const [newResUrl, setNewResUrl] = useState('');
  const [newResError, setNewResError] = useState('');

  // Idea Inbox
  const [ideaTitle, setIdeaTitle] = useState('');
  const [ideaDesc, setIdeaDesc] = useState('');
  const [ideaCat, setIdeaCat] = useState('AI Product');

  // Confirm delete
  const [deleteProjectId, setDeleteProjectId] = useState<string | null>(null);

  const today = getTodayDateStr();
  const activeProject =
    state.projects.find((p) => p.id === selectedProjectId) || state.projects[0];

  const kanbanColumns: Array<{ id: TaskStatus; label: string }> = [
    { id: 'backlog', label: t(lang, 'status_backlog') },
    { id: 'todo', label: t(lang, 'status_todo') },
    { id: 'in_progress', label: t(lang, 'status_in_progress') },
    { id: 'review', label: t(lang, 'status_review') },
    { id: 'completed', label: t(lang, 'status_completed') },
  ];

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!projName.trim()) return;
    const now = new Date().toISOString();
    const id = `proj-${Date.now()}`;
    const newProj: Project = {
      id,
      name: projName.trim(),
      category: projCategory.trim() || 'General',
      status: 'active',
      priority: 'medium',
      vision: projVision.trim(),
      problem: projProblem.trim(),
      objectives: [],
      targetAudience: projAudience.trim(),
      nextMilestone: 'Define initial deliverable',
      deadline: addDays(today, 30),
      notes: '',
      attachments: [],
      blockers: [],
      milestones: [],
      resources: [],
      decisions: [],
      activity: [{ id: `pa-${Date.now()}`, timestamp: now, summary: 'Project initialized' }],
      createdAt: now,
      updatedAt: now,
    };
    onUpdate((prev) => ({ ...prev, projects: [...prev.projects, newProj] }));
    setSelectedProjectId(id);
    setProjName('');
    setProjVision('');
    setProjProblem('');
    setProjAudience('');
    setProjectModalOpen(false);
  };

  const updateProjectField = (projectId: string, updater: (p: Project) => Project) => {
    const now = new Date().toISOString();
    onUpdate((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId ? { ...updater(p), updatedAt: now } : p
      ),
    }));
  };

  const moveTaskStatus = (taskId: string, nextStatus: TaskStatus) => {
    const now = new Date().toISOString();
    onUpdate((prev) => ({
      ...prev,
      tasks: prev.tasks.map((item) =>
        item.id === taskId
          ? {
              ...item,
              status: nextStatus,
              completedAt: nextStatus === 'completed' ? now : undefined,
              updatedAt: now,
            }
          : item
      ),
    }));
  };

  const handleCreateKanbanTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kTitle.trim()) return;
    const now = new Date().toISOString();
    const newTask: Task = {
      id: `task-${Date.now()}`,
      title: kTitle.trim(),
      status: kStatus,
      priority: kPriority,
      isTopThree: false,
      estimatedMinutes: 45,
      projectId: kProjectId || undefined,
      postponedCount: 0,
      completedAt: kStatus === 'completed' ? now : undefined,
      createdAt: now,
      updatedAt: now,
    };
    onUpdate((prev) => ({ ...prev, tasks: [newTask, ...prev.tasks] }));
    setKTitle('');
    setNewKanbanTaskOpen(false);
  };

  const handleAddIdea = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ideaTitle.trim()) return;
    const idea: IdeaInboxItem = {
      id: `idea-${Date.now()}`,
      title: ideaTitle.trim(),
      description: ideaDesc.trim(),
      category: ideaCat.trim() || 'General',
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({ ...prev, ideas: [idea, ...prev.ideas] }));
    setIdeaTitle('');
    setIdeaDesc('');
  };

  const promoteIdeaToProject = (idea: IdeaInboxItem) => {
    const now = new Date().toISOString();
    const id = `proj-${Date.now()}`;
    const proj: Project = {
      id,
      name: idea.title,
      category: idea.category,
      status: 'planning',
      priority: 'medium',
      vision: idea.description || idea.title,
      problem: '',
      objectives: [],
      targetAudience: '',
      nextMilestone: 'Scope first deliverable',
      notes: '',
      attachments: [],
      blockers: [],
      milestones: [],
      resources: [],
      decisions: [],
      activity: [{ id: `pa-${Date.now()}`, timestamp: now, summary: 'Promoted from Idea Inbox' }],
      createdAt: now,
      updatedAt: now,
    };
    onUpdate((prev) => ({
      ...prev,
      projects: [...prev.projects, proj],
      ideas: prev.ideas.map((i) => (i.id === idea.id ? { ...i, promotedToProjectId: id } : i)),
    }));
    setSelectedProjectId(id);
    setTab('overview');
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title={t(lang, 'projects_title')}
        subtitle={t(lang, 'projects_subtitle')}
        action={
          <div className="flex flex-wrap items-center gap-2.5">
            <SegmentedControl
              value={tab}
              onChange={setTab}
              options={[
                { id: 'overview', label: t(lang, 'projects_tab_overview') },
                { id: 'kanban', label: t(lang, 'projects_tab_kanban') },
                {
                  id: 'ideas',
                  label: `${t(lang, 'projects_tab_ideas')} (${
                    state.ideas.filter((i) => !i.promotedToProjectId).length
                  })`,
                },
              ]}
            />
            <Button variant="primary" size="sm" onClick={() => setProjectModalOpen(true)}>
              <Plus className="w-3.5 h-3.5" />
              <span>{t(lang, 'add_project')}</span>
            </Button>
          </div>
        }
      />

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {state.projects.map((p) => {
              const health = calculateProjectHealth(p, state.tasks, today);
              const isSelected = activeProject?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedProjectId(p.id)}
                  className={`text-start rounded-2xl p-5 border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[var(--surface-primary)] border-[var(--accent-primary)]'
                      : 'bg-[var(--surface-primary)] border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[var(--text-muted)] truncate">{p.category}</span>
                    <span
                      className={`text-xs font-medium ${
                        health.status === 'healthy'
                          ? 'text-[var(--semantic-success)]'
                          : health.status === 'at_risk'
                          ? 'text-[var(--semantic-warning)]'
                          : 'text-[var(--semantic-danger)]'
                      }`}
                    >
                      {health.status === 'healthy'
                        ? t(lang, 'health_healthy')
                        : health.status === 'at_risk'
                        ? t(lang, 'health_at_risk')
                        : t(lang, 'health_blocked')}
                    </span>
                  </div>
                  <h2 className="font-display text-base font-semibold text-[var(--text-primary)] mt-1.5">
                    {p.name}
                  </h2>
                  <p className="text-xs text-[var(--text-secondary)] mt-1 truncate">
                    {p.nextMilestone}
                  </p>
                  <div className="mt-4 w-full h-1.5 bg-[var(--surface-secondary)] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[var(--semantic-success)] transition-all"
                      style={{ width: `${health.progressPercent}%` }}
                    />
                  </div>
                  <p className="mt-2 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                    {health.progressPercent}% · {p.status}
                  </p>
                </button>
              );
            })}
          </div>

          {activeProject ? (
            (() => {
              const health = calculateProjectHealth(activeProject, state.tasks, today);
              const projTasks = state.tasks.filter((item) => item.projectId === activeProject.id);
              return (
                <div className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[var(--border-subtle)]">
                    <div>
                      <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                        {activeProject.name}
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)] mt-1">
                        {activeProject.category} · {t(lang, 'priority_label')}: {activeProject.priority} ·{' '}
                        <span className="font-mono tabular-nums">{health.progressPercent}%</span>
                      </p>
                      {health.reasons.length > 0 && (
                        <p className="text-xs text-[var(--semantic-warning)] mt-1">
                          {health.reasons.join(' · ')}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={activeProject.status}
                        aria-label="Project status"
                        onChange={(e) =>
                          updateProjectField(activeProject.id, (p) => ({
                            ...p,
                            status: e.target.value as ProjectStatus,
                            activity: [
                              {
                                id: `pa-${Date.now()}`,
                                timestamp: new Date().toISOString(),
                                summary: `Status changed to ${e.target.value}`,
                              },
                              ...p.activity,
                            ],
                          }))
                        }
                        className={inputClassName}
                      >
                        <option value="active">{t(lang, 'proj_active')}</option>
                        <option value="planning">{t(lang, 'proj_planning')}</option>
                        <option value="on_hold">{t(lang, 'proj_on_hold')}</option>
                        <option value="completed">{t(lang, 'proj_completed')}</option>
                        <option value="abandoned">{t(lang, 'proj_abandoned')}</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setDeleteProjectId(activeProject.id)}
                        aria-label={`Delete project ${activeProject.name}`}
                        className="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--semantic-danger)] border border-[var(--border-subtle)] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="space-y-4">
                      <div>
                        <FieldLabel htmlFor="p-vision">{t(lang, 'vision_label')}</FieldLabel>
                        <textarea
                          id="p-vision"
                          rows={2}
                          value={activeProject.vision}
                          onChange={(e) =>
                            updateProjectField(activeProject.id, (p) => ({
                              ...p,
                              vision: e.target.value,
                            }))
                          }
                          className={inputClassName}
                        />
                      </div>
                      <div>
                        <FieldLabel htmlFor="p-problem">{t(lang, 'problem_label')}</FieldLabel>
                        <textarea
                          id="p-problem"
                          rows={2}
                          value={activeProject.problem}
                          onChange={(e) =>
                            updateProjectField(activeProject.id, (p) => ({
                              ...p,
                              problem: e.target.value,
                            }))
                          }
                          className={inputClassName}
                        />
                      </div>
                      <div>
                        <FieldLabel htmlFor="p-audience">{t(lang, 'audience_label')}</FieldLabel>
                        <input
                          id="p-audience"
                          type="text"
                          value={activeProject.targetAudience}
                          onChange={(e) =>
                            updateProjectField(activeProject.id, (p) => ({
                              ...p,
                              targetAudience: e.target.value,
                            }))
                          }
                          className={inputClassName}
                        />
                      </div>
                      <div>
                        <FieldLabel htmlFor="p-next-ms">{t(lang, 'next_milestone_label')}</FieldLabel>
                        <input
                          id="p-next-ms"
                          type="text"
                          value={activeProject.nextMilestone}
                          onChange={(e) =>
                            updateProjectField(activeProject.id, (p) => ({
                              ...p,
                              nextMilestone: e.target.value,
                            }))
                          }
                          className={inputClassName}
                        />
                      </div>
                      <div>
                        <FieldLabel htmlFor="p-notes">{t(lang, 'notes_label')}</FieldLabel>
                        <textarea
                          id="p-notes"
                          rows={3}
                          value={activeProject.notes}
                          onChange={(e) =>
                            updateProjectField(activeProject.id, (p) => ({
                              ...p,
                              notes: e.target.value,
                            }))
                          }
                          className={inputClassName}
                        />
                      </div>
                    </div>

                    <div className="space-y-5">
                      <div>
                        <h3 className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
                          {t(lang, 'milestones_label')}
                        </h3>
                        <ul className="divide-y divide-[var(--border-subtle)] mb-3">
                          {activeProject.milestones.map((ms) => (
                            <li key={ms.id} className="py-2.5 flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  updateProjectField(activeProject.id, (p) => ({
                                    ...p,
                                    milestones: p.milestones.map((m) =>
                                      m.id === ms.id
                                        ? {
                                            ...m,
                                            completed: !m.completed,
                                            completedAt: !m.completed ? today : undefined,
                                          }
                                        : m
                                    ),
                                    activity: [
                                      {
                                        id: `pa-${Date.now()}`,
                                        timestamp: new Date().toISOString(),
                                        summary: `Toggled milestone: ${ms.title}`,
                                      },
                                      ...p.activity,
                                    ],
                                  }))
                                }
                                className="flex items-center gap-2.5 text-start cursor-pointer"
                              >
                                <span
                                  className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 ${
                                    ms.completed
                                      ? 'bg-[var(--semantic-success)] border-[var(--semantic-success)] text-[#111214]'
                                      : 'border-[var(--border-strong)]'
                                  }`}
                                >
                                  {ms.completed && <Check className="w-3 h-3" />}
                                </span>
                                <span
                                  className={`text-sm ${
                                    ms.completed ? 'line-through text-[var(--text-muted)]' : 'text-[var(--text-primary)]'
                                  }`}
                                >
                                  {ms.title}
                                </span>
                              </button>
                              <div className="flex items-center gap-2 shrink-0">
                                <span
                                  className={`text-xs font-mono tabular-nums ${
                                    !ms.completed && ms.dueDate < today
                                      ? 'text-[var(--semantic-danger)]'
                                      : 'text-[var(--text-muted)]'
                                  }`}
                                >
                                  {ms.dueDate}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateProjectField(activeProject.id, (p) => ({
                                      ...p,
                                      milestones: p.milestones.filter((m) => m.id !== ms.id),
                                    }))
                                  }
                                  aria-label={`Delete milestone ${ms.title}`}
                                  className="text-[var(--text-muted)] hover:text-[var(--semantic-danger)] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={newMilestoneTitle}
                            onChange={(e) => setNewMilestoneTitle(e.target.value)}
                            placeholder="Add milestone..."
                            aria-label="New milestone title"
                            className={inputClassName}
                          />
                          <input
                            type="date"
                            value={newMilestoneDate}
                            onChange={(e) => setNewMilestoneDate(e.target.value)}
                            aria-label="New milestone date"
                            className={`${inputClassName} w-40`}
                          />
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              if (!newMilestoneTitle.trim()) return;
                              updateProjectField(activeProject.id, (p) => ({
                                ...p,
                                milestones: [
                                  ...p.milestones,
                                  {
                                    id: `ms-${Date.now()}`,
                                    title: newMilestoneTitle.trim(),
                                    dueDate: newMilestoneDate || addDays(today, 7),
                                    completed: false,
                                  },
                                ],
                              }));
                              setNewMilestoneTitle('');
                              setNewMilestoneDate('');
                            }}
                          >
                            {t(lang, 'add')}
                          </Button>
                        </div>
                      </div>

                      <div>
                        <h3 className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
                          {t(lang, 'blockers_label')} ({activeProject.blockers.length})
                        </h3>
                        {activeProject.blockers.map((b, idx) => (
                          <div
                            key={idx}
                            className="flex items-center justify-between text-xs py-2 px-3 mb-2 rounded-lg bg-[var(--semantic-danger-soft)] text-[var(--semantic-danger)]"
                          >
                            <span>{b}</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateProjectField(activeProject.id, (p) => ({
                                  ...p,
                                  blockers: p.blockers.filter((_, i) => i !== idx),
                                }))
                              }
                              className="underline cursor-pointer"
                            >
                              {t(lang, 'resolve')}
                            </button>
                          </div>
                        ))}
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={newBlocker}
                            onChange={(e) => setNewBlocker(e.target.value)}
                            placeholder="Record blocker..."
                            aria-label="New blocker"
                            className={inputClassName}
                          />
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              if (!newBlocker.trim()) return;
                              updateProjectField(activeProject.id, (p) => ({
                                ...p,
                                blockers: [...p.blockers, newBlocker.trim()],
                              }));
                              setNewBlocker('');
                            }}
                          >
                            {t(lang, 'flag')}
                          </Button>
                        </div>
                      </div>

                      <div>
                        <h3 className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
                          {t(lang, 'decisions_label')}
                        </h3>
                        <ul className="space-y-2 mb-2.5">
                          {activeProject.decisions.map((d) => (
                            <li
                              key={d.id}
                              className="text-xs border-b border-[var(--border-subtle)] pb-2 flex items-start justify-between gap-2"
                            >
                              <div>
                                <span className="font-mono text-[var(--text-muted)]">{d.date} · </span>
                                <span className="font-medium text-[var(--text-primary)]">{d.summary}</span>
                                {d.rationale && (
                                  <span className="text-[var(--text-secondary)]"> — {d.rationale}</span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  updateProjectField(activeProject.id, (p) => ({
                                    ...p,
                                    decisions: p.decisions.filter((item) => item.id !== d.id),
                                  }))
                                }
                                aria-label={`Delete decision ${d.summary}`}
                                className="text-[var(--text-muted)] hover:text-[var(--semantic-danger)] shrink-0 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={newDecision}
                            onChange={(e) => setNewDecision(e.target.value)}
                            placeholder="Decision made..."
                            className={inputClassName}
                          />
                          <input
                            type="text"
                            value={newDecisionRationale}
                            onChange={(e) => setNewDecisionRationale(e.target.value)}
                            placeholder="Rationale..."
                            className={inputClassName}
                          />
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              if (!newDecision.trim()) return;
                              updateProjectField(activeProject.id, (p) => ({
                                ...p,
                                decisions: [
                                  {
                                    id: `pd-${Date.now()}`,
                                    date: today,
                                    summary: newDecision.trim(),
                                    rationale: newDecisionRationale.trim(),
                                  },
                                  ...p.decisions,
                                ],
                              }));
                              setNewDecision('');
                              setNewDecisionRationale('');
                            }}
                          >
                            {t(lang, 'log_action')}
                          </Button>
                        </div>
                      </div>

                      <div>
                        <h3 className="text-xs font-semibold text-[var(--text-secondary)] mb-2">
                          {t(lang, 'resources_label')}
                        </h3>
                        {activeProject.resources.length > 0 && (
                          <ul className="space-y-1.5 mb-2.5">
                            {activeProject.resources.map((res) => (
                              <li
                                key={res.id}
                                className="text-xs flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-1.5"
                              >
                                {isSafeHttpUrl(res.url) ? (
                                  <a
                                    href={res.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-[var(--accent-primary)] hover:underline truncate"
                                  >
                                    <span>{res.title}</span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                ) : (
                                  <span className="text-[var(--text-secondary)] truncate">{res.title}</span>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateProjectField(activeProject.id, (p) => ({
                                      ...p,
                                      resources: p.resources.filter((r) => r.id !== res.id),
                                    }))
                                  }
                                  aria-label={`Delete resource ${res.title}`}
                                  className="text-[var(--text-muted)] hover:text-[var(--semantic-danger)] shrink-0 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            value={newResTitle}
                            onChange={(e) => {
                              setNewResTitle(e.target.value);
                              if (newResError) setNewResError('');
                            }}
                            placeholder="Resource title..."
                            className={inputClassName}
                          />
                          <input
                            type="url"
                            value={newResUrl}
                            onChange={(e) => {
                              setNewResUrl(e.target.value);
                              if (newResError) setNewResError('');
                            }}
                            placeholder="https://..."
                            className={inputClassName}
                          />
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              if (!newResTitle.trim() || !isSafeHttpUrl(newResUrl.trim())) {
                                setNewResError('Provide title and valid http/https URL.');
                                return;
                              }
                              updateProjectField(activeProject.id, (p) => ({
                                ...p,
                                resources: [
                                  ...p.resources,
                                  {
                                    id: `pr-${Date.now()}`,
                                    title: newResTitle.trim(),
                                    url: newResUrl.trim(),
                                    type: 'link',
                                  },
                                ],
                              }));
                              setNewResTitle('');
                              setNewResUrl('');
                              setNewResError('');
                            }}
                          >
                            {t(lang, 'add')}
                          </Button>
                        </div>
                        {newResError && (
                          <p className="text-xs text-[var(--semantic-danger)] mt-1">{newResError}</p>
                        )}
                      </div>

                      <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
                        <span>
                          {t(lang, 'linked_tasks_label')}:{' '}
                          <span className="font-mono tabular-nums">
                            {projTasks.filter((item) => item.status === 'completed').length}/
                            {projTasks.length}
                          </span>
                        </span>
                        <Button variant="ghost" size="sm" onClick={() => setTab('kanban')}>
                          {t(lang, 'open_kanban')}
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()
          ) : (
            <EmptyState
              title={t(lang, 'projects_title')}
              description={t(lang, 'projects_subtitle')}
              actionLabel={t(lang, 'add_project')}
              onAction={() => setProjectModalOpen(true)}
            />
          )}
        </div>
      )}

      {tab === 'kanban' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={kanbanProjectFilter}
              onChange={(e) => setKanbanProjectFilter(e.target.value)}
              aria-label="Filter Kanban by project"
              className={`${inputClassName} w-60`}
            >
              <option value="all">{t(lang, 'all_projects')}</option>
              {state.projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <Button variant="primary" size="sm" onClick={() => setNewKanbanTaskOpen(true)}>
              <Plus className="w-3.5 h-3.5" />
              <span>{t(lang, 'add_board_task')}</span>
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4">
            {kanbanColumns.map((col) => {
              const colTasks = state.tasks.filter(
                (item) =>
                  item.status === col.id &&
                  (kanbanProjectFilter === 'all' || item.projectId === kanbanProjectFilter)
              );
              return (
                <div
                  key={col.id}
                  className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-3.5 min-h-[280px] flex flex-col"
                >
                  <div className="flex items-center justify-between mb-3 pb-2 border-b border-[var(--border-subtle)]">
                    <h3 className="text-xs font-semibold text-[var(--text-primary)]">{col.label}</h3>
                    <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                      {colTasks.length}
                    </span>
                  </div>
                  <div className="space-y-2.5 flex-1">
                    {colTasks.map((task) => {
                      const proj = state.projects.find((p) => p.id === task.projectId);
                      return (
                        <div
                          key={task.id}
                          className="bg-[var(--surface-secondary)] border border-[var(--border-subtle)] rounded-xl p-3 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-xs font-medium text-[var(--text-primary)] leading-snug">
                              {task.title}
                            </p>
                            <button
                              type="button"
                              onClick={() => setEditingTask(task)}
                              aria-label={`Edit Kanban task ${task.title}`}
                              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {proj ? proj.name : t(lang, 'general')} · {t(lang, `prio_${task.priority}`)}
                          </p>
                          <select
                            value={task.status}
                            aria-label={`Change status for ${task.title}`}
                            onChange={(e) => moveTaskStatus(task.id, e.target.value as TaskStatus)}
                            className="w-full text-[11px] rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-primary)] text-[var(--text-primary)] px-2 py-1"
                          >
                            {kanbanColumns.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'ideas' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleAddIdea}
            className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                {t(lang, 'idea_inbox_title')}
              </h2>
              <p className="text-xs text-[var(--text-secondary)] mt-1">
                {t(lang, 'idea_inbox_desc')}
              </p>
            </div>
            <div>
              <FieldLabel htmlFor="idea-title">{t(lang, 'title_label')}</FieldLabel>
              <input
                id="idea-title"
                type="text"
                required
                value={ideaTitle}
                onChange={(e) => setIdeaTitle(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="idea-cat">{t(lang, 'category_label')}</FieldLabel>
              <input
                id="idea-cat"
                type="text"
                value={ideaCat}
                onChange={(e) => setIdeaCat(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="idea-desc">{t(lang, 'why_it_matters')}</FieldLabel>
              <textarea
                id="idea-desc"
                rows={3}
                value={ideaDesc}
                onChange={(e) => setIdeaDesc(e.target.value)}
                className={inputClassName}
              />
            </div>
            <Button type="submit" variant="primary" className="w-full">
              {t(lang, 'capture_idea')}
            </Button>
          </form>

          <div className="lg:col-span-2 space-y-3">
            {state.ideas.map((idea) => (
              <div
                key={idea.id}
                className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <p className="text-xs text-[var(--text-muted)]">{idea.category}</p>
                  <h3 className="text-sm font-semibold text-[var(--text-primary)] mt-0.5">
                    {idea.title}
                  </h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">{idea.description}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {idea.promotedToProjectId ? (
                    <span className="text-xs text-[var(--semantic-success)] font-medium">
                      {t(lang, 'promoted')}
                    </span>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => promoteIdeaToProject(idea)}
                    >
                      <span>{t(lang, 'promote_to_project')}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate((prev) => ({
                        ...prev,
                        ideas: prev.ideas.filter((i) => i.id !== idea.id),
                      }))
                    }
                    aria-label={`Delete idea ${idea.title}`}
                    className="p-1.5 text-[var(--text-muted)] hover:text-[var(--semantic-danger)] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modals */}
      <ModalDialog
        open={projectModalOpen}
        onClose={() => setProjectModalOpen(false)}
        title={t(lang, 'add_project')}
      >
        <form onSubmit={handleCreateProject} className="space-y-4">
          <div>
            <FieldLabel htmlFor="np-name">{t(lang, 'title_label')}</FieldLabel>
            <input
              id="np-name"
              type="text"
              required
              value={projName}
              onChange={(e) => setProjName(e.target.value)}
              className={inputClassName}
            />
          </div>
          <div>
            <FieldLabel htmlFor="np-cat">{t(lang, 'category_label')}</FieldLabel>
            <input
              id="np-cat"
              type="text"
              value={projCategory}
              onChange={(e) => setProjCategory(e.target.value)}
              className={inputClassName}
            />
          </div>
          <div>
            <FieldLabel htmlFor="np-vis">{t(lang, 'vision_label')}</FieldLabel>
            <textarea
              id="np-vis"
              rows={2}
              value={projVision}
              onChange={(e) => setProjVision(e.target.value)}
              className={inputClassName}
            />
          </div>
          <div>
            <FieldLabel htmlFor="np-prob">{t(lang, 'problem_label')}</FieldLabel>
            <textarea
              id="np-prob"
              rows={2}
              value={projProblem}
              onChange={(e) => setProjProblem(e.target.value)}
              className={inputClassName}
            />
          </div>
          <div>
            <FieldLabel htmlFor="np-aud">{t(lang, 'audience_label')}</FieldLabel>
            <input
              id="np-aud"
              type="text"
              value={projAudience}
              onChange={(e) => setProjAudience(e.target.value)}
              className={inputClassName}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setProjectModalOpen(false)}>
              {t(lang, 'cancel')}
            </Button>
            <Button type="submit" variant="primary">
              {t(lang, 'add_project')}
            </Button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={newKanbanTaskOpen}
        onClose={() => setNewKanbanTaskOpen(false)}
        title={t(lang, 'add_board_task')}
      >
        <form onSubmit={handleCreateKanbanTask} className="space-y-4">
          <div>
            <FieldLabel htmlFor="kt-title">{t(lang, 'title_label')}</FieldLabel>
            <input
              id="kt-title"
              type="text"
              required
              value={kTitle}
              onChange={(e) => setKTitle(e.target.value)}
              className={inputClassName}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <FieldLabel htmlFor="kt-proj">{t(lang, 'nav_projects')}</FieldLabel>
              <select
                id="kt-proj"
                value={kProjectId}
                onChange={(e) => setKProjectId(e.target.value)}
                className={inputClassName}
              >
                <option value="">{t(lang, 'general')}</option>
                {state.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel htmlFor="kt-col">{t(lang, 'status_label')}</FieldLabel>
              <select
                id="kt-col"
                value={kStatus}
                onChange={(e) => setKStatus(e.target.value as TaskStatus)}
                className={inputClassName}
              >
                {kanbanColumns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel htmlFor="kt-pri">{t(lang, 'priority_label')}</FieldLabel>
              <select
                id="kt-pri"
                value={kPriority}
                onChange={(e) => setKPriority(e.target.value as PriorityLevel)}
                className={inputClassName}
              >
                <option value="low">{t(lang, 'prio_low')}</option>
                <option value="medium">{t(lang, 'prio_medium')}</option>
                <option value="high">{t(lang, 'prio_high')}</option>
                <option value="critical">{t(lang, 'prio_critical')}</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setNewKanbanTaskOpen(false)}>
              {t(lang, 'cancel')}
            </Button>
            <Button type="submit" variant="primary">
              {t(lang, 'add_task')}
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
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!editingTask.title.trim()) return;
              const now = new Date().toISOString();
              onUpdate((prev) => ({
                ...prev,
                tasks: prev.tasks.map((item) =>
                  item.id === editingTask.id
                    ? {
                        ...editingTask,
                        title: editingTask.title.trim(),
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
            }}
            className="space-y-4"
          >
            <div>
              <FieldLabel htmlFor="ekt-title">{t(lang, 'title_label')}</FieldLabel>
              <input
                id="ekt-title"
                type="text"
                required
                value={editingTask.title}
                onChange={(e) => setEditingTask({ ...editingTask, title: e.target.value })}
                className={inputClassName}
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <FieldLabel htmlFor="ekt-proj">{t(lang, 'nav_projects')}</FieldLabel>
                <select
                  id="ekt-proj"
                  value={editingTask.projectId || ''}
                  onChange={(e) =>
                    setEditingTask({ ...editingTask, projectId: e.target.value || undefined })
                  }
                  className={inputClassName}
                >
                  <option value="">{t(lang, 'general')}</option>
                  {state.projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel htmlFor="ekt-col">{t(lang, 'status_label')}</FieldLabel>
                <select
                  id="ekt-col"
                  value={editingTask.status}
                  onChange={(e) =>
                    setEditingTask({ ...editingTask, status: e.target.value as TaskStatus })
                  }
                  className={inputClassName}
                >
                  {kanbanColumns.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel htmlFor="ekt-pri">{t(lang, 'priority_label')}</FieldLabel>
                <select
                  id="ekt-pri"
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
            </div>
            <div className="flex items-center justify-between pt-2">
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  onUpdate((prev) => deleteTaskWithCleanup(prev, editingTask.id));
                  setEditingTask(null);
                }}
              >
                {t(lang, 'delete')}
              </Button>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setEditingTask(null)}>
                  {t(lang, 'cancel')}
                </Button>
                <Button type="submit" variant="primary">
                  {t(lang, 'save_changes')}
                </Button>
              </div>
            </div>
          </form>
        )}
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(deleteProjectId)}
        title={t(lang, 'confirm_delete_title')}
        description={t(lang, 'confirm_delete_desc')}
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => setDeleteProjectId(null)}
        onConfirm={() => {
          if (!deleteProjectId) return;
          onUpdate((prev) => deleteProjectWithCleanup(prev, deleteProjectId));
          setDeleteProjectId(null);
        }}
      />
    </div>
  );
}
