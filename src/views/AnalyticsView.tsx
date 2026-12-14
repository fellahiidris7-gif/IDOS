import React, { useEffect, useState } from 'react';
import type { AppState, WeeklyReview } from '../types/os';
import { addDays, computeGrowthAnalytics, getTodayDateStr } from '../utils/analytics';
import { t } from '../i18n/translations';
import {
  ActivityBarChart,
  Button,
  FieldLabel,
  SectionHeader,
  SegmentedControl,
  Surface,
  inputClassName,
} from '../components/ui/Primitives';

interface AnalyticsViewProps {
  state: AppState;
  onUpdate: (updater: (prev: AppState) => AppState) => void;
}

export function AnalyticsView({ state, onUpdate }: AnalyticsViewProps) {
  const lang = state.settings.language;
  const [period, setPeriod] = useState<'weekly' | 'monthly' | 'yearly'>('weekly');
  const today = getTodayDateStr();
  const weekStart = addDays(today, -6);

  const summary = computeGrowthAnalytics(state, period, today);

  const existingReview =
    state.weeklyReviews.find((w) => w.weekStart === weekStart) || state.weeklyReviews[0];
  const [accomplished, setAccomplished] = useState(existingReview?.accomplished ?? '');
  const [learned, setLearned] = useState(existingReview?.learned ?? '');
  const [postponed, setPostponed] = useState(existingReview?.postponed ?? '');
  const [distracted, setDistracted] = useState(existingReview?.distracted ?? '');
  const [stopDoing, setStopDoing] = useState(existingReview?.stopDoing ?? '');
  const [prio1, setPrio1] = useState(existingReview?.nextWeekPriorities?.[0] ?? '');
  const [prio2, setPrio2] = useState(existingReview?.nextWeekPriorities?.[1] ?? '');
  const [prio3, setPrio3] = useState(existingReview?.nextWeekPriorities?.[2] ?? '');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setAccomplished(existingReview?.accomplished ?? '');
    setLearned(existingReview?.learned ?? '');
    setPostponed(existingReview?.postponed ?? '');
    setDistracted(existingReview?.distracted ?? '');
    setStopDoing(existingReview?.stopDoing ?? '');
    setPrio1(existingReview?.nextWeekPriorities?.[0] ?? '');
    setPrio2(existingReview?.nextWeekPriorities?.[1] ?? '');
    setPrio3(existingReview?.nextWeekPriorities?.[2] ?? '');
  }, [existingReview]);

  const handleSaveWeeklyReview = (e: React.FormEvent) => {
    e.preventDefault();
    const review: WeeklyReview = {
      id: `wr-${Date.now()}`,
      weekStart,
      accomplished: accomplished.trim(),
      learned: learned.trim(),
      postponed: postponed.trim(),
      distracted: distracted.trim(),
      stopDoing: stopDoing.trim(),
      nextWeekPriorities: [prio1.trim(), prio2.trim(), prio3.trim()],
      updatedAt: new Date().toISOString(),
    };
    onUpdate((prev) => ({
      ...prev,
      weeklyReviews: [review, ...prev.weeklyReviews.filter((w) => w.weekStart !== weekStart)],
    }));
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const maxDistMin = Math.max(1, ...summary.learningDistribution.map((d) => d.minutes));

  const healthLabel = (health: string) => {
    if (health === 'healthy') return t(lang, 'health_healthy');
    if (health === 'at_risk') return t(lang, 'health_at_risk');
    if (health === 'blocked') return t(lang, 'health_blocked');
    return health;
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title={t(lang, 'analytics_title')}
        subtitle={t(lang, 'analytics_subtitle')}
        action={
          <SegmentedControl
            options={[
              { id: 'weekly', label: t(lang, 'period_weekly') },
              { id: 'monthly', label: t(lang, 'period_monthly') },
              { id: 'yearly', label: t(lang, 'period_yearly') },
            ]}
            value={period}
            onChange={setPeriod}
          />
        }
      />

      {/* Core Metric Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {[
          { label: t(lang, 'metric_tasks_completed'), val: summary.tasksCompleted },
          { label: t(lang, 'metric_projects_advanced'), val: summary.projectsAdvanced },
          { label: t(lang, 'metric_learning_hours'), val: `${summary.learningHours}h` },
          { label: t(lang, 'metric_focus_minutes'), val: `${summary.focusMinutes}m` },
          { label: t(lang, 'metric_habit_consistency'), val: `${summary.habitConsistencyPercent}%` },
          { label: t(lang, 'metric_active_skills'), val: summary.skillsInProgressOrProficient },
          { label: t(lang, 'metric_avg_skill'), val: `${summary.skillsAverageProficiency}/5` },
          { label: t(lang, 'metric_goals_achieved'), val: summary.goalsAchieved },
          {
            label: t(lang, 'metric_overdue_tasks'),
            val: summary.overdueTasks,
            warn: summary.overdueTasks > 0,
          },
          { label: t(lang, 'metric_abandoned_projects'), val: summary.abandonedProjects },
        ].map((m) => (
          <Surface key={m.label} className="p-4">
            <p className="text-xs text-[var(--text-secondary)]">{m.label}</p>
            <p
              className={`font-mono tabular-nums text-2xl font-semibold mt-1.5 ${
                m.warn ? 'text-[var(--semantic-danger)]' : 'text-[var(--text-primary)]'
              }`}
            >
              {m.val}
            </p>
          </Surface>
        ))}
      </div>

      {/* Visualizations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Surface className="p-5">
          <h2 className="font-display text-sm font-semibold text-[var(--text-primary)] mb-1">
            {t(lang, 'chart_activity_title')}
          </h2>
          <p className="text-xs text-[var(--text-secondary)] mb-3">
            {t(lang, 'chart_activity_desc')}
          </p>
          <ActivityBarChart
            data={summary.weeklyActivitySeries}
            legendLearning={t(lang, 'legend_learning')}
            legendFocus={t(lang, 'legend_focus')}
            legendBottom={t(lang, 'legend_bottom')}
          />
        </Surface>

        <Surface className="p-5 space-y-5">
          <div>
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)] mb-3">
              {t(lang, 'learning_dist_title')}
            </h2>
            {summary.learningDistribution.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                {t(lang, 'no_learning_period')}
              </p>
            ) : (
              <div className="space-y-3">
                {summary.learningDistribution.map((d) => (
                  <div key={d.subject}>
                    <div className="flex justify-between text-xs mb-1.5 gap-2">
                      <span className="truncate text-[var(--text-primary)]">{d.subject}</span>
                      <span className="font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                        {d.minutes}m
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-[var(--surface-secondary)] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent-primary)] transition-all"
                        style={{ width: `${Math.round((d.minutes / maxDistMin) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-[var(--border-subtle)]">
            <h2 className="font-display text-sm font-semibold text-[var(--text-primary)] mb-3">
              {t(lang, 'project_completion_title')}
            </h2>
            <div className="space-y-3">
              {summary.projectProgressList.map((p) => (
                <div key={p.id}>
                  <div className="flex justify-between text-xs mb-1.5 gap-2">
                    <span className="text-[var(--text-primary)] truncate">{p.name}</span>
                    <span className="font-mono tabular-nums text-[var(--text-secondary)] shrink-0">
                      {p.progressPercent}% · {healthLabel(p.health)}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-[var(--surface-secondary)] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[var(--semantic-success)] transition-all"
                      style={{ width: `${p.progressPercent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Surface>
      </div>

      {/* 6-Question Weekly Review */}
      <Surface className="p-6">
        <form onSubmit={handleSaveWeeklyReview} className="space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
              {t(lang, 'weekly_review_title')}
            </h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1">
              {t(lang, 'weekly_review_subtitle')}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <FieldLabel htmlFor="wr-1">{t(lang, 'wr_q1')}</FieldLabel>
              <textarea
                id="wr-1"
                rows={3}
                value={accomplished}
                onChange={(e) => setAccomplished(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="wr-2">{t(lang, 'wr_q2')}</FieldLabel>
              <textarea
                id="wr-2"
                rows={3}
                value={learned}
                onChange={(e) => setLearned(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="wr-3">{t(lang, 'wr_q3')}</FieldLabel>
              <textarea
                id="wr-3"
                rows={3}
                value={postponed}
                onChange={(e) => setPostponed(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="wr-4">{t(lang, 'wr_q4')}</FieldLabel>
              <textarea
                id="wr-4"
                rows={3}
                value={distracted}
                onChange={(e) => setDistracted(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="wr-5">{t(lang, 'wr_q5')}</FieldLabel>
            <input
              id="wr-5"
              type="text"
              value={stopDoing}
              onChange={(e) => setStopDoing(e.target.value)}
              className={inputClassName}
            />
          </div>

          <div>
            <FieldLabel>{t(lang, 'wr_q6')}</FieldLabel>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                value={prio1}
                onChange={(e) => setPrio1(e.target.value)}
                placeholder={`${t(lang, 'priority_label')} 1`}
                aria-label={`${t(lang, 'priority_label')} 1`}
                className={inputClassName}
              />
              <input
                type="text"
                value={prio2}
                onChange={(e) => setPrio2(e.target.value)}
                placeholder={`${t(lang, 'priority_label')} 2`}
                aria-label={`${t(lang, 'priority_label')} 2`}
                className={inputClassName}
              />
              <input
                type="text"
                value={prio3}
                onChange={(e) => setPrio3(e.target.value)}
                placeholder={`${t(lang, 'priority_label')} 3`}
                aria-label={`${t(lang, 'priority_label')} 3`}
                className={inputClassName}
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Button type="submit" variant="primary">
              {t(lang, 'save_weekly_review')}
            </Button>
            {savedNotice && (
              <span className="text-xs text-[var(--semantic-success)] font-medium">
                {t(lang, 'review_saved')}
              </span>
            )}
          </div>
        </form>
      </Surface>
    </div>
  );
}
