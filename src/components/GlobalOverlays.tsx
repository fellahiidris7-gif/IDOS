import React, { useEffect, useState } from 'react';
import {
  Search,
  AlertTriangle,
  Calendar,
  ArrowRight,
  Plus,
  Moon,
  Sun,
  Languages,
  Sparkles,
  Settings,
} from 'lucide-react';
import type {
  AppState,
  IdeaInboxItem,
  NavSection,
  Note,
  PriorityLevel,
  Task,
  ThemeMode,
} from '../types/os';
import { getTodayDateStr, searchGlobal } from '../utils/analytics';
import { t } from '../i18n/translations';
import { Button, FieldLabel, ModalDialog, SegmentedControl, inputClassName } from './ui/Primitives';

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  state: AppState;
  onNavigate: (section: NavSection) => void;
  onOpenQuickCapture?: () => void;
  onToggleTheme?: () => void;
  onToggleLanguage?: () => void;
  theme?: ThemeMode;
}

export function GlobalSearchModal({
  open,
  onClose,
  state,
  onNavigate,
  onOpenQuickCapture,
  onToggleTheme,
  onToggleLanguage,
  theme = state.settings.theme,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const lang = state.settings.language;

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  const results = searchGlobal(state, query);

  const quickCommands: Array<{
    id: string;
    label: string;
    hint: string;
    icon: React.ReactNode;
    run: () => void;
  }> = [
    ...(onOpenQuickCapture
      ? [
          {
            id: 'cmd-new',
            label: t(lang, 'quick_capture'),
            hint: '⌘N',
            icon: <Plus className="w-3.5 h-3.5" />,
            run: () => {
              onClose();
              onOpenQuickCapture();
            },
          },
        ]
      : []),
    {
      id: 'cmd-ai',
      label: t(lang, 'nav_ai_coach'),
      hint: t(lang, 'open'),
      icon: <Sparkles className="w-3.5 h-3.5" />,
      run: () => {
        onNavigate('ai_coach');
        onClose();
      },
    },
    ...(onToggleTheme
      ? [
          {
            id: 'cmd-theme',
            label: theme === 'dark' ? t(lang, 'switch_to_light') : t(lang, 'switch_to_dark'),
            hint: t(lang, 'theme_label'),
            icon: theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />,
            run: () => {
              onToggleTheme();
              onClose();
            },
          },
        ]
      : []),
    ...(onToggleLanguage
      ? [
          {
            id: 'cmd-lang',
            label: lang === 'en' ? t(lang, 'switch_to_ar') : t(lang, 'switch_to_en'),
            hint: t(lang, 'language_label'),
            icon: <Languages className="w-3.5 h-3.5" />,
            run: () => {
              onToggleLanguage();
              onClose();
            },
          },
        ]
      : []),
    {
      id: 'cmd-settings',
      label: t(lang, 'nav_settings'),
      hint: t(lang, 'open'),
      icon: <Settings className="w-3.5 h-3.5" />,
      run: () => {
        onNavigate('settings');
        onClose();
      },
    },
  ];

  const navShortcuts: Array<{ section: NavSection; label: string }> = [
    { section: 'dashboard', label: t(lang, 'nav_dashboard') },
    { section: 'life', label: t(lang, 'nav_life') },
    { section: 'learning', label: t(lang, 'nav_learning') },
    { section: 'projects', label: t(lang, 'nav_projects') },
    { section: 'knowledge', label: t(lang, 'nav_knowledge') },
    { section: 'analytics', label: t(lang, 'nav_analytics') },
  ];

  const q = query.trim().toLowerCase();
  const matchingCommands = q
    ? quickCommands.filter((c) => c.label.toLowerCase().includes(q))
    : quickCommands;
  const matchingNavs = q
    ? navShortcuts.filter((n) => n.label.toLowerCase().includes(q))
    : navShortcuts;

  const flatEnterHandlers: Array<() => void> = q
    ? [
        ...results.map((item) => () => {
          onNavigate(item.section);
          onClose();
        }),
        ...matchingCommands.map((c) => c.run),
        ...matchingNavs.map((n) => () => {
          onNavigate(n.section);
          onClose();
        }),
      ]
    : [...matchingCommands.map((c) => c.run)];

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && flatEnterHandlers.length > 0) {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatEnterHandlers.length);
    } else if (e.key === 'ArrowUp' && flatEnterHandlers.length > 0) {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + flatEnterHandlers.length) % flatEnterHandlers.length);
    } else if (e.key === 'Enter' && flatEnterHandlers[activeIndex]) {
      e.preventDefault();
      flatEnterHandlers[activeIndex]();
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title={t(lang, 'command_palette')}
      maxWidthClass="max-w-xl"
    >
      <div className="relative">
        <Search className="w-4 h-4 text-[var(--text-muted)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={handleKeyDown}
          placeholder={t(lang, 'search_placeholder')}
          aria-label={t(lang, 'search_placeholder')}
          className={`${inputClassName} ps-9`}
        />
      </div>

      <div className="mt-4 max-h-80 overflow-y-auto space-y-4">
        {!q ? (
          <>
            <div>
              <p className="text-xs font-medium text-[var(--text-muted)] mb-2">
                {t(lang, 'quick_actions')}
              </p>
              <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] overflow-hidden">
                {quickCommands.map((cmd, idx) => (
                  <button
                    key={cmd.id}
                    type="button"
                    onClick={cmd.run}
                    className={`w-full text-start py-2.5 px-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      activeIndex === idx
                        ? 'bg-[var(--surface-secondary)]'
                        : 'hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 text-sm text-[var(--text-primary)]">
                      <span className="text-[var(--text-secondary)]">{cmd.icon}</span>
                      <span>{cmd.label}</span>
                    </span>
                    <span className="text-[11px] font-mono text-[var(--text-muted)]">{cmd.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {navShortcuts.map((nav) => (
                <button
                  key={nav.section}
                  type="button"
                  onClick={() => {
                    onNavigate(nav.section);
                    onClose();
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-secondary)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {nav.label}
                </button>
              ))}
            </div>
          </>
        ) : results.length === 0 && matchingCommands.length === 0 && matchingNavs.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--text-muted)]">
            {t(lang, 'search_no_results')}
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {results.map((item, idx) => (
              <button
                key={`${item.type}-${item.id}`}
                type="button"
                onClick={() => {
                  onNavigate(item.section);
                  onClose();
                }}
                className={`w-full text-start py-2.5 px-3 rounded-lg flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                  activeIndex === idx ? 'bg-[var(--surface-secondary)]' : 'hover:bg-[var(--surface-hover)]'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                    {item.title}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] truncate">
                    {item.subtitle}
                  </p>
                </div>
                <span className="text-xs font-medium text-[var(--accent-primary)] inline-flex items-center gap-1 shrink-0">
                  <span>{t(lang, 'open_item')}</span>
                  <ArrowRight className="w-3 h-3" />
                </span>
              </button>
            ))}

            {matchingCommands.map((cmd) => (
              <button
                key={cmd.id}
                type="button"
                onClick={cmd.run}
                className="w-full text-start py-2.5 px-3 rounded-lg flex items-center justify-between gap-4 hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 text-sm font-medium text-[var(--text-primary)]">
                  {cmd.icon}
                  <span>{cmd.label}</span>
                </span>
                <span className="text-xs font-mono text-[var(--text-muted)]">{cmd.hint}</span>
              </button>
            ))}

            {matchingNavs.map((nav) => (
              <button
                key={nav.section}
                type="button"
                onClick={() => {
                  onNavigate(nav.section);
                  onClose();
                }}
                className="w-full text-start py-2.5 px-3 rounded-lg flex items-center justify-between gap-4 hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
              >
                <span className="text-sm font-medium text-[var(--text-primary)]">{nav.label}</span>
                <span className="text-xs text-[var(--accent-primary)]">{t(lang, 'open_item')}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </ModalDialog>
  );
}

interface QuickCaptureModalProps {
  open: boolean;
  onClose: () => void;
  state: AppState;
  onUpdate: (updater: (prev: AppState) => AppState) => void;
}

export function QuickCaptureModal({
  open,
  onClose,
  state,
  onUpdate,
}: QuickCaptureModalProps) {
  const lang = state.settings.language;
  const [captureType, setCaptureType] = useState<'task' | 'note' | 'idea'>('task');
  const [title, setTitle] = useState('');
  const [details, setDetails] = useState('');
  const [priority, setPriority] = useState<PriorityLevel>('medium');
  const [projectId, setProjectId] = useState('');
  const [isTopThree, setIsTopThree] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError(t(lang, 'qc_title_required'));
      return;
    }

    const now = new Date().toISOString();
    const today = getTodayDateStr();

    if (captureType === 'task') {
      const currentTopThreeCount = state.tasks.filter(
        (item) => item.isTopThree && item.status !== 'completed'
      ).length;
      if (isTopThree && currentTopThreeCount >= 3) {
        setError(t(lang, 'qc_top3_limit'));
        return;
      }
      const task: Task = {
        id: `task-${Date.now()}`,
        title: title.trim(),
        description: details.trim() || undefined,
        status: 'todo',
        priority,
        isTopThree,
        scheduledDate: today,
        estimatedMinutes: 30,
        projectId: projectId || undefined,
        postponedCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      onUpdate((prev) => ({
        ...prev,
        tasks: [task, ...prev.tasks],
      }));
    } else if (captureType === 'note') {
      const note: Note = {
        id: `note-${Date.now()}`,
        title: title.trim(),
        content: details.trim() || `# ${title.trim()}\n`,
        folder: 'Inbox',
        tags: ['quick-capture'],
        type: 'inbox',
        isFavorite: false,
        isBookmarked: false,
        linkedProjectId: projectId || undefined,
        createdAt: now,
        updatedAt: now,
      };
      onUpdate((prev) => ({
        ...prev,
        notes: [note, ...prev.notes],
      }));
    } else {
      const idea: IdeaInboxItem = {
        id: `idea-${Date.now()}`,
        title: title.trim(),
        description: details.trim(),
        category: 'General',
        createdAt: now,
      };
      onUpdate((prev) => ({
        ...prev,
        ideas: [idea, ...prev.ideas],
      }));
    }

    setTitle('');
    setDetails('');
    setProjectId('');
    setIsTopThree(false);
    setError('');
    onClose();
  };

  return (
    <ModalDialog open={open} onClose={onClose} title={t(lang, 'quick_capture')}>
      <div className="mb-4">
        <SegmentedControl
          value={captureType}
          onChange={setCaptureType}
          className="w-full"
          options={[
            { id: 'task', label: t(lang, 'qc_task') },
            { id: 'note', label: t(lang, 'qc_note') },
            { id: 'idea', label: t(lang, 'qc_idea') },
          ]}
        />
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <FieldLabel htmlFor="qc-title">{t(lang, 'title_label')}</FieldLabel>
          <input
            id="qc-title"
            type="text"
            autoFocus
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError('');
            }}
            placeholder={
              captureType === 'task'
                ? t(lang, 'qc_task_placeholder')
                : captureType === 'note'
                ? t(lang, 'qc_note_placeholder')
                : t(lang, 'qc_idea_placeholder')
            }
            className={inputClassName}
          />
          {error && <p className="mt-1.5 text-xs text-[var(--semantic-danger)]">{error}</p>}
        </div>

        <div>
          <FieldLabel htmlFor="qc-details">
            {captureType === 'note' ? t(lang, 'qc_markdown_content') : t(lang, 'details_label')}
          </FieldLabel>
          <textarea
            id="qc-details"
            rows={3}
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder={t(lang, 'qc_details_placeholder')}
            className={inputClassName}
          />
        </div>

        {captureType !== 'idea' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="qc-project">{t(lang, 'qc_link_project')}</FieldLabel>
              <select
                id="qc-project"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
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

            {captureType === 'task' && (
              <div>
                <FieldLabel htmlFor="qc-priority">{t(lang, 'priority_label')}</FieldLabel>
                <select
                  id="qc-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                  className={inputClassName}
                >
                  <option value="low">{t(lang, 'prio_low')}</option>
                  <option value="medium">{t(lang, 'prio_medium')}</option>
                  <option value="high">{t(lang, 'prio_high')}</option>
                  <option value="critical">{t(lang, 'prio_critical')}</option>
                </select>
              </div>
            )}
          </div>
        )}

        {captureType === 'task' && (
          <label className="flex items-center gap-2.5 text-sm text-[var(--text-primary)] cursor-pointer">
            <input
              type="checkbox"
              checked={isTopThree}
              onChange={(e) => setIsTopThree(e.target.checked)}
              className="rounded border-[var(--border-strong)] accent-[var(--accent-primary)]"
            />
            <span>{t(lang, 'qc_pin_top3')}</span>
          </label>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            {t(lang, 'cancel')}
          </Button>
          <Button type="submit" variant="primary">
            {captureType === 'task'
              ? t(lang, 'qc_save_task')
              : captureType === 'note'
              ? t(lang, 'qc_save_note')
              : t(lang, 'qc_save_idea')}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}

export function NotificationsModal({
  open,
  onClose,
  state,
  onNavigate,
}: {
  open: boolean;
  onClose: () => void;
  state: AppState;
  onNavigate: (section: NavSection) => void;
}) {
  const lang = state.settings.language;
  const today = getTodayDateStr();
  const overdueTasks = state.tasks.filter(
    (task) => task.status !== 'completed' && task.dueDate && task.dueDate < today
  );
  const upcomingDeadlines = state.projects
    .filter((p) => p.status === 'active' && p.deadline)
    .sort((a, b) => (a.deadline || '').localeCompare(b.deadline || ''));

  return (
    <ModalDialog open={open} onClose={onClose} title={t(lang, 'notifications')}>
      <div className="space-y-5">
        {overdueTasks.length === 0 && upcomingDeadlines.length === 0 ? (
          <p className="text-sm text-[var(--text-secondary)] py-6 text-center">
            {t(lang, 'no_notifications')}
          </p>
        ) : (
          <>
            {overdueTasks.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold text-[var(--semantic-danger)] mb-2 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>
                    {t(lang, 'overdue_tasks_title')} ({overdueTasks.length})
                  </span>
                </h3>
                <div className="divide-y divide-[var(--border-subtle)]">
                  {overdueTasks.map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => {
                        onNavigate('life');
                        onClose();
                      }}
                      className="w-full text-start py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--surface-hover)] px-2 rounded-lg cursor-pointer"
                    >
                      <span className="text-sm text-[var(--text-primary)] truncate">
                        {task.title}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-[var(--semantic-danger)] shrink-0">
                        {task.dueDate}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {upcomingDeadlines.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold text-[var(--text-secondary)] mb-2 flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>{t(lang, 'project_deadlines_title')}</span>
                </h3>
                <div className="divide-y divide-[var(--border-subtle)]">
                  {upcomingDeadlines.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onNavigate('projects');
                        onClose();
                      }}
                      className="w-full text-start py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--surface-hover)] px-2 rounded-lg cursor-pointer"
                    >
                      <span className="text-sm text-[var(--text-primary)] truncate">
                        {p.name} · {p.nextMilestone}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                        {p.deadline}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </ModalDialog>
  );
}
