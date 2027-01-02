export interface QuizMeta {
  id: string;
  title: string;
  description?: string;
  questionCount: number;
  file: string;
  guideId?: string;
  defaultExamMinutes?: number;
}

export type QuizMode = 'practice' | 'exam';

export interface Section {
  id: string;
  name: string;
  description?: string;
  quizzes: QuizMeta[];
}

export interface MindmapItem {
  id: string;
  title: string;
  subtitle?: string;
  image: string;
}

export type GuideTab = 'theory' | 'mindmap';

export interface StudyGuideMeta {
  id: string;
  title: string;
  subtitle?: string;
  file?: string;
  mindmaps?: MindmapItem[];
}

export interface Subject {
  id: string;
  name: string;
  shortName?: string;
  icon?: string;
  color?: string;
  description?: string;
  guides?: StudyGuideMeta[];
  sections: Section[];
}

export interface Catalog {
  appTitle?: string;
  appSubtitle?: string;
  subjects: Subject[];
}

export interface Question {
  id: number;
  topic: string;
  question: string;
  options: string[];
  answer: number;
  explanation?: string;
}

export interface QuizProgress {
  answers: Record<number, number>;
  correctMap: Record<number, boolean>;
  starred: number[];
  hard: number[];
  notes?: Record<number, string>;
  reviewMastered?: number[];
  repeatWrong?: Record<number, number>;
  currentQuestionId: number | null;
  updatedAt: number;
}

export type AutoAdvanceDelay = 1200 | 1800 | 2500;

export interface LastQuizRef {
  subjectId: string;
  sectionId: string;
  quizId: string;
}

export interface ExamCountdownItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
}

export interface AppSettings {
  darkMode: boolean;
  autoAdvance: boolean;
  autoAdvanceDelay: AutoAdvanceDelay;
  shuffleOptions: boolean;
  soundEffects?: boolean;
  dailyGoal?: number;
  examCountdowns?: ExamCountdownItem[];
  lastQuiz?: LastQuizRef;
}

export interface DailyActivityEntry {
  questionsAnswered: number;
  questionsCorrect: number;
  focusMinutes: number;
  pomodoroSessions: number;
}

export interface StudyActivityLog {
  days: Record<string, DailyActivityEntry>; // key: YYYY-MM-DD
}

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  settings: AppSettings;
  progress: Record<string, QuizProgress>;
  activity?: StudyActivityLog;
}

export type FilterType = 'all' | 'starred' | 'hard' | 'wrong' | 'unanswered';

export interface CloudSyncConfig {
  token: string;
  gistId: string;
  username?: string;
  autoSync: boolean;
  lastSyncedAt?: number;
}

export type SyncStatus = 'disconnected' | 'idle' | 'syncing' | 'synced' | 'error';
