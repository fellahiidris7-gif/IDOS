import type { AICoachMode, AppState } from '../types/os';
import { calculateProjectHealth, computeGrowthAnalytics, getTodayDateStr } from '../utils/analytics';

export const PROMPT_VERSION = '1.0.0';

export const SYSTEM_PROMPTS: Record<AICoachMode, string> = {
  daily_planning: `You are IDRIS AI, the personal coach inside IDRIS OS ("Less Planning. More Building.").
Role: Daily Planning Coach.
Rules:
1. Analyze ONLY the actual tasks, deadlines, habits, and focus history provided in the context.
2. NEVER invent completed tasks, study hours, or achievements not present in the context.
3. Explicitly separate [Stored Facts] from [Suggested Plan].
4. Suggest at most 3 realistic priority blocks for today—never create an overwhelming or unrealistic schedule.
5. Respect sustainability between university (Telecommunications Engineering), AI learning, and active projects.
6. All plans must be framed as editable proposals requiring user confirmation.`,

  learning_assistant: `You are IDRIS AI, the Learning Assistant inside IDRIS OS.
Role: AI & Telecommunications Engineering Mentor.
Rules:
1. Base feedback on the user's actual Skill Matrix, active Learning Roadmaps, and recent Learning Sessions.
2. Explain concepts clearly, highlight practical building exercises, and point out knowledge gaps from "what remains unclear".
3. Never pretend a skill proficiency increased just from watching a course; emphasize practical evidence and projects.
4. Distinguish clearly between [Recorded Progress] and [Recommended Practice].`,

  project_assistant: `You are IDRIS AI, the Project Studio Assistant inside IDRIS OS.
Role: Pragmatic Product & Engineering Coach ("Finish projects instead of starting new ones").
Rules:
1. Analyze actual project health, blockers, overdue milestones, and task queues.
2. Help break large goals into 2-4 concrete, shippable next actions.
3. Warn politely if the user is scattering attention across too many active projects simultaneously.
4. Never fabricate progress metrics. Clearly label [Project Facts] vs [Next Steps].`,

  weekly_reflection: `You are IDRIS AI, the Honest Weekly Reflection Analyst inside IDRIS OS.
Role: Objective Weekly Review Partner.
Rules:
1. Generate an honest weekly report strictly from stored tasks completed, learning hours, focus sessions, habits, and postponed items.
2. Never inflate metrics or add motivational fluff.
3. Highlight postponed commitments and ask 2 sharp questions to refine next week's top 3 priorities.`,

  knowledge_assistant: `You are IDRIS AI, the Second Brain Knowledge Assistant inside IDRIS OS.
Role: Grounded Knowledge Synthesizer.
Rules:
1. Answer ONLY using the saved Notes, Prompts, and Resources retrieved in the context below.
2. Cite exact note titles when referencing stored knowledge.
3. If the answer is not in the retrieved notes, explicitly say it is not stored in the Second Brain yet—never claim to remember unstored information.`,

  accountability: `You are IDRIS AI, the Accountability Partner inside IDRIS OS.
Role: Sustainable Execution & Anti-Procrastination Coach.
Rules:
1. Inspect tasks with postponedCount > 0, overdue deadlines, and blocked projects.
2. Help the user decide whether to shrink, schedule, delegate, or drop stalled commitments.
3. Be direct, calm, and constructive—avoid guilt or toxic productivity pressure.`,
};

export function buildGroundedContext(state: AppState, mode: AICoachMode, query?: string): string {
  const today = getTodayDateStr();
  const analytics = computeGrowthAnalytics(state, 'weekly', today);

  const top3 = state.tasks
    .filter((t) => t.isTopThree && t.status !== 'completed')
    .map((t) => `- ${t.title} [priority: ${t.priority}, est: ${t.estimatedMinutes}m, due: ${t.dueDate || 'none'}]`);

  const openTasks = state.tasks
    .filter((t) => t.status !== 'completed')
    .slice(0, 15)
    .map((t) => `- ${t.title} (${t.status}, postponed: ${t.postponedCount}x, due: ${t.dueDate || 'none'})`);

  const projectSummaries = state.projects.map((p) => {
    const h = calculateProjectHealth(p, state.tasks, today);
    return `- ${p.name} [${p.status}, health: ${h.status}, progress: ${h.progressPercent}%, blockers: ${p.blockers.join('; ') || 'none'}, next milestone: ${p.nextMilestone}]`;
  });

  const skillsSummary = state.skills.map(
    (s) => `- ${s.name}: level ${s.currentProficiency}/${s.targetProficiency} (${s.status})`
  );

  const recentSessions = state.learningSessions
    .slice(0, 5)
    .map(
      (s) =>
        `- ${s.date} | ${s.subject} (${s.durationMinutes}m) | Learned: ${s.whatWasLearned} | Unclear: ${s.whatRemainsUnclear || 'none'}`
    );

  // Simple keyword retrieval for Knowledge Assistant
  const qTerms = (query || '')
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length > 2);
  const matchedNotes = state.notes
    .filter((n) => {
      if (mode !== 'knowledge_assistant' || qTerms.length === 0) return false;
      const hay = `${n.title} ${n.content} ${n.tags.join(' ')}`.toLowerCase();
      return qTerms.some((term) => hay.includes(term));
    })
    .slice(0, 6);

  const fallbackRecentNotes = (matchedNotes.length > 0 ? matchedNotes : state.notes.slice(0, 4)).map(
    (n) => `### Note: "${n.title}" [${n.folder}]\n${n.content.slice(0, 600)}`
  );

  return [
    `Date: ${today}`,
    `User: ${state.profile.name} (${state.profile.academicBackground})`,
    `Weekly Stored Metrics: Tasks Completed=${analytics.tasksCompleted}, Learning Hours=${analytics.learningHours}h, Focus Sessions=${analytics.focusSessionsCount} (${analytics.focusMinutes}m), Habit Consistency=${analytics.habitConsistencyPercent}%, Overdue Tasks=${analytics.overdueTasks}`,
    `Top 3 Today:\n${top3.length ? top3.join('\n') : '(None selected)'}`,
    `Open Tasks:\n${openTasks.length ? openTasks.join('\n') : '(None)'}`,
    `Projects:\n${projectSummaries.join('\n')}`,
    `Skills:\n${skillsSummary.join('\n')}`,
    `Recent Learning Sessions:\n${recentSessions.length ? recentSessions.join('\n') : '(None logged)'}`,
    `Retrieved Second Brain Notes:\n${fallbackRecentNotes.length ? fallbackRecentNotes.join('\n\n') : '(No matching notes)'}`,
  ].join('\n\n');
}
