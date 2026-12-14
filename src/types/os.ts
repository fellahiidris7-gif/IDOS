export type Language = 'en' | 'ar';
export type ThemeMode = 'light' | 'dark';

export type NavSection =
  | 'dashboard'
  | 'life'
  | 'learning'
  | 'projects'
  | 'knowledge'
  | 'analytics'
  | 'ai_coach'
  | 'settings';

export type TaskStatus = 'backlog' | 'todo' | 'in_progress' | 'review' | 'completed';
export type PriorityLevel = 'low' | 'medium' | 'high' | 'critical';

export interface UserProfile {
  id: string;
  name: string;
  tagline: string;
  academicBackground: string;
  creativeBackground: string;
  ambitions: string[];
  priorities: string[];
  updatedAt: string;
}

export interface Goal {
  id: string;
  title: string;
  timeframe: 'weekly' | 'monthly' | 'yearly';
  category: 'academic' | 'ai_learning' | 'projects' | 'personal' | 'creative';
  targetValue: number;
  currentValue: number;
  unit: string;
  dueDate: string;
  status: 'active' | 'achieved' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export type HabitFrequency = 'daily' | 'weekly' | 'custom';

export interface Habit {
  id: string;
  title: string;
  category: string;
  frequency: HabitFrequency;
  customDays?: number[]; // 0=Sun..6=Sat
  targetPerWeek: number;
  archived: boolean;
  createdAt: string;
}

export interface HabitLog {
  id: string;
  habitId: string;
  date: string; // YYYY-MM-DD
  status: 'completed' | 'skipped';
  note?: string; // explainable interruption
  createdAt: string;
}

export interface Task {
  id: string;
  title: string;
  description?: string;
  status: TaskStatus;
  priority: PriorityLevel;
  isTopThree: boolean;
  dueDate?: string; // YYYY-MM-DD
  scheduledDate?: string; // YYYY-MM-DD
  estimatedMinutes: number;
  projectId?: string;
  learningPathId?: string;
  postponedCount: number;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectMilestone {
  id: string;
  title: string;
  dueDate: string;
  completed: boolean;
  completedAt?: string;
}

export interface ProjectResource {
  id: string;
  title: string;
  url: string;
  type: 'link' | 'doc' | 'design' | 'repo';
}

export interface ProjectDecision {
  id: string;
  date: string;
  summary: string;
  rationale: string;
}

export interface ProjectActivity {
  id: string;
  timestamp: string;
  summary: string;
}

export type ProjectStatus = 'active' | 'planning' | 'on_hold' | 'completed' | 'abandoned';

export interface Project {
  id: string;
  name: string;
  category: string;
  status: ProjectStatus;
  priority: PriorityLevel;
  vision: string;
  problem: string;
  objectives: string[];
  targetAudience: string;
  nextMilestone: string;
  deadline?: string;
  notes: string;
  attachments: string[];
  blockers: string[];
  milestones: ProjectMilestone[];
  resources: ProjectResource[];
  decisions: ProjectDecision[];
  activity: ProjectActivity[];
  createdAt: string;
  updatedAt: string;
}

export interface IdeaInboxItem {
  id: string;
  title: string;
  description: string;
  category: string;
  createdAt: string;
  promotedToProjectId?: string;
}

export interface LearningLesson {
  id: string;
  title: string;
  completed: boolean;
  resourceUrl?: string;
  practicalTask?: string;
  estimatedMinutes: number;
  actualMinutes: number;
  notes?: string;
}

export interface LearningModule {
  id: string;
  title: string;
  linkedProjectId?: string;
  lessons: LearningLesson[];
}

export interface LearningStage {
  id: string;
  title: string;
  deadline?: string;
  modules: LearningModule[];
}

export interface LearningPath {
  id: string;
  title: string;
  description: string;
  isDedicatedAiRoadmap?: boolean;
  prerequisiteSkillIds: string[];
  stages: LearningStage[];
  createdAt: string;
  updatedAt: string;
}

export type SkillLearningStatus = 'not_started' | 'foundation' | 'practicing' | 'proficient' | 'teaching';

export interface Skill {
  id: string;
  name: string;
  category: 'core_cs' | 'ai_ml' | 'llm_agents' | 'engineering' | 'domain';
  currentProficiency: number; // 0 to 5
  targetProficiency: number; // 1 to 5
  status: SkillLearningStatus;
  evidenceOfCompetence: string;
  associatedProjectIds: string[];
  assessmentNotes: string;
  updatedAt: string;
}

export interface Course {
  id: string;
  title: string;
  provider: string;
  url: string;
  startDate: string;
  completionDate?: string;
  progress: number; // 0..100
  certificateRef?: string;
  notes: string;
  practicalAssignments: string[];
  linkedSkillIds: string[];
}

export interface LearningSession {
  id: string;
  date: string; // YYYY-MM-DD
  subject: string;
  durationMinutes: number;
  whatWasLearned: string;
  whatRemainsUnclear: string;
  nextAction: string;
  learningPathId?: string;
  skillId?: string;
  createdAt: string;
}

export type NoteType = 'note' | 'learning_note' | 'project_doc' | 'prompt' | 'certificate' | 'inbox';

export interface Note {
  id: string;
  title: string;
  content: string;
  folder: string;
  tags: string[];
  type: NoteType;
  isFavorite: boolean;
  isBookmarked: boolean;
  linkedProjectId?: string;
  linkedLearningPathId?: string;
  linkedSkillId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ResourceItem {
  id: string;
  title: string;
  url: string;
  category: string;
  notes: string;
  isBookmarked: boolean;
  linkedSkillIds: string[];
  linkedProjectId?: string;
  createdAt: string;
}

export interface FocusSession {
  id: string;
  label: string;
  durationMinutes: number;
  type: 'pomodoro' | 'deep_work';
  taskId?: string;
  projectId?: string;
  completedAt: string;
}

export interface DailyReview {
  id: string;
  date: string; // YYYY-MM-DD
  energyLevel: number; // 1..5
  productivityRating: number; // 1..5
  wins: string;
  reflection: string;
  updatedAt: string;
}

export interface WeeklyReview {
  id: string;
  weekStart: string; // YYYY-MM-DD
  accomplished: string;
  learned: string;
  postponed: string;
  distracted: string;
  stopDoing: string;
  nextWeekPriorities: [string, string, string];
  updatedAt: string;
}

export type AIProviderType = 'gemini' | 'openai_compatible';
export type AICoachMode =
  | 'daily_planning'
  | 'learning_assistant'
  | 'project_assistant'
  | 'weekly_reflection'
  | 'knowledge_assistant'
  | 'accountability';

export interface AIConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  mode: AICoachMode;
  content: string;
  timestamp: string;
  provider?: string;
  model?: string;
  suggestedActions?: Array<{
    id: string;
    label: string;
    type: 'create_task' | 'create_note' | 'create_learning_session';
    payload: Record<string, unknown>;
    applied?: boolean;
  }>;
}

export interface DashboardWidgetConfig {
  id: 'top_priorities' | 'habits' | 'focus_timer' | 'learning_roadmap' | 'active_projects' | 'deadlines' | 'recent_notes' | 'quick_stats' | 'ai_coach';
  visible: boolean;
  order: number;
}

export interface AISettings {
  provider: AIProviderType;
  model: string;
  customEndpoint: string;
}

export interface UserSettings {
  theme: ThemeMode;
  language: Language;
  focusDefaultMinutes: number;
  breakMinutes: number;
  dashboardWidgets: DashboardWidgetConfig[];
  aiSettings: AISettings;
}

export interface AppState {
  schemaVersion: number;
  updatedAt: string;
  profile: UserProfile;
  goals: Goal[];
  habits: Habit[];
  habitLogs: HabitLog[];
  tasks: Task[];
  projects: Project[];
  ideas: IdeaInboxItem[];
  learningPaths: LearningPath[];
  skills: Skill[];
  courses: Course[];
  learningSessions: LearningSession[];
  notes: Note[];
  resources: ResourceItem[];
  focusSessions: FocusSession[];
  dailyReviews: DailyReview[];
  weeklyReviews: WeeklyReview[];
  aiMessages: AIConversationMessage[];
  settings: UserSettings;
}
