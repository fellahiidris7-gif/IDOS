import React, { useState } from 'react';
import { Check, Plus, ExternalLink, Clock, AlertCircle, Trash2, Pencil } from 'lucide-react';
import type {
  AppState,
  Course,
  LearningPath,
  LearningSession,
  Skill,
  SkillLearningStatus,
} from '../types/os';
import {
  completeCourseWithoutAutoSkillBump,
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

interface LearningLabViewProps {
  state: AppState;
  onUpdate: (updater: (prev: AppState) => AppState) => void;
}

export function LearningLabView({ state, onUpdate }: LearningLabViewProps) {
  const lang = state.settings.language;
  const [tab, setTab] = useState<'roadmaps' | 'skills' | 'courses' | 'sessions'>('roadmaps');
  const [selectedPathId, setSelectedPathId] = useState<string>(
    state.learningPaths[0]?.id || ''
  );

  // New Lesson Modal
  const [addLessonTarget, setAddLessonTarget] = useState<{
    pathId: string;
    stageId: string;
    moduleId: string;
  } | null>(null);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonPractical, setLessonPractical] = useState('');
  const [lessonEstMin, setLessonEstMin] = useState(60);

  // New Learning Path Modal
  const [newPathOpen, setNewPathOpen] = useState(false);
  const [newPathTitle, setNewPathTitle] = useState('');
  const [newPathDesc, setNewPathDesc] = useState('');

  // Edit Skill Modal
  const [editingSkill, setEditingSkill] = useState<Skill | null>(null);

  // Add / Edit Course Modal
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [courseTitle, setCourseTitle] = useState('');
  const [courseProvider, setCourseProvider] = useState('');
  const [courseUrl, setCourseUrl] = useState('');
  const [courseCert, setCourseCert] = useState('');
  const [courseError, setCourseError] = useState('');
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);

  // Add Stage input
  const [newStageTitle, setNewStageTitle] = useState('');

  // Confirm delete target
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'path'; id: string }
    | { kind: 'course'; id: string }
    | { kind: 'session'; id: string }
    | null
  >(null);

  // Add Study Session Form
  const [sessionSubject, setSessionSubject] = useState('');
  const [sessionMinutes, setSessionMinutes] = useState(45);
  const [sessionLearned, setSessionLearned] = useState('');
  const [sessionUnclear, setSessionUnclear] = useState('');
  const [sessionNext, setSessionNext] = useState('');
  const [sessionPathId, setSessionPathId] = useState(state.learningPaths[0]?.id || '');
  const [sessionSkillId, setSessionSkillId] = useState(state.skills[0]?.id || '');

  const today = getTodayDateStr();
  const activePath =
    state.learningPaths.find((lp) => lp.id === selectedPathId) || state.learningPaths[0];

  const toggleLessonComplete = (pathId: string, stageId: string, moduleId: string, lessonId: string) => {
    onUpdate((prev) => ({
      ...prev,
      learningPaths: prev.learningPaths.map((lp) => {
        if (lp.id !== pathId) return lp;
        return {
          ...lp,
          updatedAt: new Date().toISOString(),
          stages: lp.stages.map((st) => {
            if (st.id !== stageId) return st;
            return {
              ...st,
              modules: st.modules.map((m) => {
                if (m.id !== moduleId) return m;
                return {
                  ...m,
                  lessons: m.lessons.map((l) =>
                    l.id === lessonId ? { ...l, completed: !l.completed } : l
                  ),
                };
              }),
            };
          }),
        };
      }),
    }));
  };

  const logLessonMinutes = (
    pathId: string,
    stageId: string,
    moduleId: string,
    lessonId: string,
    addMin: number
  ) => {
    onUpdate((prev) => ({
      ...prev,
      learningPaths: prev.learningPaths.map((lp) => {
        if (lp.id !== pathId) return lp;
        return {
          ...lp,
          stages: lp.stages.map((st) => {
            if (st.id !== stageId) return st;
            return {
              ...st,
              modules: st.modules.map((m) => {
                if (m.id !== moduleId) return m;
                return {
                  ...m,
                  lessons: m.lessons.map((l) =>
                    l.id === lessonId
                      ? { ...l, actualMinutes: Math.max(0, l.actualMinutes + addMin) }
                      : l
                  ),
                };
              }),
            };
          }),
        };
      }),
    }));
  };

  const handleAddLesson = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addLessonTarget || !lessonTitle.trim()) return;
    onUpdate((prev) => ({
      ...prev,
      learningPaths: prev.learningPaths.map((lp) => {
        if (lp.id !== addLessonTarget.pathId) return lp;
        return {
          ...lp,
          updatedAt: new Date().toISOString(),
          stages: lp.stages.map((st) => {
            if (st.id !== addLessonTarget.stageId) return st;
            return {
              ...st,
              modules: st.modules.map((m) => {
                if (m.id !== addLessonTarget.moduleId) return m;
                return {
                  ...m,
                  lessons: [
                    ...m.lessons,
                    {
                      id: `les-${Date.now()}`,
                      title: lessonTitle.trim(),
                      completed: false,
                      practicalTask: lessonPractical.trim() || undefined,
                      estimatedMinutes: Math.max(15, lessonEstMin),
                      actualMinutes: 0,
                    },
                  ],
                };
              }),
            };
          }),
        };
      }),
    }));
    setLessonTitle('');
    setLessonPractical('');
    setAddLessonTarget(null);
  };

  const handleCreatePath = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPathTitle.trim()) return;
    const now = new Date().toISOString();
    const id = `lp-${Date.now()}`;
    const newPath: LearningPath = {
      id,
      title: newPathTitle.trim(),
      description: newPathDesc.trim(),
      prerequisiteSkillIds: [],
      stages: [
        {
          id: `stage-${Date.now()}`,
          title: 'Stage 1: Foundations & Practical Build',
          modules: [
            {
              id: `mod-${Date.now()}`,
              title: 'Core Practice Module',
              lessons: [],
            },
          ],
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    onUpdate((prev) => ({ ...prev, learningPaths: [...prev.learningPaths, newPath] }));
    setSelectedPathId(id);
    setNewPathTitle('');
    setNewPathDesc('');
    setNewPathOpen(false);
  };

  const handleSaveSkill = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSkill) return;
    onUpdate((prev) => ({
      ...prev,
      skills: prev.skills.map((s) =>
        s.id === editingSkill.id ? { ...editingSkill, updatedAt: new Date().toISOString() } : s
      ),
    }));
    setEditingSkill(null);
  };

  const handleAddCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseTitle.trim() || !courseProvider.trim()) return;
    const trimmedUrl = courseUrl.trim();
    if (trimmedUrl && !isSafeHttpUrl(trimmedUrl)) {
      setCourseError('Course URL must start with http:// or https://.');
      return;
    }
    const course: Course = {
      id: `course-${Date.now()}`,
      title: courseTitle.trim(),
      provider: courseProvider.trim(),
      url: trimmedUrl,
      startDate: today,
      progress: 0,
      certificateRef: courseCert.trim() || undefined,
      notes: '',
      practicalAssignments: [],
      linkedSkillIds: [],
    };
    onUpdate((prev) => ({ ...prev, courses: [course, ...prev.courses] }));
    setCourseTitle('');
    setCourseProvider('');
    setCourseUrl('');
    setCourseCert('');
    setCourseError('');
    setCourseModalOpen(false);
  };

  const handleSaveCourseEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCourse || !editingCourse.title.trim()) return;
    const trimmedUrl = editingCourse.url.trim();
    if (trimmedUrl && !isSafeHttpUrl(trimmedUrl)) {
      setCourseError('Course URL must start with http:// or https://.');
      return;
    }
    const boundedProgress = Math.max(0, Math.min(100, Number(editingCourse.progress) || 0));
    onUpdate((prev) => ({
      ...prev,
      courses: prev.courses.map((c) =>
        c.id === editingCourse.id
          ? {
              ...editingCourse,
              title: editingCourse.title.trim(),
              provider: editingCourse.provider.trim(),
              url: trimmedUrl,
              progress: boundedProgress,
              completionDate:
                boundedProgress === 100 ? editingCourse.completionDate || today : undefined,
            }
          : c
      ),
    }));
    setCourseError('');
    setEditingCourse(null);
  };

  const handleDeleteLesson = (pathId: string, stageId: string, moduleId: string, lessonId: string) => {
    onUpdate((prev) => ({
      ...prev,
      learningPaths: prev.learningPaths.map((lp) => {
        if (lp.id !== pathId) return lp;
        return {
          ...lp,
          updatedAt: new Date().toISOString(),
          stages: lp.stages.map((st) => {
            if (st.id !== stageId) return st;
            return {
              ...st,
              modules: st.modules.map((m) =>
                m.id === moduleId
                  ? { ...m, lessons: m.lessons.filter((l) => l.id !== lessonId) }
                  : m
              ),
            };
          }),
        };
      }),
    }));
  };

  const handleAddStage = (pathId: string) => {
    if (!newStageTitle.trim()) return;
    onUpdate((prev) => ({
      ...prev,
      learningPaths: prev.learningPaths.map((lp) =>
        lp.id === pathId
          ? {
              ...lp,
              updatedAt: new Date().toISOString(),
              stages: [
                ...lp.stages,
                {
                  id: `stage-${Date.now()}`,
                  title: newStageTitle.trim(),
                  modules: [
                    {
                      id: `mod-${Date.now()}`,
                      title: 'Practical Module',
                      lessons: [],
                    },
                  ],
                },
              ],
            }
          : lp
      ),
    }));
    setNewStageTitle('');
  };

  const handleAddSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionSubject.trim() || !sessionLearned.trim()) return;
    const session: LearningSession = {
      id: `ls-${Date.now()}`,
      date: today,
      subject: sessionSubject.trim(),
      durationMinutes: Math.max(5, sessionMinutes),
      whatWasLearned: sessionLearned.trim(),
      whatRemainsUnclear: sessionUnclear.trim(),
      nextAction: sessionNext.trim(),
      learningPathId: sessionPathId || undefined,
      skillId: sessionSkillId || undefined,
      createdAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({
      ...prev,
      learningSessions: [session, ...prev.learningSessions],
    }));
    setSessionSubject('');
    setSessionLearned('');
    setSessionUnclear('');
    setSessionNext('');
  };

  return (
    <div className="space-y-8">
      <SectionHeader
        title={t(lang, 'learning_title')}
        subtitle={t(lang, 'learning_subtitle')}
        action={
          <SegmentedControl
            value={tab}
            onChange={setTab}
            options={[
              { id: 'roadmaps', label: t(lang, 'learning_tab_roadmaps') },
              { id: 'skills', label: t(lang, 'learning_tab_skills') },
              { id: 'courses', label: t(lang, 'learning_tab_courses') },
              { id: 'sessions', label: t(lang, 'learning_tab_sessions') },
            ]}
          />
        }
      />

      {tab === 'roadmaps' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {state.learningPaths.map((lp) => (
                <button
                  key={lp.id}
                  type="button"
                  onClick={() => setSelectedPathId(lp.id)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    activePath?.id === lp.id
                      ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-transparent'
                      : 'bg-[var(--surface-primary)] text-[var(--text-secondary)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {lp.title}
                </button>
              ))}
            </div>
            <Button variant="secondary" size="sm" onClick={() => setNewPathOpen(true)}>
              <Plus className="w-3.5 h-3.5" />
              <span>{t(lang, 'new_learning_path')}</span>
            </Button>
          </div>

          {!activePath ? (
            <EmptyState
              title={t(lang, 'new_learning_path')}
              description={t(lang, 'learning_subtitle')}
              actionLabel={t(lang, 'new_learning_path')}
              onAction={() => setNewPathOpen(true)}
            />
          ) : (
            <div className="space-y-5">
              <div className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                      {activePath.title}
                    </h2>
                    <p className="text-sm text-[var(--text-secondary)] mt-1">
                      {activePath.description}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {activePath.prerequisiteSkillIds.length > 0 && (
                      <p className="text-xs text-[var(--text-secondary)]">
                        {t(lang, 'prerequisites')}:{' '}
                        {activePath.prerequisiteSkillIds
                          .map((id) => state.skills.find((s) => s.id === id)?.name || id)
                          .join(', ')}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => setDeleteTarget({ kind: 'path', id: activePath.id })}
                      aria-label={`Delete roadmap ${activePath.title}`}
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--semantic-danger)] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {activePath.stages.map((stage) => (
                <div
                  key={stage.id}
                  className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-5"
                >
                  <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
                    <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                      {stage.title}
                    </h3>
                    {stage.deadline && (
                      <span className="text-xs font-mono tabular-nums text-[var(--text-muted)]">
                        {stage.deadline}
                      </span>
                    )}
                  </div>

                  {stage.modules.map((mod) => {
                    const linkedProj = state.projects.find((p) => p.id === mod.linkedProjectId);
                    return (
                      <div key={mod.id} className="space-y-3">
                        <div className="flex items-center justify-between gap-3">
                          <div>
                            <p className="text-sm font-medium text-[var(--text-primary)]">
                              {mod.title}
                            </p>
                            {linkedProj && (
                              <p className="text-xs text-[var(--semantic-success)] mt-0.5">
                                {t(lang, 'linked_project')}: {linkedProj.name}
                              </p>
                            )}
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              setAddLessonTarget({
                                pathId: activePath.id,
                                stageId: stage.id,
                                moduleId: mod.id,
                              })
                            }
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>{t(lang, 'add_lesson')}</span>
                          </Button>
                        </div>

                        <ul className="divide-y divide-[var(--border-subtle)]">
                          {mod.lessons.map((les) => (
                            <li
                              key={les.id}
                              className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                              <div className="flex items-start gap-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    toggleLessonComplete(activePath.id, stage.id, mod.id, les.id)
                                  }
                                  aria-label={`Toggle lesson ${les.title}`}
                                  className={`mt-0.5 w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                                    les.completed
                                      ? 'bg-[var(--semantic-success)] border-[var(--semantic-success)] text-[#111214]'
                                      : 'border-[var(--border-strong)] hover:border-[var(--accent-primary)]'
                                  }`}
                                >
                                  {les.completed && <Check className="w-3 h-3" />}
                                </button>
                                <div>
                                  <p
                                    className={`text-sm ${
                                      les.completed
                                        ? 'line-through text-[var(--text-muted)]'
                                        : 'text-[var(--text-primary)]'
                                    }`}
                                  >
                                    {les.title}
                                  </p>
                                  {les.practicalTask && (
                                    <p className="text-xs text-[var(--accent-primary)] mt-0.5">
                                      {les.practicalTask}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-3 shrink-0">
                                <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)] flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  {les.actualMinutes}m / {les.estimatedMinutes}m
                                </span>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  onClick={() =>
                                    logLessonMinutes(activePath.id, stage.id, mod.id, les.id, 30)
                                  }
                                >
                                  +30m
                                </Button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleDeleteLesson(activePath.id, stage.id, mod.id, les.id)
                                  }
                                  aria-label={`Delete lesson ${les.title}`}
                                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--semantic-danger)] cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              ))}

              <div className="flex gap-2.5">
                <input
                  type="text"
                  value={newStageTitle}
                  onChange={(e) => setNewStageTitle(e.target.value)}
                  placeholder={t(lang, 'new_stage_placeholder')}
                  aria-label="New stage title"
                  className={inputClassName}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => handleAddStage(activePath.id)}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t(lang, 'add_stage')}</span>
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'skills' && (
        <div className="space-y-5">
          <div className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-4 flex items-center gap-3 text-xs text-[var(--text-secondary)]">
            <AlertCircle className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
            <span>{t(lang, 'skill_rule_banner')}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {state.skills.map((skill) => {
              const linkedProjects = state.projects
                .filter((p) => skill.associatedProjectIds.includes(p.id))
                .map((p) => p.name);
              return (
                <div
                  key={skill.id}
                  className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6 flex flex-col justify-between space-y-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">
                        {skill.name}
                      </h3>
                      <span className="text-xs font-mono tabular-nums text-[var(--accent-primary)] font-semibold">
                        {skill.currentProficiency} / {skill.targetProficiency}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] capitalize mt-1">
                      {skill.status.replace('_', ' ')}
                      {linkedProjects.length > 0 && ` · ${linkedProjects.join(', ')}`}
                    </p>
                    <div className="mt-3 flex gap-1.5">
                      {[1, 2, 3, 4, 5].map((level) => (
                        <div
                          key={level}
                          className={`h-1.5 flex-1 rounded-full ${
                            level <= skill.currentProficiency
                              ? 'bg-[var(--semantic-success)]'
                              : level <= skill.targetProficiency
                              ? 'bg-[var(--surface-elevated)]'
                              : 'bg-transparent border border-[var(--border-subtle)]'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] mt-3.5 leading-relaxed">
                      <span className="font-medium text-[var(--text-primary)]">
                        {t(lang, 'evidence_label')}:{' '}
                      </span>
                      {skill.evidenceOfCompetence || '—'}
                    </p>
                    {skill.assessmentNotes && (
                      <p className="text-xs text-[var(--text-muted)] mt-1.5">
                        {skill.assessmentNotes}
                      </p>
                    )}
                  </div>
                  <div>
                    <Button variant="secondary" size="sm" onClick={() => setEditingSkill(skill)}>
                      {t(lang, 'assess_update')}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'courses' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-[var(--text-secondary)]">{t(lang, 'courses_subtitle')}</p>
            <Button variant="primary" size="sm" onClick={() => setCourseModalOpen(true)}>
              <Plus className="w-3.5 h-3.5" />
              <span>{t(lang, 'add_course')}</span>
            </Button>
          </div>

          <div className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl divide-y divide-[var(--border-subtle)]">
            {state.courses.map((course) => (
              <div
                key={course.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      {course.title}
                    </h3>
                    {isSafeHttpUrl(course.url) && (
                      <a
                        href={course.url}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open ${course.title}`}
                        className="text-[var(--text-secondary)] hover:text-[var(--accent-primary)]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">
                    {course.provider} · {course.startDate}
                    {course.completionDate && ` · ${course.completionDate}`}
                    {course.certificateRef && ` · ${course.certificateRef}`}
                  </p>
                  {course.notes && (
                    <p className="text-xs text-[var(--text-muted)]">{course.notes}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-mono tabular-nums font-medium text-[var(--text-primary)]">
                    {course.progress}%
                  </span>
                  {course.progress < 100 && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        onUpdate((prev) => {
                          const res = completeCourseWithoutAutoSkillBump(
                            prev.courses,
                            prev.skills,
                            course.id,
                            today
                          );
                          return { ...prev, courses: res.courses, skills: res.skills };
                        })
                      }
                    >
                      {t(lang, 'mark_complete')}
                    </Button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setCourseError('');
                      setEditingCourse(course);
                    }}
                    aria-label={`Edit course ${course.title}`}
                    className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ kind: 'course', id: course.id })}
                    aria-label={`Delete course ${course.title}`}
                    className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--semantic-danger)] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'sessions' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleAddSession}
            className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-4"
          >
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              {t(lang, 'log_session_title')}
            </h2>
            <div>
              <FieldLabel htmlFor="ls-subject">{t(lang, 'subject_studied')}</FieldLabel>
              <input
                id="ls-subject"
                type="text"
                required
                value={sessionSubject}
                onChange={(e) => setSessionSubject(e.target.value)}
                placeholder="e.g., Scaled Dot-Product Attention"
                className={inputClassName}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="ls-duration">{t(lang, 'duration_min')}</FieldLabel>
                <input
                  id="ls-duration"
                  type="number"
                  min={5}
                  value={sessionMinutes}
                  onChange={(e) => setSessionMinutes(Number(e.target.value))}
                  className={inputClassName}
                />
              </div>
              <div>
                <FieldLabel htmlFor="ls-skill">{t(lang, 'linked_skill')}</FieldLabel>
                <select
                  id="ls-skill"
                  value={sessionSkillId}
                  onChange={(e) => setSessionSkillId(e.target.value)}
                  className={inputClassName}
                >
                  {state.skills.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="ls-path">{t(lang, 'linked_learning_path')}</FieldLabel>
              <select
                id="ls-path"
                value={sessionPathId}
                onChange={(e) => setSessionPathId(e.target.value)}
                className={inputClassName}
              >
                {state.learningPaths.map((lp) => (
                  <option key={lp.id} value={lp.id}>
                    {lp.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel htmlFor="ls-learned">{t(lang, 'what_learned')}</FieldLabel>
              <textarea
                id="ls-learned"
                rows={2}
                required
                value={sessionLearned}
                onChange={(e) => setSessionLearned(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="ls-unclear">{t(lang, 'what_unclear')}</FieldLabel>
              <textarea
                id="ls-unclear"
                rows={2}
                value={sessionUnclear}
                onChange={(e) => setSessionUnclear(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="ls-next">{t(lang, 'next_concrete_action')}</FieldLabel>
              <input
                id="ls-next"
                type="text"
                value={sessionNext}
                onChange={(e) => setSessionNext(e.target.value)}
                className={inputClassName}
              />
            </div>
            <Button type="submit" variant="primary" className="w-full">
              {t(lang, 'record_session')}
            </Button>
          </form>

          <div className="lg:col-span-2 space-y-4">
            {state.learningSessions.length === 0 ? (
              <EmptyState
                title={t(lang, 'empty_sessions')}
                description={t(lang, 'empty_sessions_desc')}
              />
            ) : (
              state.learningSessions.map((s) => {
                const skillName = state.skills.find((sk) => sk.id === s.skillId)?.name;
                return (
                  <div
                    key={s.id}
                    className="bg-[var(--surface-primary)] border border-[var(--border-subtle)] rounded-2xl p-6 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">{s.subject}</h3>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-mono tabular-nums text-[var(--text-secondary)]">
                          {s.date} · {s.durationMinutes}m{skillName ? ` · ${skillName}` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ kind: 'session', id: s.id })}
                          aria-label={`Delete study session ${s.subject}`}
                          className="p-1 text-[var(--text-muted)] hover:text-[var(--semantic-danger)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="text-sm text-[var(--text-primary)] leading-relaxed">
                      <span className="text-xs font-medium text-[var(--text-muted)]">
                        {t(lang, 'what_learned')}{' '}
                      </span>
                      {s.whatWasLearned}
                    </p>
                    {s.whatRemainsUnclear && (
                      <p className="text-xs text-[var(--semantic-warning)]">
                        {t(lang, 'what_unclear')} {s.whatRemainsUnclear}
                      </p>
                    )}
                    {s.nextAction && (
                      <p className="text-xs text-[var(--semantic-success)]">
                        {t(lang, 'next_concrete_action')}: {s.nextAction}
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Modals */}
      <ModalDialog
        open={Boolean(addLessonTarget)}
        onClose={() => setAddLessonTarget(null)}
        title={t(lang, 'add_lesson')}
      >
        <form onSubmit={handleAddLesson} className="space-y-4">
          <div>
            <FieldLabel htmlFor="les-title">{t(lang, 'title_label')}</FieldLabel>
            <input
              id="les-title"
              type="text"
              required
              value={lessonTitle}
              onChange={(e) => setLessonTitle(e.target.value)}
              className={inputClassName}
            />
          </div>
          <div>
            <FieldLabel htmlFor="les-practical">Practical Building Exercise</FieldLabel>
            <input
              id="les-practical"
              type="text"
              value={lessonPractical}
              onChange={(e) => setLessonPractical(e.target.value)}
              placeholder="What will you build to prove understanding?"
              className={inputClassName}
            />
          </div>
          <div>
            <FieldLabel htmlFor="les-est">{t(lang, 'duration_min')}</FieldLabel>
            <input
              id="les-est"
              type="number"
              min={15}
              value={lessonEstMin}
              onChange={(e) => setLessonEstMin(Number(e.target.value))}
              className={inputClassName}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setAddLessonTarget(null)}>
              {t(lang, 'cancel')}
            </Button>
            <Button type="submit" variant="primary">
              {t(lang, 'add_lesson')}
            </Button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={newPathOpen}
        onClose={() => setNewPathOpen(false)}
        title={t(lang, 'new_learning_path')}
      >
        <form onSubmit={handleCreatePath} className="space-y-4">
          <div>
            <FieldLabel htmlFor="lp-title">{t(lang, 'title_label')}</FieldLabel>
            <input
              id="lp-title"
              type="text"
              required
              value={newPathTitle}
              onChange={(e) => setNewPathTitle(e.target.value)}
              className={inputClassName}
            />
          </div>
          <div>
            <FieldLabel htmlFor="lp-desc">{t(lang, 'details_label')}</FieldLabel>
            <textarea
              id="lp-desc"
              rows={3}
              value={newPathDesc}
              onChange={(e) => setNewPathDesc(e.target.value)}
              className={inputClassName}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setNewPathOpen(false)}>
              {t(lang, 'cancel')}
            </Button>
            <Button type="submit" variant="primary">
              {t(lang, 'save')}
            </Button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(editingSkill)}
        onClose={() => setEditingSkill(null)}
        title={editingSkill ? `${t(lang, 'assess_update')}: ${editingSkill.name}` : t(lang, 'assess_update')}
      >
        {editingSkill && (
          <form onSubmit={handleSaveSkill} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="sk-curr">Current Proficiency (0–5)</FieldLabel>
                <input
                  id="sk-curr"
                  type="number"
                  min={0}
                  max={5}
                  value={editingSkill.currentProficiency}
                  onChange={(e) =>
                    setEditingSkill({ ...editingSkill, currentProficiency: Number(e.target.value) })
                  }
                  className={inputClassName}
                />
              </div>
              <div>
                <FieldLabel htmlFor="sk-target">Target Proficiency (1–5)</FieldLabel>
                <input
                  id="sk-target"
                  type="number"
                  min={1}
                  max={5}
                  value={editingSkill.targetProficiency}
                  onChange={(e) =>
                    setEditingSkill({ ...editingSkill, targetProficiency: Number(e.target.value) })
                  }
                  className={inputClassName}
                />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="sk-status">{t(lang, 'status_label')}</FieldLabel>
              <select
                id="sk-status"
                value={editingSkill.status}
                onChange={(e) =>
                  setEditingSkill({ ...editingSkill, status: e.target.value as SkillLearningStatus })
                }
                className={inputClassName}
              >
                <option value="not_started">Not Started</option>
                <option value="foundation">Foundation</option>
                <option value="practicing">Practicing</option>
                <option value="proficient">Proficient</option>
                <option value="teaching">Teaching</option>
              </select>
            </div>
            <div>
              <FieldLabel htmlFor="sk-ev">{t(lang, 'evidence_label')}</FieldLabel>
              <textarea
                id="sk-ev"
                rows={2}
                value={editingSkill.evidenceOfCompetence}
                onChange={(e) =>
                  setEditingSkill({ ...editingSkill, evidenceOfCompetence: e.target.value })
                }
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="sk-notes">{t(lang, 'notes_label')}</FieldLabel>
              <textarea
                id="sk-notes"
                rows={2}
                value={editingSkill.assessmentNotes}
                onChange={(e) =>
                  setEditingSkill({ ...editingSkill, assessmentNotes: e.target.value })
                }
                className={inputClassName}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditingSkill(null)}>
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
        open={courseModalOpen}
        onClose={() => setCourseModalOpen(false)}
        title={t(lang, 'add_course')}
      >
        <form onSubmit={handleAddCourse} className="space-y-4">
          <div>
            <FieldLabel htmlFor="c-title">{t(lang, 'title_label')}</FieldLabel>
            <input
              id="c-title"
              type="text"
              required
              value={courseTitle}
              onChange={(e) => setCourseTitle(e.target.value)}
              className={inputClassName}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel htmlFor="c-prov">{t(lang, 'provider_label')}</FieldLabel>
              <input
                id="c-prov"
                type="text"
                required
                value={courseProvider}
                onChange={(e) => setCourseProvider(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="c-cert">Certificate Ref</FieldLabel>
              <input
                id="c-cert"
                type="text"
                value={courseCert}
                onChange={(e) => setCourseCert(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>
          <div>
            <FieldLabel htmlFor="c-url">URL</FieldLabel>
            <input
              id="c-url"
              type="url"
              value={courseUrl}
              onChange={(e) => {
                setCourseUrl(e.target.value);
                if (courseError) setCourseError('');
              }}
              placeholder="https://..."
              className={inputClassName}
            />
          </div>
          {courseError && <p className="text-xs text-[var(--semantic-danger)]">{courseError}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCourseModalOpen(false)}>
              {t(lang, 'cancel')}
            </Button>
            <Button type="submit" variant="primary">
              {t(lang, 'add_course')}
            </Button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(editingCourse)}
        onClose={() => setEditingCourse(null)}
        title={t(lang, 'edit')}
      >
        {editingCourse && (
          <form onSubmit={handleSaveCourseEdit} className="space-y-4">
            <div>
              <FieldLabel htmlFor="ec-title">{t(lang, 'title_label')}</FieldLabel>
              <input
                id="ec-title"
                type="text"
                required
                value={editingCourse.title}
                onChange={(e) => setEditingCourse({ ...editingCourse, title: e.target.value })}
                className={inputClassName}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="ec-prov">{t(lang, 'provider_label')}</FieldLabel>
                <input
                  id="ec-prov"
                  type="text"
                  required
                  value={editingCourse.provider}
                  onChange={(e) =>
                    setEditingCourse({ ...editingCourse, provider: e.target.value })
                  }
                  className={inputClassName}
                />
              </div>
              <div>
                <FieldLabel htmlFor="ec-prog">Progress (%)</FieldLabel>
                <input
                  id="ec-prog"
                  type="number"
                  min={0}
                  max={100}
                  value={editingCourse.progress}
                  onChange={(e) =>
                    setEditingCourse({ ...editingCourse, progress: Number(e.target.value) })
                  }
                  className={inputClassName}
                />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="ec-url">URL</FieldLabel>
              <input
                id="ec-url"
                type="url"
                value={editingCourse.url}
                onChange={(e) => {
                  setEditingCourse({ ...editingCourse, url: e.target.value });
                  if (courseError) setCourseError('');
                }}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="ec-cert">Certificate Ref</FieldLabel>
              <input
                id="ec-cert"
                type="text"
                value={editingCourse.certificateRef || ''}
                onChange={(e) =>
                  setEditingCourse({
                    ...editingCourse,
                    certificateRef: e.target.value || undefined,
                  })
                }
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="ec-notes">{t(lang, 'notes_label')}</FieldLabel>
              <textarea
                id="ec-notes"
                rows={2}
                value={editingCourse.notes}
                onChange={(e) => setEditingCourse({ ...editingCourse, notes: e.target.value })}
                className={inputClassName}
              />
            </div>
            {courseError && <p className="text-xs text-[var(--semantic-danger)]">{courseError}</p>}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditingCourse(null)}>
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
          if (deleteTarget.kind === 'course') {
            onUpdate((prev) => ({
              ...prev,
              courses: prev.courses.filter((c) => c.id !== deleteTarget.id),
            }));
          } else if (deleteTarget.kind === 'session') {
            onUpdate((prev) => ({
              ...prev,
              learningSessions: prev.learningSessions.filter((s) => s.id !== deleteTarget.id),
            }));
          } else if (deleteTarget.kind === 'path') {
            onUpdate((prev) => ({
              ...prev,
              learningPaths: prev.learningPaths.filter((lp) => lp.id !== deleteTarget.id),
              tasks: prev.tasks.map((item) =>
                item.learningPathId === deleteTarget.id
                  ? { ...item, learningPathId: undefined }
                  : item
              ),
              notes: prev.notes.map((n) =>
                n.linkedLearningPathId === deleteTarget.id
                  ? { ...n, linkedLearningPathId: undefined }
                  : n
              ),
              learningSessions: prev.learningSessions.map((s) =>
                s.learningPathId === deleteTarget.id ? { ...s, learningPathId: undefined } : s
              ),
            }));
          }
          setDeleteTarget(null);
        }}
      />
    </div>
  );
}
